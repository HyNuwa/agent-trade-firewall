import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { coinGeckoAttribution, coinGeckoUrl } from "./coingecko.ts";
import { isSolanaProgramId } from "./policy.ts";
import { getProviderJson, object } from "./provider-json.ts";

export const scoutRecordingPath = fileURLToPath(
  new URL("../fixtures/recordings/scout/solana-pools.json", import.meta.url),
);

export type PoolScoutSort = "newest" | "volume" | "liquidity" | "transactions";
export type PoolScoutDex = "all" | "pump-fun" | "whirlpool" | "raydium" | "meteora";

export type ScoutedPool = Readonly<{
  poolAddress: string;
  poolName: string;
  dexId: string;
  dexName: string;
  baseMint: string;
  baseSymbol: string;
  quoteSymbol: string;
  reserveUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  poolCreatedAt: string | null;
  ageMs: number | null;
  transactions24h: number | null;
}>;

export type PoolScoutOptions = Readonly<{
  dex?: PoolScoutDex;
  sort?: PoolScoutSort;
  limit?: number;
  fetch?: typeof globalThis.fetch;
  clock?: () => Date;
  env?: Readonly<Record<string, string | undefined>>;
  recordingPath?: string;
}>;

export type PoolScoutResult = Readonly<{
  provenance: "live" | "recorded";
  sort: PoolScoutSort;
  dex: PoolScoutDex;
  retrievedAt: string;
  recordedAt?: string;
  sourceLocator: string;
  pools: readonly ScoutedPool[];
  attribution: string;
  fallbackReason?: string;
}>;

const sortToMegafilterParam = {
  newest: "pool_created_at_desc",
  volume: "h24_volume_usd_desc",
  liquidity: "reserve_in_usd_desc",
  transactions: "h24_tx_count_desc",
} as const satisfies Record<PoolScoutSort, string>;

const dexToMegafilterParam = {
  "pump-fun": "pump-fun,pumpswap",
  whirlpool: "orca",
  raydium: "raydium,raydium-clmm",
  meteora: "meteora,meteora-damm-v2,meteora-dbc",
} as const satisfies Record<Exclude<PoolScoutDex, "all">, string>;

const knownDexLabels: Readonly<Record<string, string>> = {
  "pump-fun": "Pump.fun",
  pumpswap: "PumpSwap",
  orca: "Orca Whirlpool",
  "orca-whirlpool": "Orca Whirlpool",
  whirlpool: "Orca Whirlpool",
  raydium: "Raydium",
  "raydium-clmm": "Raydium CLMM",
  "raydium-cp": "Raydium CP",
  meteora: "Meteora",
  "meteora-damm-v2": "Meteora DAMM V2",
  "meteora-dbc": "Meteora DBC",
};

const DEFAULT_LIMIT = 15;
const MAX_LIMIT = 50;

function isValidSort(value: unknown): value is PoolScoutSort {
  return typeof value === "string" && Object.hasOwn(sortToMegafilterParam, value);
}

function isValidDex(value: unknown): value is PoolScoutDex {
  return value === "all" || (typeof value === "string" && Object.hasOwn(dexToMegafilterParam, value));
}

function normalizeLimit(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_LIMIT;
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit < 1) {
    throw new RangeError("Pool Scout limit must be a positive finite number.");
  }
  return Math.min(Math.trunc(limit), MAX_LIMIT);
}

function matchesDexFilter(dexId: string, filter: PoolScoutDex): boolean {
  if (filter === "all") return true;
  const normalized = dexId.toLowerCase();
  switch (filter) {
    case "pump-fun":
      return normalized === "pump-fun" || normalized === "pumpswap";
    case "whirlpool":
      return normalized === "orca" || normalized === "orca-whirlpool" || normalized === "whirlpool";
    case "raydium":
      return normalized === "raydium" || normalized.startsWith("raydium-");
    case "meteora":
      return normalized === "meteora" || normalized.startsWith("meteora-");
  }
}

function parseFiniteNumber(value: unknown, allowNegative: boolean): number | null {
  let parsed: number;
  if (typeof value === "number") {
    parsed = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (allowNegative ? !/^-?\d+(?:\.\d+)?$/.test(trimmed) : !/^\d+(?:\.\d+)?$/.test(trimmed)) {
      return null;
    }
    parsed = Number(trimmed);
  } else {
    return null;
  }
  if (!Number.isFinite(parsed)) return null;
  if (!allowNegative && parsed < 0) return null;
  return parsed;
}

function parseIsoTimestamp(value: unknown): { iso: string; millis: number } | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(trimmed)) return null;
  const millis = Date.parse(trimmed);
  if (!Number.isFinite(millis)) return null;
  return { iso: new Date(millis).toISOString(), millis };
}

function parseTransactions24h(transactions: unknown): number | null {
  const h24 = object(object(transactions)?.h24);
  if (!h24) return null;
  const buys = h24.buys;
  const sells = h24.sells;
  if (
    typeof buys !== "number" ||
    !Number.isSafeInteger(buys) ||
    buys < 0 ||
    typeof sells !== "number" ||
    !Number.isSafeInteger(sells) ||
    sells < 0
  ) {
    return null;
  }
  return buys + sells;
}

function parseSymbolsFromPoolName(poolName: string): { base: string | null; quote: string | null } {
  const parts = poolName.split("/");
  if (parts.length < 2) return { base: null, quote: null };
  const base = parts[0]?.trim() || null;
  const rawQuote = parts[1]?.trim() ?? "";
  const quote = rawQuote.replace(/\s+\d+(?:\.\d+)?%$/, "").trim() || null;
  return { base, quote };
}

function extractSolanaMint(tokenId: unknown, includedAddress?: string): string | null {
  if (typeof includedAddress === "string" && isSolanaProgramId(includedAddress)) {
    return includedAddress;
  }
  if (typeof tokenId === "string" && tokenId.startsWith("solana_")) {
    const candidate = tokenId.slice("solana_".length);
    if (isSolanaProgramId(candidate)) return candidate;
  }
  return null;
}

function containsSecret(values: readonly string[], secret?: string): boolean {
  if (!secret) return false;
  return values.some((value) => value.includes(secret));
}

function parseMegafilterPools(
  payload: unknown,
  referenceTimeIso: string,
  apiKey?: string,
): { ok: true; pools: ScoutedPool[] } | { ok: false; reason: string } {
  const root = object(payload);
  if (!root || !Array.isArray(root.data)) {
    return { ok: false, reason: "CoinGecko megafilter payload is missing a data array." };
  }

  const tokensById = new Map<string, { address?: string; symbol?: string }>();
  const dexNamesById = new Map<string, string>();
  if (Array.isArray(root.included)) {
    for (const rawEntry of root.included) {
      const entry = object(rawEntry);
      const id = typeof entry?.id === "string" ? entry.id : undefined;
      const attrs = object(entry?.attributes);
      if (!id || !attrs) continue;
      if (entry?.type === "token") {
        tokensById.set(id, {
          address: typeof attrs.address === "string" ? attrs.address : undefined,
          symbol: typeof attrs.symbol === "string" && attrs.symbol.trim() ? attrs.symbol.trim() : undefined,
        });
      } else if (entry?.type === "dex" && typeof attrs.name === "string" && attrs.name.trim()) {
        dexNamesById.set(id, attrs.name.trim());
      }
    }
  }

  const referenceMillis = Date.parse(referenceTimeIso);
  const pools: ScoutedPool[] = [];

  for (const rawRow of root.data) {
    const row = object(rawRow);
    if (!row || row.type !== "pool") continue;

    const attrs = object(row.attributes);
    const relationships = object(row.relationships);
    if (!attrs || !relationships) continue;

    const poolAddress = attrs.address;
    if (!isSolanaProgramId(poolAddress)) continue;

    const baseTokenId = object(object(relationships.base_token)?.data)?.id;
    const quoteTokenId = object(object(relationships.quote_token)?.data)?.id;
    const baseTokenInfo = typeof baseTokenId === "string" ? tokensById.get(baseTokenId) : undefined;
    const quoteTokenInfo = typeof quoteTokenId === "string" ? tokensById.get(quoteTokenId) : undefined;

    const baseMint = extractSolanaMint(baseTokenId, baseTokenInfo?.address);
    if (!baseMint) continue;

    const rawDexId = object(object(relationships.dex)?.data)?.id;
    const dexId = typeof rawDexId === "string" && rawDexId.trim() ? rawDexId.trim() : "unknown";
    const dexName = dexNamesById.get(dexId) ?? knownDexLabels[dexId] ?? dexId;

    const rawPoolName = typeof attrs.name === "string" ? attrs.name.trim() : "";
    const parsedNames = parseSymbolsFromPoolName(rawPoolName);
    const baseSymbol = baseTokenInfo?.symbol ?? parsedNames.base ?? "UNKNOWN";
    const quoteSymbol = quoteTokenInfo?.symbol ?? parsedNames.quote ?? "UNKNOWN";
    const poolName = rawPoolName || `${baseSymbol} / ${quoteSymbol}`;

    if (containsSecret([poolAddress, poolName, dexId, dexName, baseMint, baseSymbol, quoteSymbol], apiKey)) {
      continue;
    }

    const created = parseIsoTimestamp(attrs.pool_created_at);
    const ageMs =
      created !== null && Number.isFinite(referenceMillis) && referenceMillis >= created.millis
        ? referenceMillis - created.millis
        : null;

    pools.push({
      poolAddress,
      poolName,
      dexId,
      dexName,
      baseMint,
      baseSymbol,
      quoteSymbol,
      reserveUsd: parseFiniteNumber(attrs.reserve_in_usd, false),
      volume24hUsd: parseFiniteNumber(object(attrs.volume_usd)?.h24, false),
      priceChange24hPct: parseFiniteNumber(object(attrs.price_change_percentage)?.h24, true),
      poolCreatedAt: created?.iso ?? null,
      ageMs,
      transactions24h: parseTransactions24h(attrs.transactions),
    });
  }

  if (root.data.length > 0 && pools.length === 0) {
    return { ok: false, reason: "CoinGecko megafilter payload contained no valid Solana pools." };
  }

  return { ok: true, pools };
}

function compareDescNullable(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b - a;
}

function sortPools(pools: readonly ScoutedPool[], sort: PoolScoutSort): ScoutedPool[] {
  return [...pools].sort((left, right) => {
    switch (sort) {
      case "newest": {
        const leftTime = left.poolCreatedAt ? Date.parse(left.poolCreatedAt) : null;
        const rightTime = right.poolCreatedAt ? Date.parse(right.poolCreatedAt) : null;
        return compareDescNullable(leftTime, rightTime);
      }
      case "volume":
        return compareDescNullable(left.volume24hUsd, right.volume24hUsd);
      case "liquidity":
        return compareDescNullable(left.reserveUsd, right.reserveUsd);
      case "transactions":
        return compareDescNullable(left.transactions24h, right.transactions24h);
    }
  });
}

function buildMegafilterLocator(dex: PoolScoutDex, sort: PoolScoutSort): string {
  const params = new URLSearchParams({
    networks: "solana",
    sort: sortToMegafilterParam[sort],
    include: "base_token,quote_token,dex",
  });
  if (dex !== "all") {
    params.set("dexes", dexToMegafilterParam[dex]);
  }
  return `/onchain/pools/megafilter?${params.toString()}`;
}

function locatorFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/^\/api\/v3/, "");
    return `${path}${parsed.search}`;
  } catch {
    return "/onchain/pools/megafilter?networks=solana";
  }
}

function loadRecordedFallback(
  recordingPath: string,
  dex: PoolScoutDex,
  sort: PoolScoutSort,
  limit: number,
  fallbackReason: string,
): PoolScoutResult {
  const raw = readFileSync(recordingPath, "utf8");
  const document = object(JSON.parse(raw));
  const responses = Array.isArray(document?.responses) ? document.responses : undefined;
  const firstResponse = responses ? object(responses[0]) : undefined;
  const recordedAt = typeof firstResponse?.retrievedAt === "string"
    ? firstResponse.retrievedAt
    : typeof document?.evaluatedAt === "string"
      ? document.evaluatedAt
      : typeof document?.recordedAt === "string"
        ? document.recordedAt
        : undefined;
  const recordingUrl = typeof firstResponse?.url === "string"
    ? firstResponse.url
    : typeof document?.url === "string"
      ? document.url
      : "";
  const rawBody = firstResponse ? firstResponse.body : document?.body;
  const body = typeof rawBody === "string" ? JSON.parse(rawBody) : rawBody;
  if (!recordedAt || !Number.isFinite(Date.parse(recordedAt)) || !body) {
    throw new TypeError("Recorded Pool Scout snapshot is missing recordedAt or body.");
  }

  const parsed = parseMegafilterPools(body, recordedAt);
  if (!parsed.ok) {
    throw new TypeError(`Recorded Pool Scout snapshot is malformed: ${parsed.reason}`);
  }

  const filtered = parsed.pools.filter((pool) => matchesDexFilter(pool.dexId, dex));
  const sorted = sortPools(filtered, sort).slice(0, limit);

  return {
    provenance: "recorded",
    sort,
    dex,
    retrievedAt: recordedAt,
    recordedAt,
    sourceLocator: locatorFromUrl(recordingUrl),
    pools: sorted,
    attribution: coinGeckoAttribution,
    fallbackReason,
  };
}

export async function fetchRecentSolanaPools(options: PoolScoutOptions = {}): Promise<PoolScoutResult> {
  const dex = options.dex ?? "all";
  const sort = options.sort ?? "newest";
  if (!isValidDex(dex)) {
    throw new TypeError(`Unsupported Pool Scout dex filter: ${String(dex)}.`);
  }
  if (!isValidSort(sort)) {
    throw new TypeError(`Unsupported Pool Scout sort option: ${String(sort)}.`);
  }

  const limit = normalizeLimit(options.limit);
  const fetchFn = options.fetch ?? globalThis.fetch;
  const clock = options.clock ?? (() => new Date());
  const env = options.env ?? process.env;
  const recordingPath = options.recordingPath ?? scoutRecordingPath;
  const apiKey = env.API_COINGECKO?.trim();

  if (!apiKey) {
    return loadRecordedFallback(
      recordingPath,
      dex,
      sort,
      limit,
      "API_COINGECKO is not configured; showing recorded CoinGecko Pro snapshot.",
    );
  }

  const sourceLocator = buildMegafilterLocator(dex, sort);
  const url = coinGeckoUrl(sourceLocator, false);
  const outcome = await getProviderJson(fetchFn, clock, "CoinGecko", url, {
    "x-cg-pro-api-key": apiKey,
  });

  if (outcome.status === "unavailable") {
    const safeReason = outcome.reason.replaceAll(apiKey, "[REDACTED]");
    return loadRecordedFallback(
      recordingPath,
      dex,
      sort,
      limit,
      `${safeReason} Showing recorded CoinGecko Pro snapshot.`,
    );
  }

  const parsed = parseMegafilterPools(outcome.value, outcome.retrievedAt, apiKey);
  if (!parsed.ok) {
    return loadRecordedFallback(
      recordingPath,
      dex,
      sort,
      limit,
      `${parsed.reason} Showing recorded CoinGecko Pro snapshot.`,
    );
  }

  const filtered = dex === "all" ? parsed.pools : parsed.pools.filter((pool) => matchesDexFilter(pool.dexId, dex));

  return {
    provenance: "live",
    sort,
    dex,
    retrievedAt: outcome.retrievedAt,
    sourceLocator,
    pools: filtered.slice(0, limit),
    attribution: coinGeckoAttribution,
  };
}
