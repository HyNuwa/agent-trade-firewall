import { createHash } from "node:crypto";
import { type CoinGeckoClient } from "./coingecko.ts";
import { type EvidenceSnapshot, type TradeIntent } from "./evaluate.ts";
import { gatherMarket, type MarketClients } from "./live-market.ts";
import { isSolanaProgramId as isSolanaAddress, requireApprovedPolicy, type ApprovedPolicy } from "./policy.ts";

export type EvidenceClients = {
  coinGecko: CoinGeckoClient;
  clock: () => Date;
  mode?: "live" | "recorded";
  market?: MarketClients;
};

const tokenInfoRuleIds = new Set([
  "R-HONEYPOT", "R-MINT-AUTHORITY", "R-FREEZE-AUTHORITY", "R-TRUST", "R-HOLDERS", "R-DEVELOPER",
]);
const marketRuleIds = new Set(["R-PRICE", "R-PROGRAMS", "R-TRADE-CAP", "R-LIQUIDITY", "R-SIZE", "R-AGE"]);

export async function gatherEvidence(
  intent: TradeIntent,
  policy: ApprovedPolicy,
  { coinGecko, clock, market, mode = "live" }: EvidenceClients,
): Promise<EvidenceSnapshot> {
  const approved = requireApprovedPolicy(policy);
  if (approved.scope.network !== intent.network || approved.scope.walletRef !== intent.walletRef) {
    throw new TypeError("The Approved Policy scope must match the Trade Intent network and wallet.");
  }
  if (!isSolanaAddress(intent.inputMint) || !isSolanaAddress(intent.outputMint)) {
    throw new TypeError("Live Trade Intent requires valid Solana input and output Mints.");
  }
  if (intent.amount?.unit !== "atomic" || typeof intent.amount.value !== "string" || !/^[1-9]\d*$/.test(intent.amount.value)) {
    throw new TypeError("Live Trade Intent requires a positive atomic input amount.");
  }
  const { coinGeckoId } = intent.outputAsset;
  if (coinGeckoId && (!coinGeckoId.isWellFormed() || coinGeckoId === "." || coinGeckoId === "..")) {
    throw new TypeError("Live Trade Intent requires a valid CoinGecko ID when one is supplied.");
  }
  const needsPools = approved.rules.some((rule) => rule.id === "R-LIQUIDITY" || rule.id === "R-SIZE" ||
    (rule.id === "R-AGE" && rule.subject === "pool"));
  const verdictEvidence = Promise.all([
    coinGeckoId ? coinGecko.getCanonicalMint(coinGeckoId) : undefined,
    approved.rules.some(({ id }) => tokenInfoRuleIds.has(id)) ? coinGecko.getTokenInfo(intent.outputMint) : undefined,
    market ? gatherMarket(intent, market, needsPools ? coinGecko : undefined) : undefined,
  ]).then(([identity, tokenInfo, completeMarket]) => ({ identity, tokenInfo, completeMarket, evaluatedAt: clock().toISOString() }));
  const [{ identity, tokenInfo, completeMarket, evaluatedAt }, traderObservations] = await Promise.all([
    verdictEvidence,
    coinGecko.getTopTraders(intent.outputMint),
  ]);
  const candidate = {
    subject: {
      network: intent.network,
      candidateRef: `intent-${createHash("sha256").update(JSON.stringify(intent)).digest("hex")}`,
    },
    source: { provider: "Trade Intent", locator: "outputMint" },
    timestamp: { meaning: "candidate-observed-at", value: evaluatedAt },
    provenance: mode,
    value: intent.outputMint,
    unit: "solana-mint",
  } as const;
  return {
    evaluatedAt,
    ...(completeMarket?.(candidate) ?? { candidate }),
    identity: identity ?? {
      subject: { network: intent.network },
      source: { provider: "CoinGecko", locator: "/coins/{id}", field: "platforms.solana" },
      timestamp: { meaning: "not-requested-at", value: evaluatedAt },
      provenance: mode,
      status: "unavailable",
      reason: "no CoinGecko ID in intent",
    },
    ...tokenInfo,
    unavailableRuleEvidence: Object.fromEntries(
      approved.rules.slice(1).filter(({ id }) => !tokenInfoRuleIds.has(id) &&
        (!completeMarket || !marketRuleIds.has(id)),
      ).map(({ id }) => [id, "not gathered yet"]),
    ),
    traderObservations,
  };
}
