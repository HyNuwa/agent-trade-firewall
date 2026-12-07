import { type EvidenceSnapshot } from "./evaluate.ts";
import { isSolanaProgramId as isSolanaAddress, isTokenMetricValue } from "./policy.ts";

const proBaseUrl = "https://pro-api.coingecko.com/api/v3";
const timeoutMs = 5_000;

type IdentityEvidence = NonNullable<EvidenceSnapshot["identity"]>;
type TokenInfo = Required<Pick<EvidenceSnapshot, "tokenSecurity" | "tokenMetrics">>;
type JsonOutcome = { status: "ok"; payload: unknown } | Unavailable;
type Unavailable = { status: "unavailable"; reason: string };

function unavailable(reason: string): Unavailable {
  return { status: "unavailable", reason };
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

function authority(value: unknown): boolean | undefined {
  return value === "yes" ? true : value === "no" ? false : undefined;
}

function percentage(value: unknown): number | undefined {
  return typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : undefined;
}

export type CoinGeckoClient = {
  getCanonicalMint(coinGeckoId: string): Promise<IdentityEvidence>;
  getTokenInfo(outputMint: string): Promise<TokenInfo>;
};

export function createCoinGeckoClient({
  fetch = globalThis.fetch,
  clock = () => new Date(),
  env = process.env,
}: {
  fetch?: typeof globalThis.fetch;
  clock?: () => Date;
  env?: Readonly<Record<string, string | undefined>>;
} = {}): CoinGeckoClient {
  const configuredKey = env.API_COINGECKO;
  if (!configuredKey?.trim()) throw new TypeError("API_COINGECKO is required in live mode.");
  const apiKey = configuredKey;

  async function readJson(locator: string, signal: AbortSignal): Promise<JsonOutcome> {
    let response: Response;
    try {
      response = await fetch(`${proBaseUrl}${locator}`, {
        headers: { "x-cg-pro-api-key": apiKey },
        redirect: "error",
        signal,
      });
    } catch {
      return unavailable("CoinGecko request failed.");
    }
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      return unavailable(response.status === 429 ? "CoinGecko rate limit (HTTP 429)." : `CoinGecko returned HTTP ${response.status}.`);
    }

    try {
      return { status: "ok", payload: await response.json() };
    } catch {
      return unavailable("CoinGecko returned malformed JSON.");
    }
  }

  async function requestJson(locator: string) {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<Unavailable>((resolve) => {
      timer = setTimeout(() => {
        resolve(unavailable("CoinGecko request timed out after 5 seconds."));
        controller.abort();
      }, timeoutMs);
    });
    try {
      const outcome = await Promise.race([readJson(locator, controller.signal), timeout]);
      const timestamp = { meaning: "retrieved-at", value: clock().toISOString() } as const;
      return { outcome, timestamp };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async getCanonicalMint(coinGeckoId) {
      const locator = `/coins/${encodeURIComponent(coinGeckoId)}`;
      const { outcome, timestamp } = await requestJson(locator);
      const metadata = {
        subject: { network: "solana", coinGeckoId },
        source: { provider: "CoinGecko", locator, field: "platforms.solana" },
        timestamp,
        provenance: "live",
      } as const;
      if (outcome.status === "unavailable") return { ...metadata, ...outcome };
      const mint = object(object(outcome.payload)?.platforms)?.solana;
      return isSolanaAddress(mint) && !mint.includes(apiKey)
        ? { ...metadata, status: "observed", value: mint, unit: "solana-mint" }
        : { ...metadata, ...unavailable("CoinGecko platforms.solana is missing or not a valid Solana Mint.") };
    },
    async getTokenInfo(outputMint) {
      const locator = `/onchain/networks/solana/tokens/${encodeURIComponent(outputMint)}/info`;
      const { outcome, timestamp } = await requestJson(locator);
      const data = outcome.status === "ok" ? object(object(outcome.payload)?.data) : undefined;
      const attributes = object(data?.attributes);
      const token = data?.type === "token" && attributes?.address === outputMint ? attributes : undefined;
      const requestFailure = outcome.status === "unavailable" ? outcome
        : !token ? unavailable("CoinGecko token info is missing or does not match the requested Mint.") : undefined;
      const holders = object(token?.holders);
      const holdersUpdatedAt = holders?.last_updated;
      const holderUpdateTime = typeof holdersUpdatedAt === "string" && !holdersUpdatedAt.includes(apiKey) &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(holdersUpdatedAt) &&
        Date.parse(holdersUpdatedAt);
      const providerUpdatedAt = typeof holderUpdateTime === "number" && Number.isFinite(holderUpdateTime)
        ? { meaning: "provider-holders-updated-at", value: new Date(holderUpdateTime).toISOString() } as const
        : undefined;
      const metadata = <Field extends string>(field: Field) => ({
        subject: { network: "solana", tokenAddress: outputMint },
        source: { provider: "CoinGecko", locator, field },
        timestamp,
        provenance: "live",
      } as const);
      const missing = (field: string) => requestFailure ?? unavailable(`CoinGecko ${field} is missing, unknown, or invalid.`);
      const signal = <Field extends string>(field: Field, value: unknown) => ({
        ...metadata(field),
        ...(typeof value === "boolean" ? { status: "observed", value } as const : missing(field)),
      });
      const metric = <Field extends string, Details extends { unit: "percent" | "gt-score-points" }>(
        field: Field, value: unknown, details: Details,
      ) => ({
        ...metadata(field),
        ...(isTokenMetricValue(value) ? { status: "observed", value, ...details } as const : missing(field)),
      });
      const holderField = "holders.distribution_percentage.top_10";
      const holderShare = percentage(object(holders?.distribution_percentage)?.top_10);
      return {
        tokenSecurity: {
          is_honeypot: signal("is_honeypot", token?.is_honeypot),
          mint_authority: signal("mint_authority", authority(token?.mint_authority)),
          freeze_authority: signal("freeze_authority", authority(token?.freeze_authority)),
        },
        tokenMetrics: {
          gt_score: metric("gt_score", token?.gt_score, { unit: "gt-score-points" }),
          [holderField]: holdersUpdatedAt != null && !providerUpdatedAt
            ? { ...metadata(holderField), ...unavailable("CoinGecko holders.last_updated is invalid.") }
            : metric(holderField, holderShare, {
              unit: "percent",
              ...(providerUpdatedAt ? { providerUpdatedAt } : {}),
            }),
          developer_holding_percentage: metric("developer_holding_percentage", percentage(token?.developer_holding_percentage), { unit: "percent" }),
        },
      };
    },
  };
}
