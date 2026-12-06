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

test("R-TRUST / R-HOLDERS / R-DEVELOPER (11–13, 25): each rule requires its own bounded threshold", () => {
  const { id: _, ...shared } = rule;
  for (const [id, field, valid] of [
    ["R-TRUST", "minTrustScore", 75.5],
    ["R-HOLDERS", "maxTop10HolderPercentage", 100],
    ["R-DEVELOPER", "maxDeveloperHoldingPercentage", 0],
  ] as const) {
    const metric = { ...shared, id, [field]: valid };
    const metricDraft = (...rules: unknown[]) => ({ ...draft, rules: [rule, ...rules] });
    assert.deepEqual(validateDraftPolicy(metricDraft(metric)).rules, [rule, metric]);
    assert.throws(() => validateDraftPolicy(metricDraft({ ...shared, id })), new RegExp(`${field}: required field is missing`));
    for (const invalid of ["5", null, -0.01, 100.01, Infinity, NaN]) {
      assert.throws(() => validateDraftPolicy(metricDraft({ ...metric, [field]: invalid })),
        new RegExp(`${field}: expected a finite number from 0 to 100`));
    }
    assert.throws(() => validateDraftPolicy(metricDraft(metric, metric)), /already configured/);
  }
});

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
    [{ ...draft, rules: [rule, rule] }, /\$\.rules\[1\]\.id: expected a supported optional rule/],
    [{ ...draft, rules: [{ ...rule, id: "R-POOL" }] }, /\$\.rules\[0\]\.id: expected "R-IDENTITY"/],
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

test("R-PRICE (3): the price constraint requires an explicit non-negative integer threshold", () => {
  const { id: _, ...shared } = rule;
  const price = { ...shared, id: "R-PRICE" };
  const priceDraft = (priceRule: unknown) => ({ ...draft, rules: [rule, priceRule] });

  assert.throws(() => validateDraftPolicy(priceDraft(price)), /\$\.rules\[1\]\.maxDeviationBps: required field is missing/);
  for (const maxDeviationBps of ["100", -1, 0.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => validateDraftPolicy(priceDraft({ ...price, maxDeviationBps })), /\$\.rules\[1\]\.maxDeviationBps: expected a non-negative safe integer/);
  }
  const exact = { ...price, maxDeviationBps: 0 };
  const reviewed = validateDraftPolicy(priceDraft(exact));
  assert.deepEqual(reviewed.rules, [rule, exact]);
  assert.ok(Object.isFrozen(reviewed.rules[1]));
});

test("R-LIQUIDITY / R-SIZE (6–7): pool constraints require explicit thresholds and appear at most once", () => {
  const { id: _, ...shared } = rule;
  const liquidity = { ...shared, id: "R-LIQUIDITY", minReserveMicroUsd: 0 };
  const size = { ...shared, id: "R-SIZE", maxOrderBpsOfReserve: 0 };
  const poolDraft = (...poolRules: unknown[]) => ({ ...draft, rules: [rule, ...poolRules] });

  const { minReserveMicroUsd: __, ...noMinimum } = liquidity;
  assert.throws(() => validateDraftPolicy(poolDraft(noMinimum)), /\$\.rules\[1\]\.minReserveMicroUsd: required field is missing/);
  for (const invalidValue of ["1000", -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(
      () => validateDraftPolicy(poolDraft({ ...liquidity, minReserveMicroUsd: invalidValue })),
      /\$\.rules\[1\]\.minReserveMicroUsd: expected a non-negative safe integer in micro-USD/,
    );
    assert.throws(
      () => validateDraftPolicy(poolDraft(liquidity, { ...size, maxOrderBpsOfReserve: invalidValue })),
      /\$\.rules\[2\]\.maxOrderBpsOfReserve: expected a non-negative safe integer in basis points/,
    );
  }
  assert.throws(() => validateDraftPolicy(poolDraft({ ...size, minReserveMicroUsd: 0 })), /\$\.rules\[1\]\.minReserveMicroUsd: unsupported field/);
  assert.throws(() => validateDraftPolicy(poolDraft(size, liquidity, size)), /\$\.rules\[3\]\.id: "R-SIZE" is already configured/);
  assert.throws(() => validateDraftPolicy(poolDraft({ ...size, id: "R-POOL" })), /\$\.rules\[1\]\.id: expected a supported optional rule/);

  const reviewed = validateDraftPolicy(poolDraft(size, liquidity));
  assert.deepEqual(reviewed.rules, [rule, size, liquidity]);
  assert.ok(reviewed.rules.every(Object.isFrozen));
});

test("R-AGE / token security (8–10): policies require an explicit age subject and threshold, and one rule per ID", () => {
  const { id: _, ...shared } = rule;
  const age = { ...shared, id: "R-AGE", subject: "pool", minAgeMs: 0 };
  const mint = { ...shared, id: "R-MINT-AUTHORITY" };
  const freeze = { ...shared, id: "R-FREEZE-AUTHORITY" };
  const honeypot = { ...shared, id: "R-HONEYPOT" };
  const tokenDraft = (...rules: unknown[]) => ({ ...draft, rules: [rule, ...rules] });

  const { subject, minAgeMs, ...withoutAgeFields } = age;
  assert.throws(() => validateDraftPolicy(tokenDraft({ ...withoutAgeFields, minAgeMs })), /\.subject: required field is missing/);
  assert.throws(() => validateDraftPolicy(tokenDraft({ ...withoutAgeFields, subject })), /\.minAgeMs: required field is missing/);
  assert.throws(() => validateDraftPolicy(tokenDraft({ ...age, subject: "either" })), /\.subject: expected "token" or "pool"/);
  for (const invalidAge of ["1000", -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(
      () => validateDraftPolicy(tokenDraft({ ...age, minAgeMs: invalidAge })),
      /\.minAgeMs: expected a non-negative safe integer in milliseconds/,
    );
  }
  assert.throws(() => validateDraftPolicy(tokenDraft(age, { ...age, subject: "token" })), /"R-AGE" is already configured/);
  assert.throws(() => validateDraftPolicy(tokenDraft(mint, mint)), /"R-MINT-AUTHORITY" is already configured/);
  assert.throws(() => validateDraftPolicy(tokenDraft({ ...honeypot, minAgeMs: 0 })), /\.minAgeMs: unsupported field/);
  const reviewed = validateDraftPolicy(tokenDraft(age, mint, freeze, honeypot));
  assert.deepEqual(reviewed.rules, [rule, age, mint, freeze, honeypot]);
  assert.ok(reviewed.rules.every(Object.isFrozen));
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
