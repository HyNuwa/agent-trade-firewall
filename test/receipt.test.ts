import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { test } from "node:test";
import { createOfflineEvaluator, type Decision, type TradeIntent } from "../src/evaluate.ts";
import { createOfflinePolicyLifecycle, type ApprovedPolicy, type DraftPolicy } from "../src/policy.ts";
import {
  canonicalizeJson,
  createAttestationSigner,
  createDecisionReceipt,
  verifyDecisionReceipt,
} from "../src/receipt.ts";

const solMint = "So11111111111111111111111111111111111111112";
const canonicalBonkMint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const lookalikeBonkMint = "CK6JS9WUaqo1UTotacuuXB4y3X4QGoHUWktMkgVGY3C6";

function createSampleEvaluation(): { intent: TradeIntent; policy: ApprovedPolicy; decision: Decision } {
  const lifecycle = createOfflinePolicyLifecycle();
  const draft: DraftPolicy = {
    schemaVersion: 1,
    revision: "receipt-test-v1",
    scope: { mode: "synthetic", network: "solana", walletRef: "receipt-wallet" },
    rules: [
      { id: "R-IDENTITY", required: true, onFailure: "block", maxEvidenceAgeMs: 60_000 },
    ],
  };
  const policy = lifecycle.approve(lifecycle.review(draft));
  const intent: TradeIntent = {
    network: "solana",
    walletRef: "receipt-wallet",
    inputMint: solMint,
    outputMint: lookalikeBonkMint,
    amount: { value: "1000000", unit: "atomic" },
    outputAsset: { coinGeckoId: "bonk" },
  };
  const evaluate = createOfflineEvaluator({
    evaluatedAt: "2026-12-14T23:00:05.000Z",
    candidate: {
      subject: { network: "solana", candidateRef: "cand-bonk-lookalike" },
      source: { provider: "fixture", locator: "fixture://lookalike" },
      timestamp: { value: "2026-12-14T23:00:04.000Z", meaning: "candidate-observed-at" },
      provenance: "synthetic",
      value: lookalikeBonkMint,
      unit: "solana-mint",
    },
    identity: {
      subject: { network: "solana", coinGeckoId: "bonk" },
      source: { provider: "CoinGecko", locator: "/coins/bonk", field: "platforms.solana" },
      timestamp: { value: "2026-12-14T23:00:03.000Z", meaning: "fixture-retrieved-at" },
      provenance: "synthetic",
      status: "observed",
      value: canonicalBonkMint,
      unit: "solana-mint",
    },
  });
  const decision = evaluate(intent, policy);
  assert.equal(decision.verdict, "block");
  return { intent, policy, decision };
}

test("ADR 0004 / Seam C: canonicalizeJson produces identical output regardless of key insertion order", () => {
  const first = {
    z: 1,
    a: { d: true, b: [3, 2, { y: "hi", x: null }], c: undefined },
    "2": "two",
    "10": "ten",
    dropped: undefined,
  };
  const second = {
    "10": "ten",
    a: { c: undefined, b: [3, 2, { x: null, y: "hi" }], d: true },
    "2": "two",
    z: 1,
  };

  assert.equal(canonicalizeJson(first), canonicalizeJson(second));
  assert.equal(
    canonicalizeJson(first),
    '{"10":"ten","2":"two","a":{"b":[3,2,{"x":null,"y":"hi"}],"d":true},"z":1}',
  );
});

test("ADR 0004 / Seam C: canonicalizeJson matches JSON rules for arrays, primitives, Dates, DAGs, and errors", () => {
  assert.equal(canonicalizeJson([undefined, Number.NaN, Number.POSITIVE_INFINITY, -0, null]), "[null,null,null,0,null]");
  assert.equal(canonicalizeJson(new Date("2026-12-14T00:00:00.000Z")), '"2026-12-14T00:00:00.000Z"');

  const shared = { b: 1, a: 2 };
  assert.equal(canonicalizeJson([shared, shared]), '[{"a":2,"b":1},{"a":2,"b":1}]');

  const cycle: Record<string, unknown> = { a: 1 };
  cycle.self = cycle;
  assert.throws(() => canonicalizeJson(cycle), /circular/i);
  assert.throws(() => canonicalizeJson(undefined), TypeError);
  assert.throws(() => canonicalizeJson(1n), TypeError);
});

test("ADR 0004 / W-16: createAttestationSigner creates ephemeral and deterministic Ed25519 signers", () => {
  const ephemeral = createAttestationSigner();
  assert.equal(ephemeral.algorithm, "Ed25519");
  assert.match(ephemeral.keyId, /^ed25519-[0-9a-f]{12}$/);
  assert.match(ephemeral.publicKeyPem, /BEGIN PUBLIC KEY/);

  const pair = generateKeyPairSync("ed25519");
  const privateKeyPem = pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const signerA = createAttestationSigner({ privateKeyPem });
  const signerB = createAttestationSigner({ privateKeyPem });
  assert.equal(signerA.keyId, signerB.keyId);
  assert.equal(signerA.publicKeyPem, signerB.publicKeyPem);

  const customKeyIdSigner = createAttestationSigner({ privateKeyPem, keyId: "prod-atf-2026" });
  assert.equal(customKeyIdSigner.keyId, "prod-atf-2026");

  const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const rsaPem = rsa.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  assert.throws(() => createAttestationSigner({ privateKeyPem: rsaPem }), /Ed25519/);
});

test("D-AUDIT / W-16 / W-17: receiptHash matches Web Crypto SHA-256 and verifies unsigned and signed receipts", async () => {
  const { intent, policy, decision } = createSampleEvaluation();
  const unsigned = createDecisionReceipt({ intent, policy, decision });

  assert.equal(unsigned.receiptVersion, 1);
  assert.equal(unsigned.issuedAt, decision.evaluatedAt);
  assert.equal(unsigned.decisionRef, decision.decisionRef);
  assert.equal(unsigned.mode, decision.mode);
  assert.match(unsigned.receiptHash, /^[0-9a-f]{64}$/);
  assert.equal(unsigned.attestation, undefined);

  // Independently recompute via Web Crypto API (identical to browser verifier path).
  const { receiptHash: _ignoredHash, ...payload } = unsigned;
  const encoded = new TextEncoder().encode(canonicalizeJson(payload));
  const webCryptoDigest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  const webCryptoHex = Buffer.from(webCryptoDigest).toString("hex");
  assert.equal(webCryptoHex, unsigned.receiptHash);

  const unsignedResult = verifyDecisionReceipt(unsigned);
  assert.deepEqual(unsignedResult, {
    valid: true,
    hashValid: true,
    signatureValid: null,
    computedHash: unsigned.receiptHash,
    claimedHash: unsigned.receiptHash,
    decisionRef: decision.decisionRef,
    mode: decision.mode,
    verdict: "block",
    reason: "Receipt SHA-256 hash verified (unsigned receipt).",
  });

  // Signed receipt with Ed25519 attestation survives JSON round-trip and key reordering.
  const signer = createAttestationSigner();
  const signed = createDecisionReceipt({ intent, policy, decision, signer });
  assert.equal(signed.receiptHash, unsigned.receiptHash);
  assert.equal(signed.attestation?.algorithm, "Ed25519");
  assert.equal(signed.attestation?.keyId, signer.keyId);

  const reordered = JSON.parse(JSON.stringify({
    attestation: signed.attestation,
    receiptHash: signed.receiptHash,
    policy: { rules: signed.policy.rules, scope: signed.policy.scope, revision: signed.policy.revision },
    decision: signed.decision,
    intent: { ...signed.intent },
    mode: signed.mode,
    decisionRef: signed.decisionRef,
    issuedAt: signed.issuedAt,
    receiptVersion: signed.receiptVersion,
  }));

  const signedResult = verifyDecisionReceipt(reordered, { expectedPublicKeyPem: signer.publicKeyPem });
  assert.deepEqual(signedResult, {
    valid: true,
    hashValid: true,
    signatureValid: true,
    computedHash: signed.receiptHash,
    claimedHash: signed.receiptHash,
    decisionRef: decision.decisionRef,
    mode: decision.mode,
    verdict: "block",
    reason: "Receipt SHA-256 hash and Ed25519 attestation signature verified.",
  });
});

test("D-AUDIT / W-17 / W-18: verifyDecisionReceipt fails if any payload field is mutated", () => {
  const { intent, policy, decision } = createSampleEvaluation();
  const signer = createAttestationSigner();
  const original = createDecisionReceipt({ intent, policy, decision, signer });

  const mutations: Array<[string, (clone: Record<string, unknown>) => void]> = [
    ["flipped verdict (block -> allow)", (clone) => {
      (clone.decision as Record<string, unknown>).verdict = "allow";
    }],
    ["mutated trade amount", (clone) => {
      ((clone.intent as Record<string, unknown>).amount as Record<string, unknown>).value = "1000001";
    }],
    ["mutated rule status", (clone) => {
      const results = (clone.decision as { ruleResults: Array<Record<string, unknown>> }).ruleResults;
      results[0].status = "pass";
    }],
    ["mutated policy revision", (clone) => {
      (clone.policy as Record<string, unknown>).revision = "tampered-v2";
    }],
    ["mutated evidence value", (clone) => {
      const results = (clone.decision as { ruleResults: Array<{ observations: Array<Record<string, unknown>> }> }).ruleResults;
      results[0].observations[0].value = canonicalBonkMint;
    }],
    ["injected extra top-level property", (clone) => {
      clone.override = true;
    }],
  ];

  for (const [label, mutate] of mutations) {
    const clone = JSON.parse(JSON.stringify(original)) as Record<string, unknown>;
    mutate(clone);
    const result = verifyDecisionReceipt(clone);
    assert.equal(result.valid, false, `Expected tamper detection for ${label}`);
    assert.equal(result.hashValid, false, `Expected hash mismatch for ${label}`);
    assert.notEqual(result.computedHash, result.claimedHash, `Expected different hash for ${label}`);
  }
});

test("D-AUDIT / ADR 0004: verifyDecisionReceipt rejects tampered Ed25519 signatures and mismatched keys", () => {
  const { intent, policy, decision } = createSampleEvaluation();
  const signer = createAttestationSigner();
  const otherSigner = createAttestationSigner();
  const signed = createDecisionReceipt({ intent, policy, decision, signer });

  // Tamper signature bytes directly.
  const badSig = JSON.parse(JSON.stringify(signed));
  const rawSig = Buffer.from(badSig.attestation.signatureBase64, "base64");
  rawSig[0] ^= 0xff;
  badSig.attestation.signatureBase64 = rawSig.toString("base64");
  const badSigResult = verifyDecisionReceipt(badSig);
  assert.equal(badSigResult.hashValid, true);
  assert.equal(badSigResult.signatureValid, false);
  assert.equal(badSigResult.valid, false);

  // Attacker flips verdict AND recomputes receiptHash without private key.
  const forged = JSON.parse(JSON.stringify(signed));
  forged.decision.verdict = "allow";
  const unsignedForged = createDecisionReceipt({
    intent: forged.intent,
    policy: forged.policy,
    decision: forged.decision,
  });
  forged.receiptHash = unsignedForged.receiptHash;
  const forgedResult = verifyDecisionReceipt(forged);
  assert.equal(forgedResult.hashValid, true);
  assert.equal(forgedResult.signatureValid, false);
  assert.equal(forgedResult.valid, false);

  // Swap attestation publicKeyPem to another signer's key.
  const swappedKey = JSON.parse(JSON.stringify(signed));
  swappedKey.attestation.publicKeyPem = otherSigner.publicKeyPem;
  const swappedResult = verifyDecisionReceipt(swappedKey);
  assert.equal(swappedResult.hashValid, true);
  assert.equal(swappedResult.signatureValid, false);
  assert.equal(swappedResult.valid, false);

  // Valid signature, but caller expects a different published public key.
  const wrongExpectedKey = verifyDecisionReceipt(signed, { expectedPublicKeyPem: otherSigner.publicKeyPem });
  assert.equal(wrongExpectedKey.hashValid, true);
  assert.equal(wrongExpectedKey.signatureValid, false);
  assert.equal(wrongExpectedKey.valid, false);

  // Malformed attestation values (null, wrong algorithm).
  const nullAttestation = { ...signed, attestation: null };
  assert.equal(verifyDecisionReceipt(nullAttestation).valid, false);
  assert.equal(verifyDecisionReceipt(nullAttestation).signatureValid, false);

  const wrongAlgorithm = JSON.parse(JSON.stringify(signed));
  wrongAlgorithm.attestation.algorithm = "RSA";
  assert.equal(verifyDecisionReceipt(wrongAlgorithm).valid, false);
  assert.equal(verifyDecisionReceipt(wrongAlgorithm).signatureValid, false);
});

test("D-AUDIT / Seam C: verifyDecisionReceipt rejects structurally invalid receipts", () => {
  for (const invalidInput of [
    null,
    "not-an-object",
    [],
    {},
    { receiptVersion: 2 },
    {
      receiptVersion: 1,
      issuedAt: "2026-12-14T23:00:05.000Z",
      decisionRef: "abc",
      mode: "live",
      receiptHash: "not-a-sha256",
      intent: {},
      policy: { revision: "v1", scope: {}, rules: [] },
      decision: { verdict: "allow", ruleResults: [] },
    },
  ]) {
    const result = verifyDecisionReceipt(invalidInput);
    assert.equal(result.valid, false);
    assert.equal(result.hashValid, false);
    assert.equal(result.signatureValid, null);
    assert.ok(result.reason.length > 0);
  }
});
