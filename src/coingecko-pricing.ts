import { coinGeckoUrl } from "./coingecko.ts";
import { getProviderJson, object, unavailable, type Retrieved } from "./provider-json.ts";

const pricePrefix = "/onchain/simple/networks/solana/token_price/";
const decimalsPrefix = "/onchain/networks/solana/tokens/multi/";

export function pricingLocator(mints: readonly string[]) {
  return pricePrefix + [...new Set(mints)].join(",");
}

export function priceField(mint: string) {
  return `data.attributes.token_prices.${mint}`;
}

export type CoinGeckoPricingClient = {
  getPrices(mints: readonly string[]): Promise<ReadonlyMap<string, Retrieved<string>>>;
  getDecimals(mints: readonly string[]): Promise<ReadonlyMap<string, Retrieved<number>>>;
};

type PricingOptions = {
  clock?: () => Date;
  publicApi?: boolean;
  beforeOnchainRequest?: () => Promise<void>;
} & (
  | { mode?: "live"; fetch?: typeof globalThis.fetch; env?: Readonly<Record<string, string | undefined>> }
  | { mode: "recorded"; fetch: typeof globalThis.fetch }
);

export function createCoinGeckoPricingClient(options: PricingOptions = {}): CoinGeckoPricingClient {
  const { fetch = globalThis.fetch, clock = () => new Date(), publicApi = false } = options;
  if (options.mode === "recorded" && !options.fetch) throw new TypeError("Recorded mode requires replay fetch.");
  const key = options.mode === "recorded" || publicApi ? undefined : (options.env ?? process.env).API_COINGECKO;
  if (options.mode !== "recorded" && !publicApi && !key?.trim()) throw new TypeError("API_COINGECKO is required in live mode.");
  const headers: Record<string, string> = key ? { "x-cg-pro-api-key": key } : {};
  const get = async (path: string) => {
    if (options.beforeOnchainRequest) await options.beforeOnchainRequest();
    return getProviderJson(fetch, clock, "CoinGecko", coinGeckoUrl(path, publicApi), headers);
  };

  return {
    async getPrices(mints) {
      const result = await get(pricingLocator(mints));
      const prices = result.status === "observed"
        ? object(object(object(object(result.value)?.data)?.attributes)?.token_prices) : undefined;
      return new Map(mints.map((mint) => {
        if (result.status === "unavailable") return [mint, result];
        const price = prices?.[mint];
        const outcome = typeof price === "string" && (!key || !price.includes(key))
          ? { status: "observed" as const, value: price }
          : unavailable("CoinGecko token_prices entry is missing or invalid for the Mint.");
        return [mint, { ...outcome, retrievedAt: result.retrievedAt }];
      }));
    },
    async getDecimals(mints) {
      const result = await get(decimalsPrefix + [...new Set(mints)].join(","));
      const data = result.status === "observed" ? object(result.value)?.data : undefined;
      const tokens = Array.isArray(data) ? data.map(object).filter((token) => token?.type === "token")
        .map((token) => object(token?.attributes)) : [];
      return new Map(mints.map((mint) => {
        if (result.status === "unavailable") return [mint, result];
        const matches = tokens.filter((token) => token?.address === mint);
        const decimals = matches.length === 1 ? matches[0]?.decimals : undefined;
        const outcome = typeof decimals === "number" && Number.isInteger(decimals) && decimals >= 0 && decimals <= 255
          ? { status: "observed" as const, value: decimals }
          : unavailable("CoinGecko token decimals are missing or invalid for the Mint.");
        return [mint, { ...outcome, retrievedAt: result.retrievedAt }];
      }));
    },
  };
}
