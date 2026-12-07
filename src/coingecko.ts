import { type EvidenceSnapshot } from "./evaluate.ts";
import { isSolanaProgramId as isSolanaAddress } from "./policy.ts";

const proBaseUrl = "https://pro-api.coingecko.com/api/v3";
const timeoutMs = 5_000;

type IdentityEvidence = NonNullable<EvidenceSnapshot["identity"]>;
type TraderEvidence = NonNullable<EvidenceSnapshot["traderObservations"]>;
type TopTrader = Extract<TraderEvidence, { status: "observed" }>["value"][number];
type Unavailable = { status: "unavailable"; reason: string };

export type CoinGeckoClient = {
  getCanonicalMint(coinGeckoId: string): Promise<IdentityEvidence>;
  getTopTraders(outputMint: string): Promise<TraderEvidence>;
};

function readTrader(row: unknown, apiKey: string): TopTrader | Unavailable {
  if (!row || typeof row !== "object") {
    return { status: "unavailable", reason: "CoinGecko traders contains an invalid row." };
  }
  const {
    address, realized_pnl_usd, total_buy_count, total_sell_count, average_buy_price_usd, average_sell_price_usd,
  } = row as Record<string, unknown>;
  const isUsdDecimal = (value: unknown, pattern: RegExp): value is string =>
    typeof value === "string" && pattern.test(value) && !value.includes(apiKey);
  const isCount = (value: unknown): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  const invalid = (field: string): Unavailable => ({
    status: "unavailable",
    reason: `CoinGecko traders.${field} is missing or invalid.`,
  });
  if (!isSolanaAddress(address) || address.includes(apiKey)) return invalid("address");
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

  async function readJson(locator: string, signal: AbortSignal): Promise<{ payload: unknown } | Unavailable> {
    let response: Response;
    try {
      response = await fetch(`${proBaseUrl}${locator}`, {
        headers: { "x-cg-pro-api-key": apiKey },
        redirect: "error",
        signal,
      });
    } catch {
      return { status: "unavailable", reason: "CoinGecko request failed." };
    }
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      return {
        status: "unavailable",
        reason: response.status === 429 ? "CoinGecko rate limit (HTTP 429)." : `CoinGecko returned HTTP ${response.status}.`,
      };
    }

    try {
      return { payload: await response.json() };
    } catch {
      return { status: "unavailable", reason: "CoinGecko returned malformed JSON." };
    }
  }

  async function request(locator: string) {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<Unavailable>((resolve) => {
      timer = setTimeout(() => {
        resolve({ status: "unavailable", reason: "CoinGecko request timed out after 5 seconds." });
        controller.abort();
      }, timeoutMs);
    });
    try {
      const result = await Promise.race([readJson(locator, controller.signal), timeout]);
      const metadata = {
        timestamp: { meaning: "retrieved-at", value: clock().toISOString() },
        provenance: "live",
      } as const;
      return { result, metadata };
    } finally {
      clearTimeout(timer);
    }
  }

  function canonicalMint(payload: unknown) {
    const mint = (payload as { platforms?: { solana?: unknown } } | null)?.platforms?.solana;
    return isSolanaAddress(mint) && !mint.includes(apiKey)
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
        ...("payload" in result ? canonicalMint(result.payload) : result),
        ...metadata,
        subject: { network: "solana", coinGeckoId },
        source: { provider: "CoinGecko", locator, field: "platforms.solana" },
      };
    },
    async getTopTraders(outputMint) {
      const locator = `/onchain/networks/solana/tokens/${encodeURIComponent(outputMint)}/top_traders?sort=realized_pnl_usd_desc`;
      const { result, metadata } = await request(locator);
      return {
        ...("payload" in result ? topTraders(result.payload, outputMint) : result),
        ...metadata,
        subject: { network: "solana", tokenAddress: outputMint },
        source: { provider: "CoinGecko", locator, field: "data.attributes.traders" },
      };
    },
  };
}
