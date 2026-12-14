import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
  type KeyObject,
} from "node:crypto";
import type { Decision, TradeIntent } from "./evaluate.ts";
import type { ApprovedPolicy, DraftPolicy } from "./policy.ts";

const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const ED25519_SIGNATURE_BYTES = 64;

export type AttestationSignerOptions = Readonly<{
  privateKeyPem?: string;
  keyId?: string;
}>;

export type AttestationSigner = Readonly<{
  keyId: string;
  algorithm: "Ed25519";
  publicKeyPem: string;
  sign(digestHex: string): string;
}>;

export type ReceiptAttestation = Readonly<{
  algorithm: "Ed25519";
  keyId: string;
  publicKeyPem: string;
  signatureBase64: string;
}>;

export type ReceiptPolicySnapshot = Readonly<Pick<DraftPolicy, "revision" | "scope" | "rules">>;

export type DecisionReceiptPayload = Readonly<{
  receiptVersion: 1;
  issuedAt: string;
  decisionRef: string;
  mode: Decision["mode"];
  intent: TradeIntent;
  policy: ReceiptPolicySnapshot;
  decision: Decision;
}>;

export type DecisionReceipt = DecisionReceiptPayload & Readonly<{
  receiptHash: string;
  attestation?: ReceiptAttestation;
}>;

export type CreateDecisionReceiptInput = Readonly<{
  intent: TradeIntent;
  policy: ApprovedPolicy | ReceiptPolicySnapshot;
  decision: Decision;
  signer?: AttestationSigner;
}>;

export type ReceiptVerificationOptions = Readonly<{
  expectedPublicKeyPem?: string;
}>;

export type ReceiptVerificationResult = Readonly<{
  valid: boolean;
  hashValid: boolean;
  signatureValid: boolean | null;
  computedHash: string | null;
  claimedHash: string | null;
  decisionRef: string | null;
  mode: string | null;
  verdict: string | null;
  reason: string;
}>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

function serializeCanonical(value: unknown, seen: WeakSet<object>): string | undefined {
  if (value === null) return "null";
  if (value === undefined || typeof value === "function" || typeof value === "symbol") return undefined;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "bigint") {
    throw new TypeError("Cannot serialize BigInt to canonical JSON.");
  }

  if (typeof value === "object") {
    if ("toJSON" in value && typeof (value as { toJSON?: unknown }).toJSON === "function") {
      return serializeCanonical((value as { toJSON: () => unknown }).toJSON(), seen);
    }
    if (seen.has(value)) {
      throw new TypeError("Converting circular structure to canonical JSON.");
    }
    seen.add(value);
    try {
      if (Array.isArray(value)) {
        const items: string[] = [];
        for (let index = 0; index < value.length; index++) {
          const serialized = serializeCanonical(value[index], seen);
          items.push(serialized ?? "null");
        }
        return `[${items.join(",")}]`;
      }

      const record = value as Record<string, unknown>;
      const keys = Object.keys(record).sort();
      const entries: string[] = [];
      for (const key of keys) {
        const serialized = serializeCanonical(record[key], seen);
        if (serialized !== undefined) {
          entries.push(`${JSON.stringify(key)}:${serialized}`);
        }
      }
      return `{${entries.join(",")}}`;
    } finally {
      seen.delete(value);
    }
  }

  return undefined;
}

/**
 * Deterministic sorted-key JSON serializer matching standard JSON encoding for
 * primitives and arrays while sorting plain object keys lexicographically so
 * Node.js and browser Web Crypto compute identical SHA-256 digests.
 */
export function canonicalizeJson(value: unknown): string {
  const serialized = serializeCanonical(value, new WeakSet<object>());
  if (serialized === undefined) {
    throw new TypeError("Cannot canonicalize undefined, function, or symbol at top level.");
  }
  return serialized;
}

function deriveKeyId(publicKey: KeyObject): string {
  const spkiDer = publicKey.export({ type: "spki", format: "der" });
  const fingerprint = sha256Hex(Buffer.isBuffer(spkiDer) ? spkiDer : Buffer.from(spkiDer)).slice(0, 12);
  return `ed25519-${fingerprint}`;
}

export function createAttestationSigner(options: AttestationSignerOptions = {}): AttestationSigner {
  let privateKey: KeyObject;
  let publicKey: KeyObject;

  if (options.privateKeyPem !== undefined) {
    if (typeof options.privateKeyPem !== "string" || options.privateKeyPem.trim().length === 0) {
      throw new TypeError("Attestation privateKeyPem must be a non-empty PEM string.");
    }
    privateKey = createPrivateKey(options.privateKeyPem);
    if (privateKey.asymmetricKeyType !== "ed25519") {
      throw new TypeError(`Expected an Ed25519 private key, received ${privateKey.asymmetricKeyType ?? "unknown"}.`);
    }
    publicKey = createPublicKey(privateKey);
  } else {
    const generated = generateKeyPairSync("ed25519");
    privateKey = generated.privateKey;
    publicKey = generated.publicKey;
  }

  const keyId = options.keyId !== undefined ? options.keyId.trim() : deriveKeyId(publicKey);
  if (keyId.length === 0) {
    throw new TypeError("Attestation keyId must be a non-empty string.");
  }

  const publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();

  return Object.freeze({
    keyId,
    algorithm: "Ed25519",
    publicKeyPem,
    sign(digestHex: string): string {
      if (typeof digestHex !== "string" || digestHex.length === 0) {
        throw new TypeError("Expected a non-empty digest string to sign.");
      }
      return sign(null, Buffer.from(digestHex, "utf8"), privateKey).toString("base64");
    },
  });
}

export function createDecisionReceipt(input: CreateDecisionReceiptInput): DecisionReceipt {
  const { intent, policy, decision, signer } = input;
  const payload: DecisionReceiptPayload = {
    receiptVersion: 1,
    issuedAt: decision.evaluatedAt,
    decisionRef: decision.decisionRef,
    mode: decision.mode,
    intent,
    policy: {
      revision: policy.revision,
      scope: policy.scope,
      rules: policy.rules,
    },
    decision,
  };

  const receiptHash = sha256Hex(canonicalizeJson(payload));
  if (!signer) {
    return { ...payload, receiptHash };
  }

  const attestation: ReceiptAttestation = {
    algorithm: signer.algorithm,
    keyId: signer.keyId,
    publicKeyPem: signer.publicKeyPem,
    signatureBase64: signer.sign(receiptHash),
  };

  return { ...payload, receiptHash, attestation };
}

function verifyAttestation(
  attestation: unknown,
  claimedHash: string,
  expectedPublicKeyPem?: string,
): { valid: boolean; reason?: string } {
  if (!isRecord(attestation)) {
    return { valid: false, reason: "Receipt attestation must be an object." };
  }
  if (attestation.algorithm !== "Ed25519") {
    return { valid: false, reason: "Receipt attestation algorithm must be Ed25519." };
  }
  if (!nonEmptyString(attestation.keyId)) {
    return { valid: false, reason: "Receipt attestation keyId is missing." };
  }
  const publicKeyPem = nonEmptyString(attestation.publicKeyPem);
  if (!publicKeyPem) {
    return { valid: false, reason: "Receipt attestation publicKeyPem is missing." };
  }
  const signatureBase64 = nonEmptyString(attestation.signatureBase64);
  if (!signatureBase64 || !BASE64_PATTERN.test(signatureBase64)) {
    return { valid: false, reason: "Receipt attestation signatureBase64 is missing or invalid." };
  }

  const signature = Buffer.from(signatureBase64, "base64");
  if (signature.length !== ED25519_SIGNATURE_BYTES) {
    return { valid: false, reason: "Receipt attestation signature length is invalid for Ed25519." };
  }

  let publicKey: KeyObject;
  try {
    publicKey = createPublicKey(publicKeyPem);
  } catch {
    return { valid: false, reason: "Receipt attestation publicKeyPem is not a valid public key." };
  }

  if (publicKey.asymmetricKeyType !== "ed25519") {
    return { valid: false, reason: "Receipt attestation public key is not an Ed25519 key." };
  }

  if (expectedPublicKeyPem !== undefined) {
    try {
      const expectedKey = createPublicKey(expectedPublicKeyPem);
      const actualDer = publicKey.export({ type: "spki", format: "der" });
      const expectedDer = expectedKey.export({ type: "spki", format: "der" });
      if (!Buffer.from(actualDer).equals(Buffer.from(expectedDer))) {
        return { valid: false, reason: "Receipt attestation public key does not match the expected attestation key." };
      }
    } catch {
      return { valid: false, reason: "Expected attestation public key is invalid." };
    }
  }

  try {
    const ok = verify(null, Buffer.from(claimedHash, "utf8"), publicKey, signature);
    return ok
      ? { valid: true }
      : { valid: false, reason: "Ed25519 attestation signature verification failed." };
  } catch {
    return { valid: false, reason: "Ed25519 attestation signature verification failed." };
  }
}

export function verifyDecisionReceipt(
  receipt: unknown,
  options: ReceiptVerificationOptions = {},
): ReceiptVerificationResult {
  if (!isRecord(receipt)) {
    return {
      valid: false,
      hashValid: false,
      signatureValid: null,
      computedHash: null,
      claimedHash: null,
      decisionRef: null,
      mode: null,
      verdict: null,
      reason: "Receipt must be a JSON object.",
    };
  }

  const claimedHash = nonEmptyString(receipt.receiptHash);
  const decisionRecord = isRecord(receipt.decision) ? receipt.decision : null;
  const decisionRef = nonEmptyString(receipt.decisionRef) ?? nonEmptyString(decisionRecord?.decisionRef);
  const mode = nonEmptyString(receipt.mode) ?? nonEmptyString(decisionRecord?.mode);
  const verdict = nonEmptyString(decisionRecord?.verdict);

  const invalidStructure = (reason: string): ReceiptVerificationResult => ({
    valid: false,
    hashValid: false,
    signatureValid: null,
    computedHash: null,
    claimedHash,
    decisionRef,
    mode,
    verdict,
    reason,
  });

  if (receipt.receiptVersion !== 1) {
    return invalidStructure("Receipt receiptVersion must be 1.");
  }
  if (!nonEmptyString(receipt.issuedAt)) {
    return invalidStructure("Receipt issuedAt is missing.");
  }
  if (!nonEmptyString(receipt.decisionRef)) {
    return invalidStructure("Receipt decisionRef is missing.");
  }
  if (!nonEmptyString(receipt.mode)) {
    return invalidStructure("Receipt mode is missing.");
  }
  if (!claimedHash || !SHA256_HEX_PATTERN.test(claimedHash)) {
    return invalidStructure("Receipt receiptHash must be a 64-character lowercase SHA-256 hex digest.");
  }
  if (!isRecord(receipt.intent)) {
    return invalidStructure("Receipt intent is missing or malformed.");
  }
  if (
    !isRecord(receipt.policy) ||
    !nonEmptyString(receipt.policy.revision) ||
    !isRecord(receipt.policy.scope) ||
    !Array.isArray(receipt.policy.rules)
  ) {
    return invalidStructure("Receipt policy is missing or malformed.");
  }
  if (
    !decisionRecord ||
    (verdict !== "allow" && verdict !== "block" && verdict !== "escalate") ||
    !Array.isArray(decisionRecord.ruleResults)
  ) {
    return invalidStructure("Receipt decision is missing or malformed.");
  }

  const payloadWithoutHashAndAttestation: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(receipt)) {
    if (key === "receiptHash" || key === "attestation") continue;
    payloadWithoutHashAndAttestation[key] = value;
  }

  let computedHash: string;
  try {
    computedHash = sha256Hex(canonicalizeJson(payloadWithoutHashAndAttestation));
  } catch {
    return invalidStructure("Receipt payload cannot be serialized to canonical JSON.");
  }

  const hashValid = computedHash === claimedHash;
  const hasAttestation = Object.hasOwn(receipt, "attestation") && receipt.attestation !== undefined;

  if (!hasAttestation) {
    return {
      valid: hashValid,
      hashValid,
      signatureValid: null,
      computedHash,
      claimedHash,
      decisionRef,
      mode,
      verdict,
      reason: hashValid
        ? "Receipt SHA-256 hash verified (unsigned receipt)."
        : "Receipt SHA-256 hash mismatch: payload was modified after issuance.",
    };
  }

  const attestationCheck = verifyAttestation(receipt.attestation, claimedHash, options.expectedPublicKeyPem);
  const signatureValid = attestationCheck.valid;
  const valid = hashValid && signatureValid;

  let reason: string;
  if (valid) {
    reason = "Receipt SHA-256 hash and Ed25519 attestation signature verified.";
  } else if (!hashValid && !signatureValid) {
    reason = `Receipt SHA-256 hash mismatch and ${attestationCheck.reason ?? "Ed25519 signature verification failed."}`;
  } else if (!hashValid) {
    reason = "Receipt SHA-256 hash mismatch: payload was modified after issuance.";
  } else {
    reason = attestationCheck.reason ?? "Ed25519 attestation signature verification failed.";
  }

  return {
    valid,
    hashValid,
    signatureValid,
    computedHash,
    claimedHash,
    decisionRef,
    mode,
    verdict,
    reason,
  };
}
