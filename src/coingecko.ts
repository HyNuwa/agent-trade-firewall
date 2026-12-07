import { type EvidenceSnapshot } from "./evaluate.ts";
import { isSolanaProgramId as isSolanaAddress } from "./policy.ts";
import { getProviderJson } from "./provider-json.ts";

const proBaseUrl = "https://pro-api.coingecko.com/api/v3";

type IdentityEvidence = NonNullable<EvidenceSnapshot["identity"]>;
type TraderEvidence = NonNullable<EvidenceSnapshot["traderObservations"]>;
type TopTrader = Extract<TraderEvidence, { status: "observed" }>["value"][number];
type Unavailable = { status: "unavailable"; reason: string };

export type CoinGeckoClient = {
  getCanonicalMint(coinGeckoId: string): Promise<IdentityEvidence>;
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
} & (
  | { mode?: "live"; fetch?: typeof globalThis.fetch; env?: Readonly<Record<string, string | undefined>> }
  | { mode: "recorded"; fetch: typeof globalThis.fetch }
);

export function createCoinGeckoClient(options: CoinGeckoOptions = {}): CoinGeckoClient {
  const { fetch = globalThis.fetch, clock = () => new Date() } = options;
  const provenance = options.mode ?? "live";
  if (options.mode === "recorded" && !options.fetch) throw new TypeError("Recorded mode requires replay fetch.");
  const apiKey = options.mode === "recorded" ? undefined : (options.env ?? process.env).API_COINGECKO;
  if (provenance === "live" && !apiKey?.trim()) throw new TypeError("API_COINGECKO is required in live mode.");
  const headers: Record<string, string> = apiKey ? { "x-cg-pro-api-key": apiKey } : {};

  async function request(locator: string) {
    const { retrievedAt, ...result } = await getProviderJson(fetch, clock, "CoinGecko", proBaseUrl + locator, headers);
    const metadata = { timestamp: { meaning: "retrieved-at", value: retrievedAt }, provenance } as const;
    return { result, metadata };
  }

  function canonicalMint(payload: unknown) {
    const mint = (payload as { platforms?: { solana?: unknown } } | null)?.platforms?.solana;
    return isSolanaAddress(mint) && (!apiKey || !mint.includes(apiKey))
      ? { status: "observed", value: mint, unit: "solana-mint" } as const
      : { status: "unavailable", reason: "CoinGecko platforms.solana is missing or not a valid Solana Mint." } as const;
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
    async getCanonicalMint(coinGeckoId) {
      const locator = `/coins/${encodeURIComponent(coinGeckoId)}`;
      const { result, metadata } = await request(locator);
      return {
        ...(result.status === "observed" ? canonicalMint(result.value) : result),
        ...metadata,
        subject: { network: "solana", coinGeckoId },
        source: { provider: "CoinGecko", locator, field: "platforms.solana" },
      };
    },
    async getTopTraders(outputMint) {
      const locator = `/onchain/networks/solana/tokens/${encodeURIComponent(outputMint)}/top_traders?sort=realized_pnl_usd_desc`;
      const { result, metadata } = await request(locator);
      return {
        ...(result.status === "observed" ? topTraders(result.value, outputMint) : result),
        ...metadata,
        subject: { network: "solana", tokenAddress: outputMint },
        source: { provider: "CoinGecko", locator, field: "data.attributes.traders" },
      };
    },
  };
}
