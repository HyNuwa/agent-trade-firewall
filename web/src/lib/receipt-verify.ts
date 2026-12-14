import type { DecisionReceipt } from "../types";

const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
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
 * Deterministic sorted-key JSON canonicalizer byte-identical to src/receipt.ts
 * so browser Web Crypto SHA-256 verification matches Node.js crypto 1:1.
 */
export function canonicalizeJson(value: unknown): string {
  const serialized = serializeCanonical(value, new WeakSet<object>());
  if (serialized === undefined) {
    throw new TypeError("Cannot canonicalize undefined, function, or symbol at top level.");
  }
  return serialized;
}

async function sha256HexBrowser(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digestBuffer = await crypto.subtle.digest("SHA-256", encoded);
  const bytes = new Uint8Array(digestBuffer);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

export type LocalReceiptVerification = {
  valid: boolean;
  hashValid: boolean;
  computedHash: string | null;
  claimedHash: string | null;
  decisionRef: string | null;
  policyRevision: string | null;
  mode: string | null;
  verdict: string | null;
  evidenceCount: number;
  ruleCount: number;
  hasAttestation: boolean;
  attestationKeyId: string | null;
  reason: string;
};

export async function verifyReceiptInBrowser(receipt: unknown): Promise<LocalReceiptVerification> {
  if (!isRecord(receipt)) {
    return {
      valid: false,
      hashValid: false,
      computedHash: null,
      claimedHash: null,
      decisionRef: null,
      policyRevision: null,
      mode: null,
      verdict: null,
      evidenceCount: 0,
      ruleCount: 0,
      hasAttestation: false,
      attestationKeyId: null,
      reason: "Input must be a JSON object matching the DecisionReceipt schema.",
    };
  }

  const claimedHash = nonEmptyString(receipt.receiptHash);
  const decisionRecord = isRecord(receipt.decision) ? receipt.decision : null;
  const policyRecord = isRecord(receipt.policy) ? receipt.policy : null;
  const attestationRecord = isRecord(receipt.attestation) ? receipt.attestation : null;

  const decisionRef = nonEmptyString(receipt.decisionRef) ?? nonEmptyString(decisionRecord?.decisionRef);
  const policyRevision = nonEmptyString(policyRecord?.revision) ?? nonEmptyString(decisionRecord?.policyRevision);
  const mode = nonEmptyString(receipt.mode) ?? nonEmptyString(decisionRecord?.mode);
  const verdict = nonEmptyString(decisionRecord?.verdict);

  const ruleResults = Array.isArray(decisionRecord?.ruleResults) ? decisionRecord.ruleResults : [];
  let evidenceCount = 0;
  for (const rule of ruleResults) {
    if (isRecord(rule) && Array.isArray(rule.observations)) {
      evidenceCount += rule.observations.length;
    }
  }

  const hasAttestation = attestationRecord !== null;
  const attestationKeyId = nonEmptyString(attestationRecord?.keyId);

  const invalid = (reason: string): LocalReceiptVerification => ({
    valid: false,
    hashValid: false,
    computedHash: null,
    claimedHash,
    decisionRef,
    policyRevision,
    mode,
    verdict,
    evidenceCount,
    ruleCount: ruleResults.length,
    hasAttestation,
    attestationKeyId,
    reason,
  });

  if (receipt.receiptVersion !== 1) {
    return invalid("Receipt receiptVersion must be 1.");
  }
  if (!nonEmptyString(receipt.issuedAt)) {
    return invalid("Receipt issuedAt is missing.");
  }
  if (!nonEmptyString(receipt.decisionRef)) {
    return invalid("Receipt decisionRef is missing.");
  }
  if (!nonEmptyString(receipt.mode)) {
    return invalid("Receipt mode is missing.");
  }
  if (!claimedHash || !SHA256_HEX_PATTERN.test(claimedHash)) {
    return invalid("Receipt receiptHash must be a 64-character lowercase SHA-256 hex digest.");
  }
  if (!isRecord(receipt.intent)) {
    return invalid("Receipt intent is missing or malformed.");
  }
  if (
    !policyRecord ||
    !nonEmptyString(policyRecord.revision) ||
    !isRecord(policyRecord.scope) ||
    !Array.isArray(policyRecord.rules)
  ) {
    return invalid("Receipt policy is missing or malformed.");
  }
  if (
    !decisionRecord ||
    (verdict !== "allow" && verdict !== "block" && verdict !== "escalate") ||
    !Array.isArray(decisionRecord.ruleResults)
  ) {
    return invalid("Receipt decision is missing or malformed.");
  }

  const payloadWithoutHashAndAttestation: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(receipt)) {
    if (key === "receiptHash" || key === "attestation") continue;
    payloadWithoutHashAndAttestation[key] = value;
  }

  let computedHash: string;
  try {
    const canonical = canonicalizeJson(payloadWithoutHashAndAttestation);
    computedHash = await sha256HexBrowser(canonical);
  } catch {
    return invalid("Receipt payload cannot be serialized to canonical JSON.");
  }

  const hashValid = computedHash === claimedHash;
  return {
    valid: hashValid,
    hashValid,
    computedHash,
    claimedHash,
    decisionRef,
    policyRevision,
    mode,
    verdict,
    evidenceCount,
    ruleCount: ruleResults.length,
    hasAttestation,
    attestationKeyId,
    reason: hashValid
      ? "Local Web Crypto SHA-256 digest matches the claimed receiptHash byte-for-byte."
      : "HASH MISMATCH: The receipt payload was modified after issuance.",
  };
}

/**
 * Produces a tampered copy of a DecisionReceipt JSON string by flipping the
 * verdict field ("block" -> "allow" or "escalate" -> "allow" or "allow" -> "block")
 * without touching receiptHash so local SHA-256 verification fails immediately.
 */
export function tamperReceiptJsonString(rawJson: string): string | null {
  try {
    const parsed = JSON.parse(rawJson) as DecisionReceipt;
    if (!parsed || typeof parsed !== "object" || !parsed.decision) return null;
    const nextVerdict: DecisionReceipt["decision"]["verdict"] =
      parsed.decision.verdict === "allow" ? "block" : "allow";
    const mutated: DecisionReceipt = {
      ...parsed,
      decision: {
        ...parsed.decision,
        verdict: nextVerdict,
      },
    };
    return JSON.stringify(mutated, null, 2);
  } catch {
    return null;
  }
}
