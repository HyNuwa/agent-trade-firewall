import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { createCoinGeckoClient } from "../src/coingecko.ts";
import { createOfflineEvaluator, type TradeIntent } from "../src/evaluate.ts";
import { gatherEvidence, type EvidenceClients } from "../src/gather-evidence.ts";
import { createOfflinePolicyLifecycle } from "../src/policy.ts";

const listedMint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const pumpMint = "8J69rbLTzWWgUJziFY8jeu5tDwEPBwUz4pKBMr5rpump";
const listed: TradeIntent = {
  network: "solana",
  walletRef: "fixture-wallet",
  inputMint: "So11111111111111111111111111111111111111112",
  outputMint: listedMint,
  amount: { value: "1000000", unit: "atomic" },
  outputAsset: { coinGeckoId: "bonk" },
};
const fresh: TradeIntent = { ...listed, outputMint: pumpMint, outputAsset: {} };
const time = "2026-12-05T12:00:01.000Z";
const updated = "2026-12-05T12:00:00.000Z";
const clock = () => new Date(time);
const env = { API_COINGECKO: "fixture-not-a-real-api-key" };
const required = { required: true, onFailure: "block", maxEvidenceAgeMs: 60_000 } as const;
const lifecycle = createOfflinePolicyLifecycle();
const policy = lifecycle.approve(lifecycle.review({
  schemaVersion: 1,
  revision: "fixture-live-token-info",
  scope: { mode: "synthetic", network: "solana", walletRef: listed.walletRef },
  rules: [
    { id: "R-IDENTITY", ...required },
    { id: "R-HONEYPOT", ...required },
    { id: "R-MINT-AUTHORITY", ...required },
    { id: "R-FREEZE-AUTHORITY", ...required },
    { id: "R-TRUST", minTrustScore: 60, ...required },
    { id: "R-HOLDERS", maxTop10HolderPercentage: 50, ...required },
    { id: "R-DEVELOPER", maxDeveloperHoldingPercentage: 10, ...required },
  ],
}));
const fields = [
  "is_honeypot", "mint_authority", "freeze_authority", "gt_score",
  "holders.distribution_percentage.top_10", "developer_holding_percentage",
] as const;
const listedAttributes = {
  coingecko_coin_id: "bonk",
  is_honeypot: false,
  mint_authority: "no",
  freeze_authority: "no",
  gt_score: 82.5,
  holders: { distribution_percentage: { top_10: "32.9547" }, last_updated: "2026-12-05T12:00:00Z" },
  developer_holding_percentage: "0",
};
const freshAttributes = {
  coingecko_coin_id: null,
  launchpad_details: { completed: false, graduation_percentage: 1 },
  is_honeypot: "unknown",
  mint_authority: null,
  freeze_authority: "no",
  gt_score: null,
  holders: null,
};
const locator = (mint: string) => `/onchain/networks/solana/tokens/${mint}/info`;
function tokenResponse(attributes: object, address = listedMint) {
  return Response.json({ data: { id: `solana_${address}`, type: "token", attributes: { ...attributes, address } } });
}
function metadata(tokenAddress: string, field: string) {
  return {
    subject: { network: "solana", tokenAddress },
    source: { provider: "CoinGecko", locator: locator(tokenAddress), field },
    timestamp: { meaning: "retrieved-at", value: time },
    provenance: "live",
  };
}
function gather(trade: TradeIntent, tokenFetch: typeof globalThis.fetch, {
  market, approved = policy, gatherClock = clock, traderFetch = async () => new Response(null, { status: 404 }),
}: {
  market?: EvidenceClients["market"];
  approved?: typeof policy;
  gatherClock?: typeof clock;
  traderFetch?: typeof globalThis.fetch;
} = {}) {
  const fetch: typeof globalThis.fetch = async (url, init) => {
    const { pathname } = new URL(String(url));
    if (pathname.endsWith("/coins/bonk")) return Response.json({ platforms: { solana: listedMint } });
    if (pathname.endsWith("/top_traders")) return traderFetch(url, init);
    return tokenFetch(url, init);
  };
  return gatherEvidence(trade, approved, {
    coinGecko: createCoinGeckoClient({ fetch, clock: gatherClock, env }), clock: gatherClock, market,
  });
}
function observations(snapshot: Awaited<ReturnType<typeof gather>>) {
  const [honeypot, mint, freeze, score, holders, developer] = fields;
  return [
    snapshot.tokenSecurity?.[honeypot], snapshot.tokenSecurity?.[mint], snapshot.tokenSecurity?.[freeze],
    snapshot.tokenMetrics?.[score], snapshot.tokenMetrics?.[holders], snapshot.tokenMetrics?.[developer],
  ];
}

test("D-EXPLAIN: listed token info normalizes and cites all six observations, including explicit zero", async () => {
  const requests: string[] = [];
  const snapshot = await gather(listed, async (url) => {
    requests.push(String(url));
    return tokenResponse(listedAttributes);
  });
  assert.deepEqual(requests, [`https://pro-api.coingecko.com/api/v3${locator(listedMint)}`]);
  const expected = [
    { value: false }, { value: false }, { value: false },
    { value: 82.5, unit: "gt-score-points" },
    { value: 32.9547, unit: "percent", providerUpdatedAt: { meaning: "provider-holders-updated-at", value: updated } },
    { value: 0, unit: "percent" },
  ].map((value, i) => ({ ...metadata(listedMint, fields[i]), status: "observed", ...value }));
  assert.deepEqual(observations(snapshot), expected);
  const decision = createOfflineEvaluator(snapshot)(listed, policy);
  assert.equal(decision.verdict, "escalate");
  assert.deepEqual(decision.ruleResults.slice(1).map((r) => r.status), fields.map(() => "pass"));
  assert.deepEqual(decision.ruleResults.slice(1).map((r) => r.observations), expected.map((e) => [e]));
  assert.match(decision.ruleResults[1].explanation, /live observation/);
});

test("R-HONEYPOT / R-MINT-AUTHORITY / R-FREEZE-AUTHORITY / R-TRUST / R-HOLDERS / R-DEVELOPER: a fresh pump.fun token with null, missing and unknown fields escalates", async () => {
  const snapshot = await gather(fresh, async () => tokenResponse(freshAttributes, pumpMint));
  const evidence = observations(snapshot);
  const decision = createOfflineEvaluator(snapshot)(fresh, policy);
  assert.equal(decision.verdict, "escalate");
  for (const [i, result] of decision.ruleResults.slice(1).entries()) {
    const observation = evidence[i];
    if (i === 2) {
      assert.deepEqual(observation, { ...metadata(pumpMint, fields[i]), status: "observed", value: false });
      assert.equal(result.status, "pass");
    } else {
      assert.equal(observation?.status, "unavailable");
      assert.match(observation.reason, /missing|unknown|invalid/i);
      assert.deepEqual(observation, { ...metadata(pumpMint, fields[i]), status: "unavailable", reason: observation.reason });
      assert.equal(result.status, "unknown");
      assert.equal(result.missingEvidence, observation.reason);
    }
    assert.deepEqual(result.observations, [observation]);
  }
});

test("R-MINT-AUTHORITY: a confirmed active authority blocks despite a passing trust score", async () => {
  const snapshot = await gather(listed, async () => tokenResponse({ ...listedAttributes, mint_authority: "yes" }));
  const decision = createOfflineEvaluator(snapshot)(listed, policy);
  assert.equal(decision.verdict, "block");
  assert.equal(decision.ruleResults.find((r) => r.ruleId === "R-MINT-AUTHORITY")?.status, "fail");
  assert.equal(decision.ruleResults.find((r) => r.ruleId === "R-TRUST")?.status, "pass");
});

test("D-GATE: live token rules apply alongside passing market rules for a Jupiter Swap Candidate", async () => {
  const allowedProgram = "11111111111111111111111111111111";
  const approved = lifecycle.approve(lifecycle.review({
    ...policy,
    revision: "fixture-live-token-info-with-market",
    rules: [
      ...policy.rules,
      { id: "R-PRICE", maxDeviationBps: 0, ...required },
      { id: "R-PROGRAMS", allowedProgramIds: [allowedProgram], ...required },
      { id: "R-TRADE-CAP", maxSpendMicroUsd: 1_000_000, ...required },
    ],
  }));
  const observed = <T>(value: T) => ({ status: "observed", value, retrievedAt: time } as const);
  const market: NonNullable<EvidenceClients["market"]> = {
    jupiter: {
      build: async () => ({
        quote: observed(listed.amount.value),
        instructions: observed({ candidateRef: "fixture-jupiter-candidate", programIds: [allowedProgram] }),
        route: { status: "unavailable", reason: "Fixture Build omitted the route.", retrievedAt: time },
      }),
    },
    pricing: {
      getPrices: async (mints) => new Map(mints.map((mint) => [mint, observed("1")])),
      getDecimals: async (mints) => new Map(mints.map((mint) => [mint, observed(6)])),
    },
  };
  for (const [is_honeypot, status, verdict] of [
    [false, "pass", "allow"], [true, "fail", "block"], ["unknown", "unknown", "escalate"],
  ] as const) {
    const snapshot = await gather(listed, async () => tokenResponse({ ...listedAttributes, is_honeypot }), { approved, market });
    const decision = createOfflineEvaluator(snapshot)(listed, approved);
    assert.equal(snapshot.candidate.source.provider, "Jupiter");
    assert.equal(decision.verdict, verdict);
    for (const result of decision.ruleResults) {
      assert.equal(result.status, result.ruleId === "R-HONEYPOT" ? status : "pass", result.ruleId);
    }
  }
});

function expectUnavailable(snapshot: Awaited<ReturnType<typeof gather>>, reason: string) {
  const expected = fields.map((field) => ({ ...metadata(listedMint, field), status: "unavailable", reason }));
  assert.deepEqual(observations(snapshot), expected);
  const decision = createOfflineEvaluator(snapshot)(listed, policy);
  assert.equal(decision.ruleResults[0].status, "pass");
  assert.equal(decision.verdict, "escalate");
  for (const [i, result] of decision.ruleResults.slice(1).entries()) {
    assert.equal(result.status, "unknown");
    assert.equal(result.missingEvidence, reason);
    assert.deepEqual(result.observations, [expected[i]]);
  }
}

test("R-HONEYPOT / R-TRADERS: token info sets the evaluation time, but later trader info does not", async () => {
  const token = Promise.withResolvers<Response>();
  const traders = Promise.withResolvers<Response>();
  let now = clock();
  const pending = gather(listed, () => token.promise, { gatherClock: () => now, traderFetch: () => traders.promise });
  await setImmediate();
  now = new Date(now.getTime() + 1);
  const tokenTime = now.toISOString();
  token.resolve(tokenResponse(listedAttributes));
  await setImmediate();
  now = new Date(now.getTime() + required.maxEvidenceAgeMs + 1);
  traders.resolve(new Response(null, { status: 404 }));
  const snapshot = await pending;
  const decision = createOfflineEvaluator(snapshot)(listed, policy);
  assert.equal(decision.evaluatedAt, tokenTime);
  assert.equal(decision.ruleResults[1].status, "pass");
  assert.equal(decision.traderObservations?.status, "unavailable");
  assert.equal(decision.traderObservations.timestamp.value, now.toISOString());
});

for (const [failure, response, reason] of [
  ["HTTP 404", () => new Response("not found", { status: 404 }), "CoinGecko returned HTTP 404."],
  ["HTTP 429", () => new Response("slow down", { status: 429 }), "CoinGecko rate limit (HTTP 429)."],
  ["malformed JSON", () => new Response("{"), "CoinGecko returned malformed JSON."],
  ["missing attributes", () => Response.json({ data: null }), "CoinGecko token info is missing or does not match the requested Mint."],
  ["different Mint", () => tokenResponse(listedAttributes, pumpMint), "CoinGecko token info is missing or does not match the requested Mint."],
  ["fetch error", () => { throw new Error(env.API_COINGECKO); }, "CoinGecko request failed."],
] as const) {
  test(`D-EXPLAIN: token info ${failure} marks all six fields unavailable, without retry`, async () => {
    let calls = 0;
    const snapshot = await gather(listed, async () => {
      calls++;
      return response();
    });
    expectUnavailable(snapshot, reason);
    assert.equal(calls, 1);
  });
}

test("D-EXPLAIN: a stalled token info response body times out and is aborted at 5 seconds with no retry", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  let signal: AbortSignal | null | undefined;
  let beginBody!: () => void;
  let started = false;
  const bodyStarted = new Promise<void>((resolve) => { beginBody = resolve; });
  const pending = gather(listed, async (_url, init) => {
    calls++;
    signal = init?.signal;
    return new Response(new ReadableStream({ pull: () => {
      started = true;
      beginBody();
      return new Promise(() => {});
    } }));
  });
  await Promise.race([bodyStarted, pending]);
  assert.equal(started, true);
  await setImmediate();
  t.mock.timers.tick(4_999);
  assert.equal(signal?.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(signal?.aborted, true);
  expectUnavailable(await pending, "CoinGecko request timed out after 5 seconds.");
  assert.equal(calls, 1);
});
