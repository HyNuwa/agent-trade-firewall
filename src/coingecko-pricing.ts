import { getProviderJson, object, unavailable, type Retrieved } from "./provider-json.ts";

const proBaseUrl = "https://pro-api.coingecko.com/api/v3";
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

export function createCoinGeckoPricingClient({
  fetch = globalThis.fetch,
  clock = () => new Date(),
  env = process.env,
}: {
  fetch?: typeof globalThis.fetch;
  clock?: () => Date;
  env?: Readonly<Record<string, string | undefined>>;
} = {}): CoinGeckoPricingClient {
  const key = env.API_COINGECKO;
  if (!key?.trim()) throw new TypeError("API_COINGECKO is required in live mode.");
  const get = (path: string) => getProviderJson(fetch, clock, "CoinGecko", proBaseUrl + path, { "x-cg-pro-api-key": key });

  return {
    async getPrices(mints) {
      const result = await get(pricingLocator(mints));
      const prices = result.status === "observed"
        ? object(object(object(object(result.value)?.data)?.attributes)?.token_prices) : undefined;
      return new Map(mints.map((mint) => {
        if (result.status === "unavailable") return [mint, result];
        const price = prices?.[mint];
        const outcome = typeof price === "string" && !price.includes(key)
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
