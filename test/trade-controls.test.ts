import assert from "node:assert/strict";
import { test } from "node:test";
import { createOfflineEvaluator, type FixtureSnapshot, type TradeIntent } from "../src/evaluate.ts";
import { createOfflinePolicyLifecycle, validateDraftPolicy, type AdditionalRule, type DraftPolicy } from "../src/policy.ts";

const intent = {
  network: "solana",
  walletRef: "fixture-wallet",
  inputMint: "fixture-input-mint",
  amount: { value: "30000000", unit: "atomic" },
  outputAsset: { coinGeckoId: "fixture-listed-token" },
  outputMint: "fixture-output-mint",
} as const satisfies TradeIntent;

const candidate = {
  subject: { network: "solana", candidateRef: "fixture-unsigned-candidate" },
  source: { provider: "fixture", locator: "test/trade-controls.test.ts#candidate" },
  timestamp: { value: "2026-12-06T00:00:05.000Z", meaning: "candidate-observed-at" },
  provenance: "synthetic",
  value: "fixture-output-mint",
  unit: "solana-mint",
} as const;

const snapshot = {
  candidate,
  evaluatedAt: "2026-12-06T00:00:10.000Z",
  identity: {
    subject: { network: "solana", coinGeckoId: intent.outputAsset.coinGeckoId },
    source: { provider: "CoinGecko", locator: "/coins/fixture-listed-token", field: "platforms.solana" },
    timestamp: { value: "2026-12-06T00:00:00.000Z", meaning: "fixture-retrieved-at" },
    provenance: "synthetic",
    status: "observed",
    value: candidate.value,
    unit: "solana-mint",
  },
} as const satisfies FixtureSnapshot;

// Test-only: the candidate spends 30 synthetic USD on input principal; fees are not modeled.
const orderValue = {
  subject: { ...candidate.subject, inputMint: intent.inputMint, inputAmountAtomic: intent.amount.value },
  source: { provider: "fixture", locator: "test/trade-controls.test.ts#orderValue" },
  timestamp: { value: candidate.timestamp.value, meaning: "order-valued-at" },
  provenance: "synthetic",
  status: "observed",
  value: "30000000",
  unit: "micro-usd",
} as const;

// Real public ID examples, not live observations or a recommended allowlist:
// https://solana.com/docs/core/programs
// https://solana.com/docs/tokens
const systemProgram = "11111111111111111111111111111111";
const tokenProgram = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const computeBudgetProgram = "ComputeBudget111111111111111111111111111111";

const programs = {
  subject: candidate.subject,
  source: { provider: "fixture", locator: "test/trade-controls.test.ts#programs" },
  timestamp: { value: candidate.timestamp.value, meaning: "programs-observed-at" },
  provenance: "synthetic",
  status: "observed",
  value: [systemProgram, tokenProgram],
  unit: "solana-program-ids",
  coverage: "complete",
} as const;

const required = { required: true, onFailure: "block", maxEvidenceAgeMs: 60_000 } as const;
const capRule = { ...required, id: "R-TRADE-CAP", maxSpendMicroUsd: 30_000_000 } as const;
const programsRule = { ...required, id: "R-PROGRAMS", allowedProgramIds: [...programs.value] } as const;

function draft(...rules: AdditionalRule[]) {
  return {
    schemaVersion: 1,
    revision: "fixture-trade-controls",
    scope: { mode: "synthetic", network: "solana", walletRef: intent.walletRef },
    rules: [{ id: "R-IDENTITY", ...required }, ...rules],
  } satisfies DraftPolicy;
}

function approve(...rules: Parameters<typeof draft>) {
  const lifecycle = createOfflinePolicyLifecycle();
  return lifecycle.approve(lifecycle.review(draft(...rules)));
}

test("R-TRADE-CAP (story 16) passes at the cap and hard-blocks one micro-USD above it", () => {
  const policy = approve(capRule);
  const equal = createOfflineEvaluator({ ...snapshot, orderValue })(intent, policy);
  assert.equal(equal.verdict, "allow");
  assert.deepEqual(equal.ruleResults[1], {
    ruleId: "R-TRADE-CAP",
    status: "pass",
    explanation: "Candidate spend of 30000000 micro-USD is within the approved per-trade cap of 30000000 micro-USD.",
    observations: [candidate, orderValue],
  });

  const above = { ...orderValue, value: "30000001" };
  const evaluate = createOfflineEvaluator({ ...snapshot, orderValue: above });
  const blocked = evaluate(intent, policy);
  assert.equal(blocked.verdict, "block");
  assert.deepEqual(blocked.ruleResults[1], {
    ruleId: "R-TRADE-CAP",
    status: "fail",
    severity: "hard",
    explanation: "Candidate spend of 30000001 micro-USD exceeds the approved per-trade cap of 30000000 micro-USD.",
    observations: [candidate, above],
  });
  assert.equal(evaluate(intent, approve({ ...capRule, maxSpendMicroUsd: 30_000_001 })).verdict, "allow");
});

test("R-TRADE-CAP leaves missing, unusable, or mismatched valuation unknown", () => {
  const policy = approve(capRule);
  const cases = [
    null,
    { ...orderValue, status: "unavailable", reason: "Fixture valuation unavailable." },
    { ...orderValue, timestamp: { ...orderValue.timestamp, value: "2026-12-05T23:58:00.000Z" } },
    { ...orderValue, subject: { ...orderValue.subject, candidateRef: "other-candidate" } },
    { ...orderValue, subject: { ...orderValue.subject, inputMint: "other-mint" } },
    { ...orderValue, subject: { ...orderValue.subject, inputAmountAtomic: "1" } },
    { ...orderValue, value: "30.00" },
  ] as const satisfies readonly FixtureSnapshot["orderValue"][];
  for (const value of cases) {
    const decision = createOfflineEvaluator({ ...snapshot, orderValue: value })(intent, policy);
    assert.equal(decision.verdict, "escalate");
    assert.equal(decision.ruleResults[1].status, "unknown");
    assert.deepEqual(decision.ruleResults[1].observations, value ? [candidate, value] : [candidate]);
  }
});

test("R-PROGRAMS (story 18) passes a complete allowed set and hard-blocks a known disallowed program", () => {
  const policy = approve(programsRule);
  const allowed = createOfflineEvaluator({ ...snapshot, programs })(intent, policy);
  assert.equal(allowed.verdict, "allow");
  assert.deepEqual(allowed.ruleResults[1], {
    ruleId: "R-PROGRAMS",
    status: "pass",
    explanation: `All candidate program IDs [${programs.value.join(", ")}] are in the approved allowlist [${programs.value.join(", ")}].`,
    observations: [candidate, programs],
  });

  const disallowed = { ...programs, value: [...programs.value, computeBudgetProgram] };
  for (const coverage of ["complete", "partial"] as const) {
    const observation = { ...disallowed, coverage };
    const blocked = createOfflineEvaluator({ ...snapshot, programs: observation })(intent, approve(capRule, programsRule));
    assert.equal(blocked.verdict, "block");
    assert.equal(blocked.ruleResults[1].status, "unknown");
    assert.deepEqual(blocked.ruleResults[2], {
      ruleId: "R-PROGRAMS",
      status: "fail",
      severity: "hard",
      explanation: `Candidate program IDs ${computeBudgetProgram} are outside the approved allowlist [${programs.value.join(", ")}].`,
      observations: [candidate, observation],
    });
  }
});

test("R-PROGRAMS hard-blocks a known disallowed ID alongside a malformed entry", () => {
  const observation = { ...programs, value: ["Jupiter", ...programs.value, computeBudgetProgram] };
  const decision = createOfflineEvaluator({ ...snapshot, programs: observation })(intent, approve(programsRule));
  assert.equal(decision.verdict, "block");
  assert.deepEqual(decision.ruleResults[1], {
    ruleId: "R-PROGRAMS",
    status: "fail",
    severity: "hard",
    explanation: `Candidate program IDs ${computeBudgetProgram} are outside the approved allowlist [${programs.value.join(", ")}].`,
    observations: [candidate, observation],
  });
});

test("R-PROGRAMS never clears unresolved or non-transaction program evidence", () => {
  const policy = approve(programsRule);
  const cases = [
    null,
    { ...programs, status: "unavailable", reason: "Fixture programs unavailable." },
    { ...programs, coverage: "partial" },
    { ...programs, value: [] },
    { ...programs, value: ["Jupiter"] },
    { ...programs, subject: { ...programs.subject, candidateRef: "other-candidate" } },
    { ...programs, timestamp: { ...programs.timestamp, value: "2026-12-06T00:00:11.000Z" } },
  ] as const satisfies readonly FixtureSnapshot["programs"][];
  for (const evidence of cases) {
    const decision = createOfflineEvaluator({ ...snapshot, programs: evidence })(intent, policy);
    assert.equal(decision.verdict, "escalate");
    assert.equal(decision.ruleResults[1].status, "unknown");
    assert.deepEqual(decision.ruleResults[1].observations, evidence ? [candidate, evidence] : [candidate]);
  }
});

test("R-TRADE-CAP and R-PROGRAMS require explicit valid policy values", () => {
  const { maxSpendMicroUsd: _maxSpendMicroUsd, ...noCap } = capRule;
  const { allowedProgramIds: _allowedProgramIds, ...noAllowlist } = programsRule;
  for (const rule of [
    noCap, { ...capRule, maxSpendMicroUsd: -1 }, { ...capRule, maxSpendMicroUsd: 0.5 },
    { ...capRule, maxSpendMicroUsd: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    assert.throws(() => validateDraftPolicy({ ...draft(), rules: [...draft().rules, rule] }), /maxSpendMicroUsd/);
  }
  for (const rule of [
    noAllowlist, { ...programsRule, allowedProgramIds: "Jupiter" },
    { ...programsRule, allowedProgramIds: ["Jupiter"] },
    { ...programsRule, allowedProgramIds: [systemProgram + "1"] },
    { ...programsRule, allowedProgramIds: Array(1) },
  ]) {
    assert.throws(() => validateDraftPolicy({ ...draft(), rules: [...draft().rules, rule] }), /allowedProgramIds/);
  }

  const allowedProgramIds = [systemProgram, tokenProgram];
  const policy = approve({ ...programsRule, allowedProgramIds });
  allowedProgramIds.pop();
  const approvedRule = policy.rules[1];
  assert.equal(approvedRule.id, "R-PROGRAMS");
  assert.deepEqual(approvedRule, programsRule);
  assert.ok(Object.isFrozen(approvedRule.allowedProgramIds));
  assert.equal(createOfflineEvaluator({ ...snapshot, programs })(intent, policy).verdict, "allow");
  const denyAll = approve({ ...programsRule, allowedProgramIds: [] });
  assert.equal(createOfflineEvaluator({ ...snapshot, programs })(intent, denyAll).verdict, "block");
});
