import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createCoinGeckoClient } from "../src/coingecko.ts";
import { createOfflineEvaluator, type Decision, type TradeIntent } from "../src/evaluate.ts";
import { gatherEvidence } from "../src/gather-evidence.ts";
import { createFirewallMcpServer } from "../src/mcp.ts";
import { createOfflinePolicyLifecycle } from "../src/policy.ts";
import { loadReplayBundle } from "../src/replay.ts";

const outputMint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const intent: TradeIntent = {
  network: "solana",
  walletRef: "replay-wallet",
  inputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  outputMint,
  amount: { value: "25000000", unit: "atomic" },
  outputAsset: { coinGeckoId: "bonk" },
};
const { policy } = loadReplayBundle();
const retrievedAt = "2026-12-05T12:00:01.000Z";
const clock = () => new Date(retrievedAt);
const locator = `/onchain/networks/solana/tokens/${outputMint}/top_traders?sort=realized_pnl_usd_desc`;
const metadata = {
  subject: { network: "solana", tokenAddress: outputMint },
  source: { provider: "CoinGecko", locator, field: "data.attributes.traders" },
  timestamp: { meaning: "retrieved-at", value: retrievedAt },
  provenance: "live",
};
const trader = {
  address: "9PHm2cYU8DhwBrbRsqqAjhW9uXVrNR1RaLsvo9oGVeaq",
  realized_pnl_usd: "-127.000000000000000001",
  total_buy_count: 37,
  total_sell_count: 0,
  average_buy_price_usd: "0.000000000000120000000000000001",
  average_sell_price_usd: "1.25",
  unrealized_pnl_usd: null,
};
const observed = {
  ...metadata,
  status: "observed",
  value: [{
    wallet: trader.address,
    realizedPnlUsd: trader.realized_pnl_usd,
    buyCount: trader.total_buy_count,
    sellCount: trader.total_sell_count,
    averageBuyPriceUsd: trader.average_buy_price_usd,
    averageSellPriceUsd: trader.average_sell_price_usd,
  }],
};
const tradersResponse = (traders: unknown) => Response.json({ data: {
  id: `solana_${outputMint}`, type: "top_trader", attributes: { traders },
} });

function clients(traders: typeof globalThis.fetch) {
  const fetch: typeof globalThis.fetch = async (url, init) => {
    const { pathname } = new URL(String(url));
    if (pathname === "/api/v3/coins/bonk") return Response.json({ platforms: { solana: outputMint } });
    if (pathname === `/api/v3/onchain/networks/solana/tokens/${outputMint}/info`) {
      return new Response(null, { status: 404 });
    }
    return traders(url, init);
  };
  return { coinGecko: createCoinGeckoClient({ fetch, clock, env: { API_COINGECKO: "fixture-not-an-api-key" } }), clock };
}

test("D-EXPLAIN: the gatherer uses the output Mint even without a CoinGecko ID and cites each trader's data", async () => {
  const unnamed = { ...intent, outputAsset: {} };
  let requests = 0;
  const snapshot = await gatherEvidence(unnamed, policy, clients(async (url) => {
    requests++;
    assert.equal(String(url), `https://pro-api.coingecko.com/api/v3${locator}`);
    return tradersResponse([trader]);
  }));
  assert.equal(requests, 1);
  assert.deepEqual(snapshot.traderObservations, observed);
  assert.deepEqual(createOfflineEvaluator(snapshot)(unnamed, policy).traderObservations, observed);
});

function assertUnavailable(snapshot: Awaited<ReturnType<typeof gatherEvidence>>, reason: RegExp) {
  const { traderObservations, ...base } = snapshot;
  assert.ok(traderObservations?.status === "unavailable");
  assert.match(traderObservations.reason, reason);
  assert.deepEqual(traderObservations, { ...metadata, status: "unavailable", reason: traderObservations.reason });
  const decision = createOfflineEvaluator(snapshot)(intent, policy);
  const baseline = createOfflineEvaluator(base)(intent, policy);
  assert.deepEqual(decision.traderObservations, traderObservations);
  assert.equal(decision.verdict, baseline.verdict);
  assert.deepEqual(decision.ruleResults, baseline.ruleResults);
}

for (const [label, fetch, reason] of [
  ["404", async () => new Response(null, { status: 404 }), /HTTP 404/],
  ["429", async () => new Response(null, { status: 429 }), /rate limit.*429/i],
  ["request failure", async () => { throw new Error("fixture-not-an-api-key"); }, /request failed/i],
  ["malformed JSON", async () => new Response("{"), /malformed JSON/i],
  ["wrong Mint", async () => Response.json({ data: {
    id: `solana_${intent.inputMint}`, type: "top_trader", attributes: { traders: [trader] },
  } }), /data\.id.*requested Mint/],
  ["missing Mint", async () => Response.json({ data: { type: "top_trader", attributes: { traders: [trader] } } }),
    /data\.id.*requested Mint/],
  ["shape mismatch", async () => tradersResponse({}), /traders/i],
  ["empty sample", async () => tradersResponse([]), /traders/i],
  ["null value", async () => tradersResponse([{ ...trader, average_sell_price_usd: null }]), /average_sell_price_usd/],
  ["unknown value", async () => tradersResponse([{ ...trader, realized_pnl_usd: "unknown" }]), /realized_pnl_usd/],
] as const) {
  test(`D-EXPLAIN: ${label} is unavailable trader Evidence without affecting the Decision`, async () => {
    let requests = 0;
    const snapshot = await gatherEvidence(intent, policy, clients(async () => {
      requests++;
      return fetch();
    }));
    assert.equal(requests, 1);
    assertUnavailable(snapshot, reason);
    assert.ok(!JSON.stringify(snapshot).includes("fixture-not-an-api-key"));
  });
}

test("D-EXPLAIN: a stalled trader request times out and is aborted without affecting the Decision", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let signal: AbortSignal | null | undefined;
  let requests = 0;
  const pending = gatherEvidence(intent, policy, clients((_url, init) => {
    requests++;
    signal = init?.signal;
    return new Promise(() => {});
  }));
  t.mock.timers.tick(5_000);
  assertUnavailable(await pending, /timed out after 5 seconds/i);
  assert.equal(signal?.aborted, true);
  assert.equal(requests, 1);
});

test("R-TRADERS / O-04: adding top-trader Evidence to the same snapshot does not change rule results or verdict", async () => {
  const snapshot = await gatherEvidence(intent, policy, clients(async () => tradersResponse([trader])));
  const { traderObservations, ...base } = snapshot;
  const baseline = createOfflineEvaluator(base)(intent, policy);
  const decision = createOfflineEvaluator(snapshot)(intent, policy);
  assert.deepEqual(traderObservations, observed);
  assert.deepEqual(decision.traderObservations, observed);
  assert.equal(decision.verdict, baseline.verdict);
  assert.deepEqual(decision.ruleResults, baseline.ruleResults);
  assert.ok(decision.ruleResults.every(({ ruleId }) => String(ruleId) !== "R-TRADERS"));
});

test("R-IDENTITY / R-TRADERS: slow informational Evidence cannot expire a Canonical Mint mismatch", async () => {
  const lifecycle = createOfflinePolicyLifecycle();
  const strict = lifecycle.approve(lifecycle.review({
    ...policy,
    rules: [{ ...policy.rules[0], maxEvidenceAgeMs: 100 }],
  }));
  const traders = Promise.withResolvers<Response>();
  let now = new Date(retrievedAt);
  const clock = () => now;
  const coinGecko = createCoinGeckoClient({
    clock,
    env: { API_COINGECKO: "fixture-not-an-api-key" },
    fetch: async (url) => String(url).endsWith("/coins/bonk")
      ? Response.json({ platforms: { solana: intent.inputMint } })
      : traders.promise,
  });
  const pending = gatherEvidence(intent, strict, { coinGecko, clock });
  await new Promise<void>((resolve) => setImmediate(resolve));
  now = new Date(now.getTime() + 101);
  traders.resolve(tradersResponse([trader]));
  const decision = createOfflineEvaluator(await pending)(intent, strict);
  assert.equal(decision.verdict, "block");
  assert.equal(decision.ruleResults[0].status, "fail");
  assert.equal(decision.evaluatedAt, retrievedAt);
  assert.equal(decision.traderObservations?.timestamp.value, now.toISOString());
});

test("D-SURFACES: live MCP advertises and returns informational trader Evidence alongside Rule Results", async () => {
  const server = createFirewallMcpServer({ mode: "live", policy, clients: clients(async () => tradersResponse([trader])) });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "live-top-traders-test", version: "0.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const { tools: [tool] } = await client.listTools();
    assert.ok(tool.outputSchema?.properties?.traderObservations);
    const response = await client.callTool({ name: "evaluate", arguments: intent });
    assert.notEqual(response.isError, true);
    const decision = response.structuredContent as Decision | undefined;
    assert.deepEqual(decision?.traderObservations, observed);
    assert.ok(Array.isArray(decision?.ruleResults));
  } finally {
    await client.close();
    await server.close();
  }
});
