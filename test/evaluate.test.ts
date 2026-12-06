import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createOfflineEvaluator,
  type ApprovedPolicy,
  type FixtureSnapshot,
  type TradeIntent,
} from "../src/evaluate.ts";

const intent = {
  network: "solana",
  walletRef: "fixture-wallet",
  inputMint: "fixture-input-mint",
  amount: { value: "100", unit: "atomic" },
  outputAsset: { coinGeckoId: "fixture-listed-token" },
} as const satisfies TradeIntent;

const policy = {
  schemaVersion: 1,
  revision: "fixture-identity-only-v1",
  scope: { mode: "synthetic", network: "solana", walletRef: intent.walletRef },
  rules: [{ id: "R-IDENTITY", required: true, onFailure: "block", maxEvidenceAgeMs: 60_000 }],
} as const satisfies ApprovedPolicy;

const listedToken = { mint: "fixture-canonical-mint", ticker: "TEST" };
const lookalikeToken = { mint: "fixture-lookalike-mint", ticker: "TEST" };
const candidate = {
  subject: { network: "solana", candidateRef: "fixture-candidate-match" },
  source: { provider: "fixture", locator: "test/evaluate.test.ts#candidate" },
  timestamp: { value: "2026-12-06T00:00:05.000Z", meaning: "candidate-observed-at" },
  provenance: "synthetic",
  value: listedToken.mint,
  unit: "solana-mint",
} as const satisfies FixtureSnapshot["candidate"];

const identitySubject = {
  subject: { network: "solana", coinGeckoId: intent.outputAsset.coinGeckoId },
  source: { provider: "CoinGecko", locator: "/coins/fixture-listed-token", field: "platforms.solana" },
  timestamp: { value: "2026-12-06T00:00:00.000Z", meaning: "fixture-retrieved-at" },
  provenance: "synthetic",
} as const;

const identity = {
  ...identitySubject,
  status: "observed",
  value: listedToken.mint,
  unit: "solana-mint",
} as const;

const snapshot = {
  evaluatedAt: "2026-12-06T00:00:10.000Z",
  candidate,
  identity,
} as const satisfies FixtureSnapshot;

test("R-IDENTITY / D-EXPLAIN: matching Canonical Mint allows only the offline identity slice", () => {
  const evaluate = createOfflineEvaluator(snapshot);
  const decision = evaluate(intent, policy);
  assert.equal(decision.verdict, "allow");
  assert.equal(decision.mode, "offline-synthetic");
  assert.equal(decision.policyRevision, policy.revision);
  assert.equal(decision.candidateRef, candidate.subject.candidateRef);
  assert.equal(decision.evaluatedAt, snapshot.evaluatedAt);
  assert.match(decision.decisionRef, /^[a-f0-9]{64}$/);
  assert.deepEqual(evaluate(intent, policy), decision);
  assert.deepEqual(decision.ruleResults, [{
    ruleId: "R-IDENTITY",
    status: "pass",
    explanation: "Candidate Mint fixture-canonical-mint matches the Canonical Mint for fixture-listed-token.",
    observations: [candidate, identity],
  }]);
});

test("R-IDENTITY / D-EXPLAIN: a different Mint with the same ticker hard-blocks with both observations", () => {
  assert.equal(lookalikeToken.ticker, listedToken.ticker);
  const lookalikeCandidate = {
    ...candidate,
    subject: { ...candidate.subject, candidateRef: "fixture-candidate-lookalike" },
    source: { ...candidate.source, locator: "test/evaluate.test.ts#lookalikeCandidate" },
    value: lookalikeToken.mint,
  };
  const evaluate = createOfflineEvaluator({ ...snapshot, candidate: lookalikeCandidate });
  const decision = evaluate(intent, policy);
  assert.equal(decision.verdict, "block");
  assert.equal(decision.candidateRef, lookalikeCandidate.subject.candidateRef);
  assert.deepEqual(decision.ruleResults, [{
    ruleId: "R-IDENTITY",
    status: "fail",
    severity: "hard",
    explanation: "Candidate Mint fixture-lookalike-mint does not match Canonical Mint fixture-canonical-mint for fixture-listed-token.",
    observations: [lookalikeCandidate, identity],
  }]);
});

test("R-IDENTITY / D-EXPLAIN: unavailable Canonical Mint escalates with the cited absence", () => {
  const unavailable = {
    ...identitySubject,
    status: "unavailable",
    reason: "Synthetic response omitted platforms.solana.",
  } as const;
  const evaluate = createOfflineEvaluator({ ...snapshot, identity: unavailable });
  const decision = evaluate(intent, policy);
  assert.equal(decision.verdict, "escalate");
  assert.deepEqual(decision.ruleResults, [{
    ruleId: "R-IDENTITY",
    status: "unknown",
    explanation: "Cannot verify the Canonical Mint for fixture-listed-token: Synthetic response omitted platforms.solana.",
    missingEvidence: unavailable.reason,
    observations: [candidate, unavailable],
  }]);
});

const unusableEvidenceCases = [
  { label: "missing", observation: undefined, reason: /no synthetic identity observation/i },
  { label: "empty", observation: { ...identity, value: "" }, reason: /empty or malformed/i },
  {
    label: "for another listed asset",
    observation: { ...identity, subject: { ...identity.subject, coinGeckoId: "other-token" } },
    reason: /does not belong/i,
  },
  {
    label: "stale",
    observation: { ...identity, timestamp: { ...identity.timestamp, value: "2026-12-05T23:59:00.000Z" } },
    reason: /stale timestamp/i,
  },
];

for (const { label, observation, reason } of unusableEvidenceCases) {
  test(`R-IDENTITY: ${label} evidence cannot pass a required identity check`, () => {
    const evaluate = createOfflineEvaluator({ ...snapshot, identity: observation });
    const decision = evaluate(intent, policy);
    assert.equal(decision.verdict, "escalate");
    const [result] = decision.ruleResults;
    assert.equal(result.status, "unknown");
    assert.match(result.missingEvidence, reason);
    assert.deepEqual(result.observations, observation ? [candidate, observation] : [candidate]);
  });
}

test("R-IDENTITY: an invalid intent or out-of-scope policy is a validation error, not a Decision", () => {
  const evaluate = createOfflineEvaluator(snapshot);
  assert.throws(() => evaluate({ ...intent, outputAsset: { coinGeckoId: "" } }, policy), /Trade Intent/);
  assert.throws(() => evaluate(intent, {
    ...policy,
    scope: { ...policy.scope, walletRef: "another-wallet" },
  }), /Approved Policy/);
});
