import { type EvidenceSnapshot } from "./evaluate.ts";
import { type RoutedPool } from "./jupiter.ts";
import { isSolanaProgramId as isSolanaAddress, isTokenMetricValue } from "./policy.ts";
import { getProviderJson, object, unavailable } from "./provider-json.ts";

/** Attribution text required wherever CoinGecko data is shown (brand.coingecko.com/resources/attribution-guide). */
export const coinGeckoAttribution = "Powered by CoinGecko API (https://www.coingecko.com/en/api/)";

export function coinGeckoUrl(locator: string, publicApi = false): string {
  if (!publicApi) return "https://pro-api.coingecko.com/api/v3" + locator;
  return locator.startsWith("/onchain/")
    ? "https://api.geckoterminal.com/api/v2" + locator.slice("/onchain".length)
    : "https://api.coingecko.com/api/v3" + locator;
}

type IdentityEvidence = NonNullable<EvidenceSnapshot["identity"]>;
type TokenInfo = Required<Pick<EvidenceSnapshot, "tokenSecurity" | "tokenMetrics">>;
type PoolInfo = {
  poolReserves: NonNullable<EvidenceSnapshot["poolReserves"]>;
  poolCreations: NonNullable<EvidenceSnapshot["poolCreations"]>;
};
type TraderEvidence = NonNullable<EvidenceSnapshot["traderObservations"]>;
type TopTrader = Extract<TraderEvidence, { status: "observed" }>["value"][number];
type Unavailable = ReturnType<typeof unavailable>;

function authority(value: unknown): boolean | undefined {
  return value === "yes" ? true : value === "no" ? false : undefined;
}

function percentage(value: unknown): number | undefined {
  return typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : undefined;
}

function reserveMicroUsd(value: unknown) {
  const decimal = typeof value === "string" && value.length <= 128 && /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!decimal) return unavailable("CoinGecko reserve_in_usd is missing or invalid.");
  const [, whole, fractional = ""] = decimal;
  return {
    status: "observed", unit: "micro-usd",
    value: BigInt(whole + fractional.padEnd(6, "0").slice(0, 6)).toString(),
  } as const;
}

function poolCreationTime(value: unknown) {
  const iso = typeof value === "string" && /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
  if (iso) {
    const timestamp = `${iso[1]}.${(iso[2] ?? "").padEnd(3, "0")}Z`;
    const millis = Date.parse(timestamp);
    if (Number.isFinite(millis) && new Date(millis).toISOString() === timestamp) {
      return { status: "observed", value: timestamp } as const;
    }
  }
  return unavailable("CoinGecko pool_created_at is missing or invalid.");
}

export type CoinGeckoClient = {
  getCanonicalMint(coinGeckoId: string): Promise<IdentityEvidence>;
  getTokenInfo(outputMint: string): Promise<TokenInfo>;
  getRoutePools(outputMint: string, route: readonly RoutedPool[]): Promise<PoolInfo>;
  getTopTraders(outputMint: string): Promise<TraderEvidence>;
};

function readTrader(row: unknown, apiKey?: string): TopTrader | Unavailable {
  if (!row || typeof row !== "object") {
    return { status: "unavailable", reason: "CoinGecko traders contains an invalid row." };
  }
  const {
    address, realized_pnl_usd, total_buy_count, total_sell_count, average_buy_price_usd, average_sell_price_usd,
  } = row as Record<string, unknown>;
  const isUsdDecimal = (value: unknown, pattern: RegExp): value is string =>
    typeof value === "string" && pattern.test(value) && (!apiKey || !value.includes(apiKey));
  const isCount = (value: unknown): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  const invalid = (field: string): Unavailable => ({
    status: "unavailable",
    reason: `CoinGecko traders.${field} is missing or invalid.`,
  });
  if (!isSolanaAddress(address) || (apiKey && address.includes(apiKey))) return invalid("address");
  if (!isUsdDecimal(realized_pnl_usd, /^-?\d+(?:\.\d+)?$/)) return invalid("realized_pnl_usd");
  if (!isCount(total_buy_count)) return invalid("total_buy_count");
  if (!isCount(total_sell_count)) return invalid("total_sell_count");
  if (!isUsdDecimal(average_buy_price_usd, /^\d+(?:\.\d+)?$/)) return invalid("average_buy_price_usd");
  if (!isUsdDecimal(average_sell_price_usd, /^\d+(?:\.\d+)?$/)) return invalid("average_sell_price_usd");
  return {
    wallet: address,
    realizedPnlUsd: realized_pnl_usd,
    buyCount: total_buy_count,
    sellCount: total_sell_count,
    averageBuyPriceUsd: average_buy_price_usd,
    averageSellPriceUsd: average_sell_price_usd,
  };
}

type CoinGeckoOptions = {
  clock?: () => Date;
  publicApi?: boolean;
  beforeOnchainRequest?: () => Promise<void>;
} & (
  | { mode?: "live"; fetch?: typeof globalThis.fetch; env?: Readonly<Record<string, string | undefined>> }
  | { mode: "recorded"; fetch: typeof globalThis.fetch }
);

export function createCoinGeckoClient(options: CoinGeckoOptions = {}): CoinGeckoClient {
  const { fetch = globalThis.fetch, clock = () => new Date(), publicApi = false } = options;
  const provenance = options.mode ?? "live";
  if (options.mode === "recorded" && !options.fetch) throw new TypeError("Recorded mode requires replay fetch.");
  const apiKey = options.mode === "recorded" || publicApi ? undefined : (options.env ?? process.env).API_COINGECKO;
  if (provenance === "live" && !publicApi && !apiKey?.trim()) throw new TypeError("API_COINGECKO is required in live mode.");
  const headers: Record<string, string> = apiKey ? { "x-cg-pro-api-key": apiKey } : {};

  async function requestJson(locator: string) {
    if (options.beforeOnchainRequest && locator.startsWith("/onchain/")) await options.beforeOnchainRequest();
    const { retrievedAt, ...outcome } = await getProviderJson(fetch, clock, "CoinGecko", coinGeckoUrl(locator, publicApi), headers);
    return { outcome, timestamp: { meaning: "retrieved-at", value: retrievedAt } } as const;
  }

  function topTraders(payload: unknown, outputMint: string) {
    const data = (payload as { data?: { id?: unknown; attributes?: { traders?: unknown } } } | null)?.data;
    if (data?.id !== `solana_${outputMint}`) {
      return { status: "unavailable", reason: "CoinGecko data.id does not identify the requested Mint." } as const;
    }
    const rows = data.attributes?.traders;
    if (!Array.isArray(rows) || rows.length === 0) {
      return { status: "unavailable", reason: "CoinGecko data.attributes.traders is missing, empty or invalid." } as const;
    }
    const traders: TopTrader[] = [];
    for (const row of rows) {
      const trader = readTrader(row, apiKey);
      if ("status" in trader) return trader;
      traders.push(trader);
    }
    return { status: "observed", value: traders } as const;
  }

  return {
    async getRoutePools(outputMint, route) {
      const poolAddresses = [...new Set(route.map(({ poolAddress }) => poolAddress))];
      const lookups = await Promise.all(Array.from({ length: Math.ceil(poolAddresses.length / 30) }, async (_, index) => {
        const addresses = poolAddresses.slice(index * 30, (index + 1) * 30);
        const locator = `/onchain/networks/solana/pools/multi/${addresses.join(",")}`;
        const { outcome, timestamp } = await requestJson(locator);
        return { addresses, locator, outcome, timestamp };
      }));
      const poolReserves = [];
      const poolCreations = [];
      const subjects = new Set<string>();
      for (const step of route) {
        const { poolAddress, label } = step;
        const tokenAddress = step.outputMint ?? outputMint;
        const subjectKey = `${poolAddress}:${tokenAddress}`;
        if (subjects.has(subjectKey)) continue;
        subjects.add(subjectKey);
        const { locator, outcome, timestamp } = lookups.find(({ addresses }) => addresses.includes(poolAddress))!;
        const data = outcome.status === "observed" ? object(outcome.value)?.data : undefined;
        const rows = Array.isArray(data) ? data.map(object) : [];
        const subject = { network: "solana", tokenAddress, poolAddress } as const;
        const matches = rows.filter((row) => row?.type === "pool" && row.id === `solana_${poolAddress}` &&
          object(row.attributes)?.address === poolAddress);
        const attributes = matches.length === 1 ? object(matches[0]?.attributes) : undefined;
        const relationships = object(matches[0]?.relationships);
        const matchesMint = ["base_token", "quote_token"].some((side) =>
          object(object(relationships?.[side])?.data)?.id === `solana_${tokenAddress}`);
        const routed = `Routed pool ${poolAddress} (venue: ${label ?? "unknown"})`;
        const reason = outcome.status === "unavailable" ? outcome.reason
          : !Array.isArray(data) ? "CoinGecko pool lookup data is missing or malformed."
          : !attributes ? (matches.length > 1 ? "multiple rows returned by CoinGecko." : "not returned by CoinGecko.")
          : !matchesMint ? `CoinGecko pool does not identify the routed Mint ${tokenAddress}.` : undefined;
        const failure = reason ? unavailable(`${routed}: ${reason}`) : undefined;
        poolReserves.push({
          subject, provenance, timestamp,
          source: { provider: "CoinGecko", locator, field: "reserve_in_usd" } as const,
          ...(failure ?? reserveMicroUsd(attributes?.reserve_in_usd)),
        });
        poolCreations.push({
          subject, provenance, timestamp,
          source: { provider: "CoinGecko", locator, field: "pool_created_at" } as const,
          ...(failure ?? poolCreationTime(attributes?.pool_created_at)),
        });
      }
      return { poolReserves, poolCreations };
    },
    async getCanonicalMint(coinGeckoId) {
      const locator = `/coins/${encodeURIComponent(coinGeckoId)}`;
      const { outcome, timestamp } = await requestJson(locator);
      const metadata = {
        subject: { network: "solana", coinGeckoId },
        source: { provider: "CoinGecko", locator, field: "platforms.solana" },
        timestamp,
        provenance,
      } as const;
      if (outcome.status === "unavailable") return { ...metadata, ...outcome };
      const mint = object(object(outcome.value)?.platforms)?.solana;
      return isSolanaAddress(mint) && (!apiKey || !mint.includes(apiKey))
        ? { ...metadata, status: "observed", value: mint, unit: "solana-mint" }
        : { ...metadata, ...unavailable("CoinGecko platforms.solana is missing or not a valid Solana Mint.") };
    },
    async getTokenInfo(outputMint) {
      const locator = `/onchain/networks/solana/tokens/${encodeURIComponent(outputMint)}/info`;
      const { outcome, timestamp } = await requestJson(locator);
      const data = outcome.status === "observed" ? object(object(outcome.value)?.data) : undefined;
      const attributes = object(data?.attributes);
      const token = data?.type === "token" && attributes?.address === outputMint ? attributes : undefined;
      const requestFailure = outcome.status === "unavailable" ? outcome
        : !token ? unavailable("CoinGecko token info is missing or does not match the requested Mint.") : undefined;
      const holders = object(token?.holders);
      const holdersUpdatedAt = holders?.last_updated;
      const holderUpdateTime = typeof holdersUpdatedAt === "string" && (!apiKey || !holdersUpdatedAt.includes(apiKey)) &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(holdersUpdatedAt) &&
        Date.parse(holdersUpdatedAt);
      const providerUpdatedAt = typeof holderUpdateTime === "number" && Number.isFinite(holderUpdateTime)
        ? { meaning: "provider-holders-updated-at", value: new Date(holderUpdateTime).toISOString() } as const
        : undefined;
      const metadata = <Field extends string>(field: Field) => ({
        subject: { network: "solana", tokenAddress: outputMint },
        source: { provider: "CoinGecko", locator, field },
        timestamp,
        provenance,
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
    async getTopTraders(outputMint) {
      const locator = `/onchain/networks/solana/tokens/${encodeURIComponent(outputMint)}/top_traders?sort=realized_pnl_usd_desc`;
      const { outcome, timestamp } = await requestJson(locator);
      return {
        ...(outcome.status === "observed" ? topTraders(outcome.value, outputMint) : outcome),
        timestamp,
        provenance,
        subject: { network: "solana", tokenAddress: outputMint },
        source: { provider: "CoinGecko", locator, field: "data.attributes.traders" },
      };
    },
  };
}
