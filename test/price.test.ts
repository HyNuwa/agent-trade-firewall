import assert from "node:assert/strict";
import { test } from "node:test";
import { createOfflineEvaluator, type FixtureSnapshot, type TradeIntent } from "../src/evaluate.ts";
import { createOfflinePolicyLifecycle, type DraftPolicy } from "../src/policy.ts";

const intent = {
  network: "solana",
  walletRef: "fixture-wallet",
  inputMint: "fixture-input-mint",
  amount: { value: "100", unit: "atomic" },
  outputAsset: { coinGeckoId: "fixture-listed-token" },
  outputMint: "fixture-output-mint",
} as const satisfies TradeIntent;

function approve(maxDeviationBps: number) {
  const draft = {
    schemaVersion: 1,
    revision: `fixture-price-${maxDeviationBps}bps`,
    scope: { mode: "synthetic", network: "solana", walletRef: intent.walletRef },
    rules: [
      { id: "R-IDENTITY", required: true, onFailure: "block", maxEvidenceAgeMs: 60_000 },
      { id: "R-PRICE", required: true, onFailure: "block", maxEvidenceAgeMs: 60_000, maxDeviationBps },
    ],
  } satisfies DraftPolicy;
  const lifecycle = createOfflinePolicyLifecycle();
  return lifecycle.approve(lifecycle.review(draft));
}

const candidate = {
  subject: { network: "solana", candidateRef: "fixture-price-candidate" },
  source: { provider: "fixture", locator: "test/price.test.ts#candidate" },
  timestamp: { value: "2026-12-06T00:00:05.000Z", meaning: "candidate-observed-at" },
  provenance: "synthetic",
  value: "fixture-output-mint",
  unit: "solana-mint",
} as const;

const pair = {
  network: "solana",
  inputMint: intent.inputMint,
  outputMint: candidate.value,
  inputAmountAtomic: intent.amount.value,
} as const;

const quote = {
  subject: { ...pair, candidateRef: candidate.subject.candidateRef },
  source: { provider: "fixture", locator: "test/price.test.ts#quote" },
  timestamp: { value: "2026-12-06T00:00:05.000Z", meaning: "quote-observed-at" },
  provenance: "synthetic",
  status: "observed",
  value: "1010000",
  unit: "micro-usd-per-output-token",
} as const;

const referencePrice = {
  subject: { ...pair, coinGeckoId: intent.outputAsset.coinGeckoId },
  source: { provider: "CoinGecko", locator: "/simple/price", field: "fixture-listed-token.usd" },
  timestamp: { value: "2026-12-05T23:59:10.000Z", meaning: "provider-price-updated-at" },
  retrievedAt: "2026-12-06T00:00:05.000Z",
  provenance: "synthetic",
  status: "observed",
  value: "1000000",
  unit: "micro-usd-per-output-token",
} as const;

const snapshot = {
  evaluatedAt: "2026-12-06T00:00:10.000Z",
  candidate,
  identity: {
    subject: { network: "solana", coinGeckoId: intent.outputAsset.coinGeckoId },
    source: { provider: "CoinGecko", locator: "/coins/fixture-listed-token", field: "platforms.solana" },
    timestamp: { value: "2026-12-06T00:00:00.000Z", meaning: "fixture-retrieved-at" },
    provenance: "synthetic",
    status: "observed",
    value: candidate.value,
    unit: "solana-mint",
  },
  quote,
  referencePrice,
} as const satisfies FixtureSnapshot;

test("R-PRICE / D-EXPLAIN (2–3): an exact boundary passes and a tighter approved tolerance blocks the same quote", () => {
  const evaluate = createOfflineEvaluator(snapshot);
  const boundary = evaluate(intent, approve(100));
  assert.equal(boundary.verdict, "allow");
  assert.equal(boundary.ruleResults[0].status, "pass");
  const price = boundary.ruleResults[1];
  assert.equal(price?.ruleId, "R-PRICE");
  assert.equal(price.status, "pass");
  assert.deepEqual(price.observations, [quote, referencePrice]);
  assert.match(price.explanation, /quote \$1\.01 vs \$1 CoinGecko reference.*deviation 100 bps, max 100 bps/i);

  const tighter = evaluate(intent, approve(99));
  assert.equal(tighter.policyRevision, "fixture-price-99bps");
  assert.equal(tighter.verdict, "block");
  assert.equal(tighter.ruleResults[1]?.status, "fail");
  assert.equal(tighter.ruleResults[1].severity, "hard");
  assert.deepEqual(tighter.ruleResults[1].observations, [quote, referencePrice]);
  assert.match(tighter.ruleResults[1].explanation, /deviation 100 bps, max 99 bps/i);
});

test("R-PRICE (2): the absolute gap below market also blocks just outside the boundary", () => {
  const evaluate = createOfflineEvaluator({ ...snapshot, quote: { ...quote, value: "989999" } });
  assert.equal(evaluate(intent, approve(100)).verdict, "block");
});

for (const [limit, quotedPrice] of [[100, "10100001"], [0, "10000001"]] as const) {
  test(`R-PRICE / D-EXPLAIN: a deviation of ${limit}.001 bps is shown beyond the ${limit} bps limit`, () => {
    const exactQuote = { ...quote, value: quotedPrice };
    const exactReference = { ...referencePrice, value: "10000000" };
    const decision = createOfflineEvaluator({ ...snapshot, quote: exactQuote, referencePrice: exactReference })(intent, approve(limit));
    assert.equal(decision.verdict, "block");
    const price = decision.ruleResults[1];
    assert.equal(price.status, "fail");
    assert.match(price.explanation, new RegExp(`deviation >${limit} bps, max ${limit} bps`));
    assert.deepEqual(price.observations, [exactQuote, exactReference]);
  });
}

test("R-PRICE (2): unusable quotes and references retain their evidence and escalate", () => {
  const cases = [
    [{ referencePrice: undefined }, /reference.*missing/i],
    [{ quote: null }, /quote.*missing/i],
    [{ referencePrice: { ...referencePrice, status: "unavailable", reason: "Provider omitted USD." } }, /Provider omitted USD/],
    [{ referencePrice: { ...referencePrice, timestamp: { ...referencePrice.timestamp, value: "2026-12-05T23:59:09.999Z" } } }, /reference.*stale/i],
    [{ quote: { ...quote, timestamp: { ...quote.timestamp, value: "2026-12-06T00:00:11.000Z" } } }, /quote.*future/i],
    [{ referencePrice: { ...referencePrice, unit: "eur-per-output-token" } }, /reference.*unit/i],
    [{ referencePrice: { ...referencePrice, value: "0" } }, /reference.*positive/i],
    [{ referencePrice: { ...referencePrice, subject: { ...pair, coinGeckoId: "other-token" } } }, /reference.*does not match/i],
    [{ referencePrice: { ...referencePrice, subject: { ...referencePrice.subject, inputMint: pair.outputMint, outputMint: pair.inputMint } } }, /reference.*does not match/i],
    [{ referencePrice: { ...referencePrice, subject: { ...referencePrice.subject, inputAmountAtomic: "99" } } }, /reference.*does not match/i],
    [{ quote: { ...quote, subject: { ...quote.subject, candidateRef: "other-candidate" } } }, /quote.*does not match/i],
  ] as const;
  for (const [override, reason] of cases) {
    const input = { ...snapshot, ...override };
    const decision = createOfflineEvaluator(input as FixtureSnapshot)(intent, approve(100));
    assert.equal(decision.verdict, "escalate", String(reason));
    assert.equal(decision.ruleResults[0].status, "pass");
    const result = decision.ruleResults[1];
    assert.equal(result?.status, "unknown");
    assert.match(result.missingEvidence, reason);
    assert.deepEqual(result.observations, [input.quote, input.referencePrice].filter(Boolean));
  }
});

test("R-PRICE / R-IDENTITY (15): a known identity failure still blocks with an unknown price", () => {
  const decision = createOfflineEvaluator({
    ...snapshot,
    candidate: { ...candidate, value: "fixture-lookalike-mint" },
  })(intent, approve(100));
  assert.equal(decision.verdict, "block");
  assert.deepEqual(decision.ruleResults.map(({ ruleId, status }) => [ruleId, status]), [
    ["R-IDENTITY", "fail"],
    ["R-PRICE", "unknown"],
  ]);
});
