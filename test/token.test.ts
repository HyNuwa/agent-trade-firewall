import assert from "node:assert/strict";
import { test } from "node:test";
import { createOfflineEvaluator, type FixtureSnapshot, type TradeIntent } from "../src/evaluate.ts";
import { createOfflinePolicyLifecycle, type AdditionalRule } from "../src/policy.ts";

const intent = {
  network: "solana",
  walletRef: "fixture-wallet",
  inputMint: "fixture-input-mint",
  amount: { value: "1000", unit: "atomic" },
  outputAsset: { coinGeckoId: "fixture-listed-token" },
  outputMint: "fixture-output-mint",
} as const satisfies TradeIntent;
const candidate = {
  subject: { network: "solana", candidateRef: "fixture-token-candidate" },
  source: { provider: "fixture", locator: "test/token.test.ts#candidate" },
  timestamp: { value: "2026-12-06T00:00:05.000Z", meaning: "candidate-observed-at" },
  provenance: "synthetic",
  value: "fixture-output-mint",
  unit: "solana-mint",
} as const;
const route = {
  subject: {
    ...candidate.subject,
    inputMint: intent.inputMint,
    outputMint: candidate.value,
    inputAmountAtomic: intent.amount.value,
  },
  source: { provider: "fixture", locator: "test/token.test.ts#route" },
  timestamp: { ...candidate.timestamp, meaning: "route-observed-at" },
  provenance: "synthetic",
  status: "observed",
  value: ["fixture-routed-pool"],
  unit: "solana-pool-addresses",
} as const;
const retrieval = { value: "2026-12-06T00:00:00.000Z", meaning: "fixture-retrieved-at" } as const;
const observation = {
  subject: { network: "solana", tokenAddress: candidate.value },
  timestamp: retrieval,
  provenance: "synthetic",
  status: "observed",
} as const;
const tokenCreation = {
  ...observation,
  source: { provider: "fixture", locator: "test/token.test.ts#tokenCreation", field: "token_created_at" },
  value: "2026-12-05T00:00:10.000Z",
} as const;
const poolCreation = {
  ...observation,
  subject: { ...observation.subject, poolAddress: route.value[0] },
  source: {
    provider: "CoinGecko",
    locator: "/onchain/networks/solana/tokens/fixture-output-mint/pools",
    field: "pool_created_at",
  },
  value: tokenCreation.value,
} as const;
const securityCases = [
  ["R-MINT-AUTHORITY", "mint_authority"],
  ["R-FREEZE-AUTHORITY", "freeze_authority"],
  ["R-HONEYPOT", "is_honeypot"],
] as const;
const tokenInfo = { provider: "CoinGecko", locator: "/onchain/networks/solana/tokens/fixture-output-mint/info" } as const;
function signal<Field extends typeof securityCases[number][1]>(field: Field) {
  return {
    ...observation,
    source: { ...tokenInfo, field },
    value: false,
  } as const;
}
const tokenSecurity = {
  mint_authority: signal("mint_authority"),
  freeze_authority: signal("freeze_authority"),
  is_honeypot: signal("is_honeypot"),
};
const snapshot = {
  evaluatedAt: "2026-12-06T00:00:10.000Z",
  candidate,
  identity: {
    subject: { network: "solana", coinGeckoId: intent.outputAsset.coinGeckoId },
    source: { provider: "CoinGecko", locator: "/coins/fixture-listed-token", field: "platforms.solana" },
    timestamp: retrieval,
    provenance: "synthetic",
    status: "observed",
    value: candidate.value,
    unit: "solana-mint",
  },
  route,
  tokenCreation,
  poolCreations: [poolCreation],
  tokenSecurity,
} as const satisfies FixtureSnapshot;
const required = { required: true, onFailure: "block", maxEvidenceAgeMs: 60_000 } as const;
const minAgeMs = 86_400_000;
const securityRules = securityCases.map(([id]) => ({ ...required, id }));

function evaluate(input: FixtureSnapshot, ...rules: AdditionalRule[]) {
  const lifecycle = createOfflinePolicyLifecycle();
  const policy = lifecycle.approve(lifecycle.review({
    schemaVersion: 1,
    revision: "fixture-token-rules",
    scope: { mode: "synthetic", network: "solana", walletRef: intent.walletRef },
    rules: [{ id: "R-IDENTITY", ...required }, ...rules],
  }));
  return createOfflineEvaluator(input)(intent, policy);
}

test("R-AGE / D-EXPLAIN (8): each subject passes at its minimum and blocks one millisecond under", () => {
  for (const [subject, observations] of [["token", [tokenCreation]], ["pool", [route, poolCreation]]] as const) {
    const rule = { ...required, id: "R-AGE", subject, minAgeMs } as const;
    const atMinimum = evaluate(snapshot, rule, ...securityRules);
    assert.equal(atMinimum.verdict, "allow");
    assert.equal(atMinimum.ruleResults[1].status, "pass");
    assert.match(atMinimum.ruleResults[1].explanation, /86400000 ms, at or above the approved minimum of 86400000 ms/);
    assert.deepEqual(atMinimum.ruleResults[1].observations, observations);
    const tooYoung = evaluate(snapshot, { ...rule, minAgeMs: minAgeMs + 1 }, ...securityRules);
    assert.equal(tooYoung.verdict, "block");
    assert.equal(tooYoung.ruleResults[1].status, "fail");
    assert.match(tooYoung.ruleResults[1].explanation, /86400000 ms, below the approved minimum of 86400001 ms/);
  }
});

test("R-AGE (8, 15): a pool is not a token's creation evidence, and unusable token creation is unknown", () => {
  for (const creation of [
    undefined, null,
    { ...tokenCreation, value: "unknown" },
    { ...tokenCreation, value: "2026-12-06T00:00:01.000Z" },
    { ...tokenCreation, value: "2026-12-06T00:00:11.000Z" },
    { ...tokenCreation, timestamp: { ...retrieval, value: "2026-12-05T00:00:00.000Z" } },
    { ...tokenCreation, status: "unavailable", reason: "No known token creation time." },
  ] as const) {
    const decision = evaluate({ ...snapshot, tokenCreation: creation }, { ...required, id: "R-AGE", subject: "token", minAgeMs });
    assert.equal(decision.verdict, "escalate");
    assert.equal(decision.ruleResults[1].status, "unknown");
    assert.deepEqual(decision.ruleResults[1].observations, creation ? [creation] : []);
  }
});

test("R-AGE (8): pool age requires the single routed pool and the candidate token's pools query, not a reserve", () => {
  const rule = { ...required, id: "R-AGE", subject: "pool", minAgeMs } as const;
  const otherToken = {
    ...poolCreation,
    subject: { ...poolCreation.subject, tokenAddress: intent.inputMint },
    source: { ...poolCreation.source, locator: "/onchain/networks/solana/tokens/fixture-input-mint/pools" },
  };
  const otherPool = { ...poolCreation, subject: { ...poolCreation.subject, poolAddress: "unrouted-pool" } };
  const correct = evaluate({ ...snapshot, poolCreations: [otherToken, otherPool, poolCreation] }, rule);
  assert.equal(correct.verdict, "allow");
  assert.deepEqual(correct.ruleResults[1].observations, [route, poolCreation]);
  for (const patch of [
    { poolCreations: null },
    { poolCreations: [otherToken, otherPool] },
    { poolCreations: [poolCreation, poolCreation] },
    { poolCreations: [{ ...poolCreation, source: otherToken.source }] },
    { route: { ...route, value: [...route.value, "second-pool"] } },
  ]) {
    const decision = evaluate({ ...snapshot, ...patch }, rule);
    assert.equal(decision.verdict, "escalate");
    assert.equal(decision.ruleResults[1].status, "unknown");
  }
});

for (const [index, [id, field]] of securityCases.entries()) {
  test(`${id} (9–10, 15, 20): only explicit matching negatives clear the rule; positives block independently`, () => {
    const negative = evaluate(snapshot, ...securityRules);
    assert.equal(negative.verdict, "allow");
    assert.deepEqual(negative.ruleResults.slice(1).map(({ status }) => status), ["pass", "pass", "pass"]);
    assert.deepEqual(negative.ruleResults[index + 1].observations, [tokenSecurity[field]]);
    const positive = { ...tokenSecurity[field], value: true };
    const blocked = evaluate({ ...snapshot, tokenSecurity: { ...tokenSecurity, [field]: positive } }, ...securityRules);
    assert.equal(blocked.verdict, "block");
    assert.deepEqual(blocked.ruleResults.slice(1).filter(({ status }) => status === "fail").map(({ ruleId }) => ruleId), [id]);
    assert.deepEqual(blocked.ruleResults[index + 1].observations, [positive]);

    const evidence = tokenSecurity[field];
    const invalid = [
      undefined, null, { ...evidence, value: null }, { ...evidence, value: "false" }, { ...evidence, value: "unknown" },
      { ...evidence, status: "unavailable", reason: "Provider modeled an unknown flag." },
      { ...evidence, subject: { ...evidence.subject, tokenAddress: intent.inputMint } },
      { ...evidence, source: { ...evidence.source, field: "unrelated_flag" } },
      { ...evidence, timestamp: { ...retrieval, value: "2026-12-05T00:00:00.000Z" } },
    ];
    for (const value of invalid) {
      const decision = evaluate({ ...snapshot, tokenSecurity: { ...tokenSecurity, [field]: value } }, ...securityRules);
      assert.equal(decision.verdict, "escalate");
      assert.deepEqual(decision.ruleResults.slice(1).filter(({ status }) => status === "unknown").map(({ ruleId }) => ruleId), [id]);
      assert.deepEqual(decision.ruleResults[index + 1].observations, value ? [value] : []);
    }
  });
}

test("R-MINT-AUTHORITY / R-HONEYPOT (15, 20): a hard failure blocks without hiding an unknown", () => {
  const decision = evaluate({
    ...snapshot,
    tokenSecurity: { ...tokenSecurity, mint_authority: { ...tokenSecurity.mint_authority, value: true }, is_honeypot: null },
  }, ...securityRules);
  assert.equal(decision.verdict, "block");
  assert.deepEqual(decision.ruleResults.map(({ status }) => status), ["pass", "fail", "pass", "unknown"]);
});

const trust = { ...required, id: "R-TRUST", minTrustScore: 75.5 } as const;
const holders = { ...required, id: "R-HOLDERS", maxTop10HolderPercentage: 40.25 } as const;
const developer = { ...required, id: "R-DEVELOPER", maxDeveloperHoldingPercentage: 5 } as const;
const metricRules = [trust, holders, developer] as const;

function metric<Field extends string, Unit extends string>(field: Field, unit: Unit, value: number) {
  return { ...observation, source: { ...tokenInfo, field }, unit, value } as const;
}
const tokenMetrics = {
  gt_score: metric("gt_score", "gt-score-points", trust.minTrustScore),
  "holders.distribution_percentage.top_10": {
    ...metric("holders.distribution_percentage.top_10", "percent", holders.maxTop10HolderPercentage),
    providerUpdatedAt: { value: "2026-12-05T23:59:50.000Z", meaning: "provider-holders-updated-at" },
  },
  developer_holding_percentage: metric("developer_holding_percentage", "percent", developer.maxDeveloperHoldingPercentage),
} as const satisfies NonNullable<FixtureSnapshot["tokenMetrics"]>;
const metricsSnapshot = { ...snapshot, tokenMetrics };

for (const [index, [field, outside, comparison]] of ([
  ["gt_score", 75.49, "below the approved minimum"],
  ["holders.distribution_percentage.top_10", 40.26, "above the approved maximum"],
  ["developer_holding_percentage", 5.01, "above the approved maximum"],
] as const).entries()) {
  test(`${metricRules[index].id} (11–13, 20–21): passes at the boundary, blocks beyond it, and cites its own observation`, () => {
    const evidence = tokenMetrics[field];
    const atBoundary = evaluate(metricsSnapshot, ...metricRules, ...securityRules);
    assert.equal(atBoundary.verdict, "allow");
    assert.equal(atBoundary.ruleResults[index + 1].status, "pass");
    assert.deepEqual(atBoundary.ruleResults[index + 1].observations, [evidence]);

    const overLimit = { ...evidence, value: outside };
    const decision = evaluate({ ...metricsSnapshot, tokenMetrics: { ...tokenMetrics, [field]: overLimit } }, ...metricRules, ...securityRules);
    assert.equal(decision.verdict, "block");
    assert.deepEqual(decision.ruleResults.filter(({ status }) => status === "fail").map(({ ruleId }) => ruleId), [metricRules[index].id]);
    const result = decision.ruleResults[index + 1];
    assert.ok(result.explanation.includes(`${outside} ${index === 0 ? "GT score points" : "%"}, ${comparison} of ${evidence.value}`));
    assert.deepEqual(result.observations, [overLimit]);
  });

  test(`${metricRules[index].id} (11–13, 15): unusable evidence stays unknown even with both other metrics present`, () => {
    const evidence = tokenMetrics[field];
    for (const value of [
      undefined, null, { ...evidence, value: null }, { ...evidence, value: "unknown" },
      { ...evidence, value: String(evidence.value) }, { ...evidence, value: -0.01 }, { ...evidence, value: 100.01 },
      { ...evidence, value: NaN }, { ...evidence, value: Infinity }, { ...evidence, unit: "fraction" },
      { ...evidence, status: "unavailable", reason: "Provider did not report this metric." },
      { ...evidence, subject: { ...evidence.subject, tokenAddress: intent.inputMint } },
      { ...evidence, source: { ...evidence.source, field: "unrelated_metric" } },
      { ...evidence, source: { ...evidence.source, locator: "/onchain/networks/solana/tokens/fixture-input-mint/info" } },
      { ...evidence, timestamp: { ...retrieval, value: "2026-12-05T00:00:00.000Z" } },
    ]) {
      const metrics = { ...tokenMetrics, [field]: value };
      if (value === undefined) delete metrics[field];
      const decision = evaluate({ ...metricsSnapshot, tokenMetrics: metrics }, ...metricRules);
      assert.equal(decision.verdict, "escalate");
      assert.deepEqual(decision.ruleResults.filter(({ status }) => status === "unknown").map(({ ruleId }) => ruleId), [metricRules[index].id]);
      assert.deepEqual(decision.ruleResults[index + 1].observations, value ? [value] : []);
    }
  });
}

test("R-HOLDERS / R-DEVELOPER (12–13): zero is valid and an available holder update time is checked separately", () => {
  const top10 = tokenMetrics["holders.distribution_percentage.top_10"];
  const observations = {
    ...tokenMetrics,
    developer_holding_percentage: { ...tokenMetrics.developer_holding_percentage, value: 0 },
  };
  const zero = evaluate({ ...metricsSnapshot, tokenMetrics: { ...observations,
    "holders.distribution_percentage.top_10": { ...top10, providerUpdatedAt: undefined, value: 0 },
  } }, { ...holders, maxTop10HolderPercentage: 0 }, { ...developer, maxDeveloperHoldingPercentage: 0 });
  assert.equal(zero.verdict, "allow");
  for (const value of ["unknown", "2026-12-05T00:00:00.000Z", "2026-12-06T00:00:01.000Z"]) {
    const stale = { ...top10, providerUpdatedAt: { ...top10.providerUpdatedAt, value } };
    const decision = evaluate({ ...metricsSnapshot, tokenMetrics: {
      ...observations, "holders.distribution_percentage.top_10": stale,
    } }, holders, developer);
    assert.equal(decision.verdict, "escalate");
    assert.deepEqual(decision.ruleResults.map(({ status }) => status), ["pass", "unknown", "pass"]);
    assert.deepEqual(decision.ruleResults[1].observations, [stale]);
  }
});

test("R-TRUST / R-MINT-AUTHORITY (11): a passing score does not clear a failed security rule", () => {
  const decision = evaluate({
    ...metricsSnapshot,
    tokenSecurity: { ...tokenSecurity, mint_authority: { ...tokenSecurity.mint_authority, value: true } },
  }, ...metricRules, ...securityRules);
  assert.equal(decision.verdict, "block");
  assert.deepEqual(decision.ruleResults.map(({ ruleId, status }) => [ruleId, status]), [
    ["R-IDENTITY", "pass"], ["R-TRUST", "pass"], ["R-HOLDERS", "pass"], ["R-DEVELOPER", "pass"],
    ["R-MINT-AUTHORITY", "fail"], ["R-FREEZE-AUTHORITY", "pass"], ["R-HONEYPOT", "pass"],
  ]);
});
