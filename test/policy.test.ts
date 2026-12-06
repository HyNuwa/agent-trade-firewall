import assert from "node:assert/strict";
import { test } from "node:test";
import { createOfflinePolicyLifecycle, validateDraftPolicy, type DraftPolicy } from "../src/policy.ts";

const rule = { id: "R-IDENTITY", required: true, onFailure: "block", maxEvidenceAgeMs: 60_000 } as const;
const draft = {
  schemaVersion: 1,
  revision: "fixture-v1",
  scope: { mode: "synthetic", network: "solana", walletRef: "fixture-wallet" },
  rules: [rule],
} as const satisfies DraftPolicy;

test("Policy lifecycle (25): strict validation identifies malformed or unsupported policy fields", () => {
  const { maxEvidenceAgeMs: _, ...missingThreshold } = rule;
  const invalidDrafts = [
    [null, /\$: expected a structured object/],
    [{ ...draft, schemaVersion: "1" }, /\$\.schemaVersion: expected version 1/],
    [{ ...draft, revision: " " }, /\$\.revision: expected a non-empty string/],
    [{ ...draft, memecoinLimit: 5 }, /\$\.memecoinLimit: unsupported field/],
    [{ ...draft, scope: { ...draft.scope, cluster: "mainnet" } }, /\$\.scope\.cluster: unsupported field/],
    [{ ...draft, scope: { ...draft.scope, network: "ethereum" } }, /\$\.scope\.network: expected "solana"/],
    [{ ...draft, scope: { ...draft.scope, mode: "live" } }, /\$\.scope\.mode: expected "synthetic"/],
    [{ ...draft, scope: { ...draft.scope, walletRef: null } }, /\$\.scope\.walletRef: expected a non-empty string/],
    [{ ...draft, rules: { 0: rule, length: 1 } }, /\$\.rules: expected exactly one/],
    [{ ...draft, rules: [rule, rule] }, /\$\.rules: expected exactly one/],
    [{ ...draft, rules: [{ ...rule, id: "R-PRICE" }] }, /\$\.rules\[0\]\.id: only "R-IDENTITY" is supported/],
    [{ ...draft, rules: [{ ...rule, required: false }] }, /\$\.rules\[0\]\.required: expected true/],
    [{ ...draft, rules: [{ ...rule, onFailure: "escalate" }] }, /\$\.rules\[0\]\.onFailure: expected "block"/],
    [{ ...draft, rules: [{ ...rule, maxEvidenceAgeSeconds: 60 }] }, /\$\.rules\[0\]\.maxEvidenceAgeSeconds: unsupported field/],
    [{ ...draft, rules: [missingThreshold] }, /\$\.rules\[0\]\.maxEvidenceAgeMs: required field is missing/],
    ...["60000", 0.5, -1, Infinity, Number.MAX_SAFE_INTEGER + 1].map((maxEvidenceAgeMs) => [
      { ...draft, rules: [{ ...rule, maxEvidenceAgeMs }] },
      /\$\.rules\[0\]\.maxEvidenceAgeMs: expected a non-negative safe integer in milliseconds/,
    ] as const),
  ] as const;
  for (const [input, error] of invalidDrafts) {
    assert.throws(() => validateDraftPolicy(input), error);
  }
  const validBoundary = { ...draft, rules: [{ ...rule, maxEvidenceAgeMs: 0 }] };
  assert.deepEqual(validateDraftPolicy(validBoundary), validBoundary);
});

test("Policy lifecycle (24–25): only the pending reviewed object can activate an exact revision", () => {
  const lifecycle = createOfflinePolicyLifecycle();
  assert.equal(lifecycle.getActivePolicy(), undefined);
  const reviewed = lifecycle.review(draft);
  assert.equal(lifecycle.getActivePolicy(), undefined);
  assert.throws(() => lifecycle.approve({ ...reviewed }), /exact pending Draft Policy/);
  assert.throws(() => createOfflinePolicyLifecycle().approve(reviewed), /exact pending Draft Policy/);
  assert.throws(() => Object.assign(reviewed.rules[0], { maxEvidenceAgeMs: 0 }), TypeError);
  const approved = lifecycle.approve(reviewed);
  assert.equal(lifecycle.getActivePolicy(), approved);
  assert.throws(() => lifecycle.approve(reviewed), /exact pending Draft Policy/);
  assert.throws(() => Object.assign(approved.scope, { walletRef: "other-wallet" }), TypeError);

  const changed = { ...draft, rules: [{ ...rule, maxEvidenceAgeMs: 10_000 }] };
  assert.throws(() => lifecycle.review(changed), /use a new revision for changes to an approved policy/);
  const superseded = lifecycle.review({ ...changed, revision: "fixture-v2" });
  const pending = lifecycle.review({ ...changed, revision: "fixture-v3" });
  assert.throws(() => lifecycle.approve(superseded), /exact pending Draft Policy/);
  lifecycle.reject(pending);
  assert.throws(() => lifecycle.approve(pending), /exact pending Draft Policy/);
  assert.throws(() => lifecycle.review({ ...changed, rules: [] }), /\$\.rules: expected exactly one/);
  assert.equal(lifecycle.getActivePolicy(), approved);

  const replacement = lifecycle.review({ ...changed, revision: "fixture-v4" });
  assert.equal(lifecycle.getActivePolicy(), approved);
  assert.equal(lifecycle.approve(replacement).revision, "fixture-v4");
  assert.notEqual(lifecycle.getActivePolicy(), approved);
});
