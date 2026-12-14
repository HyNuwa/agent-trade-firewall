import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { coinGeckoAttribution } from "../src/coingecko.ts";
import { isSolanaProgramId } from "../src/policy.ts";
import {
  fetchRecentSolanaPools,
  scoutRecordingPath,
  type PoolScoutDex,
  type PoolScoutSort,
} from "../src/pool-scout.ts";

const fakeKey = "fake-scout-provider-credential";
const solMint = "So11111111111111111111111111111111111111112";
const samplePoolAddress = "KnzEoyxVExvZFt8tntpbbyNRfn8rj2dhVz5oAUmAuW4";
const sampleBaseMint = "CNAqFFfeVhnFaWuycjgzgnYCgABEHPRuYYUXcGiWpump";
const samplePoolAddress2 = "97PWx4B59K29bShesjF5nLACcbpKJqesdkfw7BHL56Ra";
const sampleBaseMint2 = "C7yYXexxEw9HtgRbR56af2693pXTks7Y1KUVWhPXhyjB";

function makeMegafilterResponse() {
  return {
    data: [
      {
        id: `solana_${samplePoolAddress}`,
        type: "pool",
        attributes: {
          address: samplePoolAddress,
          name: "harakiri / SOL",
          pool_created_at: "2026-12-14T23:27:12Z",
          reserve_in_usd: "1350.45496",
          volume_usd: { h24: "289.0557" },
          price_change_percentage: { h24: "-12.5" },
          transactions: { h24: { buys: 2, sells: 3, buyers: 2, sellers: 2, unique_traders: 2 } },
        },
        relationships: {
          base_token: { data: { id: `solana_${sampleBaseMint}`, type: "token" } },
          quote_token: { data: { id: `solana_${solMint}`, type: "token" } },
          dex: { data: { id: "pump-fun", type: "dex" } },
        },
      },
      {
        id: `solana_${samplePoolAddress2}`,
        type: "pool",
        attributes: {
          address: samplePoolAddress2,
          name: "GFT / SOL",
          pool_created_at: null,
          reserve_in_usd: null,
          volume_usd: { h24: null },
          price_change_percentage: { h24: null },
          transactions: { h24: null },
        },
        relationships: {
          base_token: { data: { id: `solana_${sampleBaseMint2}`, type: "token" } },
          quote_token: { data: { id: `solana_${solMint}`, type: "token" } },
          dex: { data: { id: "orca", type: "dex" } },
        },
      },
    ],
    included: [
      {
        id: `solana_${sampleBaseMint}`,
        type: "token",
        attributes: { address: sampleBaseMint, symbol: "HARAKIRI" },
      },
      {
        id: `solana_${solMint}`,
        type: "token",
        attributes: { address: solMint, symbol: "SOL" },
      },
      {
        id: "pump-fun",
        type: "dex",
        attributes: { name: "Pump.fun" },
      },
      {
        id: "orca",
        type: "dex",
        attributes: { name: "Orca" },
      },
    ],
  };
}

test("W-13 / W-24 / Seam D: fetchRecentSolanaPools parses live CoinGecko Pro megafilter responses and maps params", async () => {
  const capturedRequests: Array<{ url: URL; apiKey: string | null }> = [];
  const fakeFetch: typeof globalThis.fetch = async (input, init) => {
    capturedRequests.push({
      url: new URL(String(input)),
      apiKey: new Headers(init?.headers).get("x-cg-pro-api-key"),
    });
    return Response.json(makeMegafilterResponse());
  };

  const now = "2026-12-14T23:27:28.432Z";
  const result = await fetchRecentSolanaPools({
    dex: "all",
    sort: "volume",
    limit: 10,
    fetch: fakeFetch,
    clock: () => new Date(now),
    env: { API_COINGECKO: fakeKey },
  });

  assert.equal(capturedRequests.length, 1);
  assert.equal(capturedRequests[0].apiKey, fakeKey);
  assert.equal(capturedRequests[0].url.origin, "https://pro-api.coingecko.com");
  assert.equal(capturedRequests[0].url.pathname, "/api/v3/onchain/pools/megafilter");
  assert.equal(capturedRequests[0].url.searchParams.get("networks"), "solana");
  assert.equal(capturedRequests[0].url.searchParams.get("sort"), "h24_volume_usd_desc");
  assert.equal(capturedRequests[0].url.searchParams.get("dexes"), null);
  assert.equal(capturedRequests[0].url.searchParams.get("include"), "base_token,quote_token,dex");

  assert.equal(result.provenance, "live");
  assert.equal(result.sort, "volume");
  assert.equal(result.dex, "all");
  assert.equal(result.retrievedAt, now);
  assert.equal(result.attribution, coinGeckoAttribution);
  assert.equal(result.fallbackReason, undefined);
  assert.equal(result.pools.length, 2);

  assert.deepEqual(result.pools[0], {
    poolAddress: samplePoolAddress,
    poolName: "harakiri / SOL",
    dexId: "pump-fun",
    dexName: "Pump.fun",
    baseMint: sampleBaseMint,
    baseSymbol: "HARAKIRI",
    quoteSymbol: "SOL",
    reserveUsd: 1350.45496,
    volume24hUsd: 289.0557,
    priceChange24hPct: -12.5,
    poolCreatedAt: "2026-12-14T23:27:12.000Z",
    ageMs: 16_432,
    transactions24h: 5,
  });

  // Unknown/null fields remain null, never fabricated as zero.
  assert.deepEqual(result.pools[1], {
    poolAddress: samplePoolAddress2,
    poolName: "GFT / SOL",
    dexId: "orca",
    dexName: "Orca",
    baseMint: sampleBaseMint2,
    baseSymbol: "GFT",
    quoteSymbol: "SOL",
    reserveUsd: null,
    volume24hUsd: null,
    priceChange24hPct: null,
    poolCreatedAt: null,
    ageMs: null,
    transactions24h: null,
  });
});

test("W-13 / Seam D: fetchRecentSolanaPools maps every sort and dex option cleanly", async () => {
  const seenParams: Array<{ sort: string | null; dexes: string | null }> = [];
  const fakeFetch: typeof globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    seenParams.push({
      sort: url.searchParams.get("sort"),
      dexes: url.searchParams.get("dexes"),
    });
    return Response.json({ data: [] });
  };

  const cases: Array<[PoolScoutSort, PoolScoutDex, string, string | null]> = [
    ["newest", "all", "pool_created_at_desc", null],
    ["volume", "pump-fun", "h24_volume_usd_desc", "pump-fun,pumpswap"],
    ["liquidity", "whirlpool", "reserve_in_usd_desc", "orca"],
    ["transactions", "raydium", "h24_tx_count_desc", "raydium,raydium-clmm"],
    ["newest", "meteora", "pool_created_at_desc", "meteora,meteora-damm-v2,meteora-dbc"],
  ];

  for (const [sort, dex, expectedSort, expectedDexes] of cases) {
    seenParams.length = 0;
    const result = await fetchRecentSolanaPools({
      sort,
      dex,
      fetch: fakeFetch,
      clock: () => new Date("2026-12-14T23:30:00.000Z"),
      env: { API_COINGECKO: fakeKey },
    });
    assert.equal(result.provenance, "live");
    assert.deepEqual(result.pools, []);
    assert.deepEqual(seenParams, [{ sort: expectedSort, dexes: expectedDexes }]);
  }
});

test("W-15 / W-24 / Seam D: committed scout recording loads, filters, sorts, and passes credential scan", async () => {
  const raw = readFileSync(scoutRecordingPath, "utf8");
  const credentialPattern = /x-cg-(?:pro|demo)-api-key|x-api-key|\bCG-[A-Za-z0-9_-]{16,}\b|\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b|\b(?!1{32}\b)[0-9a-f]{32}\b/gi;
  assert.equal(raw.search(credentialPattern), -1, "Scout recording must contain zero credentials.");

  let fetchCalls = 0;
  const neverCalledFetch: typeof globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error("Network fetch must not be called when API_COINGECKO is missing.");
  };

  const allNewest = await fetchRecentSolanaPools({
    dex: "all",
    sort: "newest",
    fetch: neverCalledFetch,
    env: {},
  });
  assert.equal(fetchCalls, 0);
  assert.equal(allNewest.provenance, "recorded");
  assert.equal(allNewest.recordedAt, "2026-12-14T23:27:28.432Z");
  assert.equal(allNewest.retrievedAt, "2026-12-14T23:27:28.432Z");
  assert.equal(allNewest.attribution, coinGeckoAttribution);
  assert.match(allNewest.fallbackReason ?? "", /API_COINGECKO/);
  assert.equal(allNewest.pools.length, 15);

  for (const pool of allNewest.pools) {
    assert.ok(isSolanaProgramId(pool.poolAddress), `Invalid poolAddress: ${pool.poolAddress}`);
    assert.ok(isSolanaProgramId(pool.baseMint), `Invalid baseMint: ${pool.baseMint}`);
    assert.ok(pool.ageMs !== null && pool.ageMs >= 0, `Expected non-negative ageMs for ${pool.poolAddress}`);
  }

  // Recorded DEX filtering works on Pump.fun/PumpSwap and Meteora variants.
  const pumpOnly = await fetchRecentSolanaPools({ dex: "pump-fun", sort: "liquidity", env: {} });
  assert.equal(pumpOnly.provenance, "recorded");
  assert.equal(pumpOnly.pools.length, 13);
  assert.ok(pumpOnly.pools.every((pool) => pool.dexId === "pump-fun" || pool.dexId === "pumpswap"));
  for (let i = 1; i < pumpOnly.pools.length; i++) {
    assert.ok((pumpOnly.pools[i - 1].reserveUsd ?? -1) >= (pumpOnly.pools[i].reserveUsd ?? -1));
  }

  const meteoraOnly = await fetchRecentSolanaPools({ dex: "meteora", sort: "volume", env: {} });
  assert.equal(meteoraOnly.provenance, "recorded");
  assert.equal(meteoraOnly.pools.length, 2);
  assert.ok(meteoraOnly.pools.every((pool) => pool.dexId.startsWith("meteora")));
  assert.ok((meteoraOnly.pools[0].volume24hUsd ?? 0) >= (meteoraOnly.pools[1].volume24hUsd ?? 0));

  const txSorted = await fetchRecentSolanaPools({ dex: "all", sort: "transactions", limit: 5, env: {} });
  assert.equal(txSorted.pools.length, 5);
  assert.equal(txSorted.pools[0].baseSymbol, "MAXIMUS");
  assert.equal(txSorted.pools[0].transactions24h, 82);
  for (let i = 1; i < txSorted.pools.length; i++) {
    assert.ok((txSorted.pools[i - 1].transactions24h ?? -1) >= (txSorted.pools[i].transactions24h ?? -1));
  }
});

test("W-15 / W-25 / Seam D: falls back cleanly to recorded snapshot on timeout, HTTP error, or malformed payload without leaking keys", async (t) => {
  // 1. Timeout after 5s.
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const pendingTimeout = fetchRecentSolanaPools({
    dex: "all",
    sort: "newest",
    fetch: () => new Promise(() => {}),
    clock: () => new Date("2026-12-14T23:30:00.000Z"),
    env: { API_COINGECKO: fakeKey },
  });
  t.mock.timers.tick(5_000);
  const timedOut = await pendingTimeout;
  t.mock.timers.reset();
  assert.equal(timedOut.provenance, "recorded");
  assert.equal(timedOut.pools.length, 15);
  assert.match(timedOut.fallbackReason ?? "", /timed out after 5 seconds/);
  assert.ok(!JSON.stringify(timedOut).includes(fakeKey));

  // 2. HTTP 429 rate limit.
  const rateLimited = await fetchRecentSolanaPools({
    fetch: async () => new Response("rate limited", { status: 429 }),
    clock: () => new Date("2026-12-14T23:30:00.000Z"),
    env: { API_COINGECKO: fakeKey },
  });
  assert.equal(rateLimited.provenance, "recorded");
  assert.match(rateLimited.fallbackReason ?? "", /HTTP 429/);
  assert.ok(!JSON.stringify(rateLimited).includes(fakeKey));

  // 3. HTTP 503 server error.
  const serverError = await fetchRecentSolanaPools({
    fetch: async () => new Response("unavailable", { status: 503 }),
    clock: () => new Date("2026-12-14T23:30:00.000Z"),
    env: { API_COINGECKO: fakeKey },
  });
  assert.equal(serverError.provenance, "recorded");
  assert.match(serverError.fallbackReason ?? "", /HTTP 503/);

  // 4. Malformed payload (missing data array).
  const malformed = await fetchRecentSolanaPools({
    fetch: async () => Response.json({ unexpected: true }),
    clock: () => new Date("2026-12-14T23:30:00.000Z"),
    env: { API_COINGECKO: fakeKey },
  });
  assert.equal(malformed.provenance, "recorded");
  assert.match(malformed.fallbackReason ?? "", /missing a data array/);

  // 5. Network error.
  const networkError = await fetchRecentSolanaPools({
    fetch: async () => {
      throw new Error(`socket failed with ${fakeKey}`);
    },
    clock: () => new Date("2026-12-14T23:30:00.000Z"),
    env: { API_COINGECKO: fakeKey },
  });
  assert.equal(networkError.provenance, "recorded");
  assert.ok(!JSON.stringify(networkError).includes(fakeKey));
});

test("Seam D: fetchRecentSolanaPools validates dex, sort, and limit options", async () => {
  await assert.rejects(
    () => fetchRecentSolanaPools({ dex: "invalid-dex" as PoolScoutDex, env: {} }),
    /Unsupported Pool Scout dex filter/,
  );
  await assert.rejects(
    () => fetchRecentSolanaPools({ sort: "invalid-sort" as PoolScoutSort, env: {} }),
    /Unsupported Pool Scout sort option/,
  );
  await assert.rejects(
    () => fetchRecentSolanaPools({ limit: 0, env: {} }),
    RangeError,
  );
});
