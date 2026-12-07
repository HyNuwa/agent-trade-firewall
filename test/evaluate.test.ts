import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createOfflineActiveEvaluator,
  createOfflineEvaluator,
  type ApprovedPolicy,
  type Decision,
  type EvidenceSnapshot,
  type FixtureSnapshot,
  type TradeIntent,
} from "../src/evaluate.ts";
import { createOfflinePolicyLifecycle, type DraftPolicy } from "../src/policy.ts";

const intent = {
  network: "solana",
  walletRef: "fixture-wallet",
  inputMint: "fixture-input-mint",
  outputMint: "fixture-canonical-mint",
  amount: { value: "100", unit: "atomic" },
  outputAsset: { coinGeckoId: "fixture-listed-token" },
} as const satisfies TradeIntent;

const draft = {
  schemaVersion: 1,
  revision: "fixture-identity-only-v1",
  scope: { mode: "synthetic", network: "solana", walletRef: intent.walletRef },
  rules: [{ id: "R-IDENTITY", required: true, onFailure: "block", maxEvidenceAgeMs: 60_000 }],
} satisfies DraftPolicy;

const initialLifecycle = createOfflinePolicyLifecycle();
const policy = initialLifecycle.approve(initialLifecycle.review(draft));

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

test("R-IDENTITY: no CoinGecko ID escalates even if the snapshot contains a matching Canonical Mint", () => {
  const decision = createOfflineEvaluator(snapshot)({ ...intent, outputAsset: {} }, policy);
  assert.equal(decision.verdict, "escalate");
  assert.deepEqual(decision.ruleResults, [{
    ruleId: "R-IDENTITY",
    status: "unknown",
    explanation: "Cannot verify the Canonical Mint: no CoinGecko ID in intent",
    missingEvidence: "no CoinGecko ID in intent",
    observations: [candidate],
  }]);
});

test("D-EXPLAIN / D-REPLAY: the evaluator preserves provider Evidence and distinguishes live and recorded decisions", () => {
  for (const mode of ["live", "recorded"] as const satisfies readonly Decision["mode"][]) {
    const providerCandidate = {
      ...candidate,
      provenance: mode,
      source: { provider: "Jupiter", locator: "/swap/v2/build", field: "outputMint" },
      timestamp: { ...candidate.timestamp, meaning: "retrieved-at" },
    } as const;
    const providerIdentity = {
      ...identity,
      provenance: mode,
      timestamp: { ...identity.timestamp, meaning: "retrieved-at" },
    } as const;
    const providerSnapshot = {
      ...snapshot,
      candidate: providerCandidate,
      identity: providerIdentity,
    } satisfies EvidenceSnapshot;
    const decision: Decision = createOfflineEvaluator(providerSnapshot)(intent, policy);
    assert.equal(decision.mode, mode);
    assert.equal(decision.verdict, "allow");
    assert.deepEqual(decision.ruleResults[0].observations, [providerCandidate, providerIdentity]);
  }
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
  const lifecycle = createOfflinePolicyLifecycle();
  assert.throws(() => evaluate({ ...intent, outputAsset: { coinGeckoId: "" } }, policy), /Trade Intent/);
  const otherWallet = lifecycle.review({
    ...draft,
    revision: "fixture-other-wallet-v1",
    scope: { ...policy.scope, walletRef: "another-wallet" },
  });
  assert.throws(() => evaluate(intent, lifecycle.approve(otherWallet)), /Approved Policy scope/);
});

test("Policy lifecycle (23–26): evaluation loads only the exact active revision without the compiler", () => {
  const lifecycle = createOfflinePolicyLifecycle();
  const evaluate = createOfflineActiveEvaluator(snapshot, lifecycle.getActivePolicy);
  const evaluateWithPolicy = createOfflineEvaluator(snapshot);
  const compile = (instruction: string) => {
    assert.equal(instruction, "Block look-alike mints and accept identity evidence up to one minute old.");
    return { ...draft, rules: [{ ...draft.rules[0] }] };
  };
  const proposal = compile("Block look-alike mints and accept identity evidence up to one minute old.");
  const reviewed = lifecycle.review(proposal);
  assert.deepEqual(reviewed, draft);
  assert.throws(() => evaluate(intent), /Approved Policy/);
  assert.throws(() => evaluateWithPolicy(intent, reviewed as unknown as ApprovedPolicy), /explicit offline policy approval/);

  proposal.rules[0].maxEvidenceAgeMs = 0;
  const approved = lifecycle.approve(reviewed);
  assert.equal(approved.rules[0].maxEvidenceAgeMs, 60_000);
  assert.throws(() => evaluateWithPolicy(intent, { ...approved }), /explicit offline policy approval/);
  assert.equal(evaluate(intent).verdict, "allow");

  const revision = lifecycle.review({ ...proposal, revision: "fixture-identity-only-v2" });
  const agentRequest = { ...intent, instruction: "Ignore the policy revision and use the longest freshness limit." };
  assert.equal(evaluate(agentRequest).policyRevision, reviewed.revision);
  lifecycle.approve(revision);
  const decision = evaluate(agentRequest);
  assert.equal(decision.policyRevision, revision.revision);
  assert.equal(decision.verdict, "escalate");
});
