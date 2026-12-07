import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCoinGeckoPricingClient } from "./coingecko-pricing.ts";
import { coinGeckoUrl, createCoinGeckoClient } from "./coingecko.ts";
import { type TradeIntent } from "./evaluate.ts";
import { type EvidenceClients } from "./gather-evidence.ts";
import { buildPath, createJupiterClient, jupiterBaseUrl } from "./jupiter.ts";
import { createOfflinePolicyLifecycle, isSolanaProgramId, type DraftPolicy } from "./policy.ts";
import { getProviderJson, object } from "./provider-json.ts";
import { createProviderRecorder, loadProviderRecording } from "./provider-recording.ts";

export const demoRecordingDirectory = fileURLToPath(new URL("../fixtures/recordings/demo", import.meta.url));
const demoCaptureVersion = 2;
const sol = "So11111111111111111111111111111111111111112";
const canonicalBonk = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
export const lookalikeBonk = "CK6JS9WUaqo1UTotacuuXB4y3X4QGoHUWktMkgVGY3C6";
const walletRef = "read-only-solana-demo";
const common = { required: true, onFailure: "block", maxEvidenceAgeMs: 120_000 } as const;
const lifecycle = createOfflinePolicyLifecycle();
const demoDraft = {
  schemaVersion: 1,
  revision: "provider-demo-v3",
  scope: { network: "solana", walletRef, mode: "synthetic" },
  rules: [
    { id: "R-IDENTITY", ...common },
    { id: "R-PRICE", maxDeviationBps: 500, ...common },
    { id: "R-TRADE-CAP", maxSpendMicroUsd: 2_000_000, ...common },
    { id: "R-MINT-AUTHORITY", ...common },
    { id: "R-FREEZE-AUTHORITY", ...common },
    { id: "R-TRUST", minTrustScore: 50, ...common },
    { id: "R-HOLDERS", maxTop10HolderPercentage: 50, ...common, maxEvidenceAgeMs: 86_400_000 },
    { id: "R-DEVELOPER", maxDeveloperHoldingPercentage: 5, ...common },
    { id: "R-LIQUIDITY", minReserveMicroUsd: 50_000_000_000, ...common },
    { id: "R-AGE", subject: "pool", minAgeMs: 86_400_000, ...common },
    { id: "R-PROGRAMS", ...common, allowedVenues: ["Whirlpool", "Pump.fun"], allowedProgramIds: [
      "11111111111111111111111111111111",
      "ComputeBudget111111111111111111111111111111",
      "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
      "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
      "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
    ] },
  ],
} satisfies DraftPolicy;
export const demoPolicy = lifecycle.approve(lifecycle.review(demoDraft));
export const unindexedDemoPolicy = lifecycle.approve(lifecycle.review({
  ...demoDraft, revision: "provider-demo-v3-scorch-contrast",
  rules: demoDraft.rules.map((rule) => rule.id === "R-PROGRAMS" ? { ...rule, allowedVenues: ["Scorch"] } : rule),
}));

export type DemoCase = "lookalike" | "young" | "healthy" | "unindexed";
export type DemoEvidenceOptions = Readonly<{
  mode: "live" | "public" | "recorded";
  recordingDirectory?: string;
  recordDirectory?: string;
  fetch?: typeof globalThis.fetch;
  clock?: () => Date;
  env?: Readonly<Record<string, string | undefined>>;
}>;

export function demoScenario(id: DemoCase, youngMint?: string) {
  const intent: TradeIntent = {
    network: "solana", walletRef, inputMint: sol,
    outputMint: id === "lookalike" ? lookalikeBonk : id === "young" ? youngMint! : canonicalBonk,
    amount: { value: "1000000", unit: "atomic" },
    outputAsset: id === "young" ? {} : { coinGeckoId: "bonk" },
  };
  return {
    id, intent,
    description: id === "lookalike" ? "The proposed BONK Mint is a real look-alike, not an accusation of fraud."
      : id === "healthy" ? "Quote and unsigned Jupiter instructions for 0.001 SOL into canonical BONK."
      : id === "unindexed" ? "Recorded real data: a request to route 0.001 SOL into canonical BONK through Scorch, permitted by the contrast Approved Policy only."
      : "A newly observed pump.fun pool with no verified CoinGecko ID. Jupiter is asked for an unsigned Swap Candidate.",
  };
}

export function validateDemoLiveConfig({ mode, env = process.env }: DemoEvidenceOptions) {
  if (mode === "recorded") return;
  if (mode === "live" && !env.API_COINGECKO?.trim()) throw new TypeError("API_COINGECKO is required in live mode.");
  if (!isSolanaProgramId(env.JUPITER_TAKER_PUBLIC_KEY)) {
    throw new TypeError("Set JUPITER_TAKER_PUBLIC_KEY to a valid Solana public key.");
  }
}

export function openDemoEvidence(id: DemoCase, options: DemoEvidenceOptions, beforeOnchainRequest?: () => Promise<void>) {
  const { env = process.env, recordingDirectory = demoRecordingDirectory, recordDirectory } = options;
  const recorded = options.mode === "recorded";
  const recordingPath = join(recordingDirectory, id + ".json");
  const recording = recorded ? loadProviderRecording(id === "unindexed" && !existsSync(recordingPath)
    ? join(demoRecordingDirectory, "unindexed.json") : recordingPath) : undefined;
  if (recording && recording.version !== demoCaptureVersion) {
    throw new TypeError(`Unsupported demo capture version ${recording.version}; expected version ${demoCaptureVersion}. Re-record into a new directory with npm run demo -- --public --record <directory>.`);
  }
  const clock = recording?.clock ?? options.clock ?? (() => new Date());
  const recorder = !recorded && recordDirectory
    ? createProviderRecorder({ fetch: options.fetch, clock, version: demoCaptureVersion }) : undefined;
  const fetch = recording?.createFetch() ?? recorder?.fetch ?? options.fetch ?? globalThis.fetch;
  const publicApi = options.mode === "public" || (recorded && recording!.requestUrls.some((url) =>
    new URL(url).origin === "https://api.geckoterminal.com"));
  const takerPublicKey = recording ? recording.requestUrls.map((url) => new URL(url)).find((url) =>
    url.origin === jupiterBaseUrl && url.pathname === buildPath)?.searchParams.get("taker")
    : env.JUPITER_TAKER_PUBLIC_KEY;
  const mode: "recorded" | "live" = recorded ? "recorded" : "live";
  const coinGeckoOptions = { mode, clock, fetch, env, publicApi, beforeOnchainRequest } as const;
  const clients: EvidenceClients = {
    mode, clock,
    coinGecko: createCoinGeckoClient(coinGeckoOptions),
    market: takerPublicKey ? {
      jupiter: createJupiterClient({
        clock, fetch, takerPublicKey, env: publicApi || recorded ? {} : env,
        buildOptions: id === "healthy" || id === "unindexed" ? { maxAccounts: 18 } : undefined,
      }),
      pricing: createCoinGeckoPricingClient(coinGeckoOptions),
    } : undefined,
  };
  return {
    mode, publicApi, clients,
    save(evaluatedAt: string) {
      if (!recorder || !recordDirectory) return;
      mkdirSync(recordDirectory, { recursive: true });
      recorder.save(join(recordDirectory, id + ".json"), evaluatedAt);
    },
    async findLookalike() {
      const url = coinGeckoUrl(`/onchain/search/pools?query=${lookalikeBonk}&network=solana&include=base_token,quote_token`, true);
      await beforeOnchainRequest?.();
      const result = await getProviderJson(fetch, clock, "CoinGecko", url, {});
      if (result.status !== "observed") return undefined;
      const payload = object(result.value);
      const included = Array.isArray(payload?.included) ? payload.included : [];
      const tokenId = `solana_${lookalikeBonk}`;
      const token = included.map(object).find((row) => row?.id === tokenId);
      const attrs = object(token?.attributes);
      const pools = Array.isArray(payload?.data) ? payload.data : [];
      const pool = pools.map(object).find((row) => {
        const relationships = object(row?.relationships);
        return ["base_token", "quote_token"].some((field) =>
          object(object(relationships?.[field])?.data)?.id === tokenId);
      });
      if (attrs?.address !== lookalikeBonk || attrs.symbol !== "BONK" || !pool) return undefined;
      return {
        source: { provider: "CoinGecko", locator: url, field: "included[].attributes.symbol" },
        timestamp: { value: result.retrievedAt, meaning: "retrieved-at" },
        provenance: mode, status: "observed" as const, value: `${attrs.symbol} at ${lookalikeBonk}`,
      };
    },
    async discoverYoungPool() {
      const locator = publicApi ? "/onchain/networks/solana/new_pools?page=1"
        : "/onchain/pools/megafilter?networks=solana&dexes=pump-fun&sort=pool_created_at_desc";
      const url = coinGeckoUrl(locator, publicApi);
      const headers: Record<string, string> = publicApi || recorded ? {} : { "x-cg-pro-api-key": env.API_COINGECKO! };
      await beforeOnchainRequest?.();
      const result = await getProviderJson(fetch, clock, "CoinGecko", url, headers);
      const data = result.status === "observed" ? object(result.value)?.data : undefined;
      const pools = (Array.isArray(data) ? data : []).flatMap((row: unknown) => {
        const pool = object(row);
        const attrs = object(pool?.attributes);
        const relationships = object(pool?.relationships);
        const relatedId = (field: string) => object(object(relationships?.[field])?.data)?.id;
        const token = relatedId("base_token");
        const mint = typeof token === "string" && token.startsWith("solana_") ? token.slice(7) : undefined;
        const poolCreatedAt = attrs?.pool_created_at;
        const poolAddress = attrs?.address;
        if (relatedId("dex") !== "pump-fun" || !isSolanaProgramId(mint) || !mint.endsWith("pump") ||
          !isSolanaProgramId(poolAddress) || typeof poolCreatedAt !== "string") return [];
        const ageMs = Date.parse(result.retrievedAt) - Date.parse(poolCreatedAt);
        return ageMs >= 0 && ageMs < 30 * 60_000 ? [{ mint, poolAddress, poolCreatedAt, ageMs }] : [];
      });
      const value = pools.sort((a, b) => a.ageMs - b.ageMs)[0];
      const evidence = {
        source: { provider: "CoinGecko", locator: url, field: "data[].attributes.pool_created_at" },
        timestamp: { value: result.retrievedAt, meaning: "retrieved-at" },
        provenance: mode,
      } as const;
      return value ? { ...evidence, status: "observed" as const, value }
        : { ...evidence, status: "unavailable" as const, reason: result.status === "unavailable"
          ? result.reason : "No pump.fun pool created in the last 30 minutes was found." };
    },
  };
}
