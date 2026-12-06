export type DraftPolicy = Readonly<{
  schemaVersion: 1;
  revision: string;
  scope: Readonly<{ mode: "synthetic"; network: "solana"; walletRef: string }>;
  rules: readonly [Readonly<{
    id: "R-IDENTITY";
    required: true;
    onFailure: "block";
    maxEvidenceAgeMs: number;
  }>];
}>;

declare const approval: unique symbol;
export type ApprovedPolicy = DraftPolicy & { readonly [approval]: true };

const approvedPolicies = new WeakSet<object>();

function invalid(path: string, message: string): never {
  throw new TypeError(`Draft Policy ${path}: ${message}.`);
}

function fields<K extends string>(value: unknown, path: string, keys: readonly K[]): Record<K, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return invalid(path, "expected a structured object");
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    return invalid(path, "expected a plain object");
  }
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string" || !(keys as readonly string[]).includes(key)) {
      invalid(`${path}.${String(key)}`, "unsupported field; remove it or use a supported constraint");
    }
  }
  return Object.fromEntries(keys.map((key) => {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor) return invalid(`${path}.${key}`, "required field is missing");
    if (!descriptor.enumerable || !("value" in descriptor)) {
      return invalid(`${path}.${key}`, "expected an explicit data field");
    }
    return [key, descriptor.value];
  })) as Record<K, unknown>;
}

function requireText(value: unknown, path: string): string {
  if (typeof value !== "string" || !value || value !== value.trim()) {
    return invalid(path, "expected a non-empty string without surrounding whitespace");
  }
  return value;
}

export function validateDraftPolicy(input: unknown): DraftPolicy {
  const { schemaVersion, revision, scope, rules } = fields(
    input, "$", ["schemaVersion", "revision", "scope", "rules"],
  );
  if (schemaVersion !== 1) invalid("$.schemaVersion", "expected version 1");
  const policyRevision = requireText(revision, "$.revision");

  const { mode, network, walletRef } = fields(scope, "$.scope", ["mode", "network", "walletRef"]);
  if (mode !== "synthetic") invalid("$.scope.mode", 'expected "synthetic"');
  if (network !== "solana") invalid("$.scope.network", 'expected "solana"');
  const wallet = requireText(walletRef, "$.scope.walletRef");

  if (!Array.isArray(rules) || rules.length !== 1 || Reflect.ownKeys(rules).length !== 2) {
    return invalid("$.rules", "expected exactly one R-IDENTITY rule and no other entries");
  }
  const entry = Object.getOwnPropertyDescriptor(rules, "0");
  if (!entry?.enumerable || !("value" in entry)) {
    return invalid("$.rules[0]", "expected an explicit R-IDENTITY rule");
  }
  const { id, required, onFailure, maxEvidenceAgeMs } = fields(
    entry.value, "$.rules[0]", ["id", "required", "onFailure", "maxEvidenceAgeMs"],
  );
  if (id !== "R-IDENTITY") invalid("$.rules[0].id", 'only "R-IDENTITY" is supported in the offline slice');
  if (required !== true) invalid("$.rules[0].required", "expected true");
  if (onFailure !== "block") invalid("$.rules[0].onFailure", 'expected "block"');
  if (typeof maxEvidenceAgeMs !== "number" || !Number.isSafeInteger(maxEvidenceAgeMs) || maxEvidenceAgeMs < 0) {
    return invalid("$.rules[0].maxEvidenceAgeMs", "expected a non-negative safe integer in milliseconds");
  }

  return Object.freeze({
    schemaVersion: 1,
    revision: policyRevision,
    scope: Object.freeze({ mode: "synthetic", network: "solana", walletRef: wallet }),
    rules: Object.freeze([Object.freeze({
      id: "R-IDENTITY", required: true, onFailure: "block", maxEvidenceAgeMs,
    })] as const),
  });
}

export function requireApprovedPolicy(policy: unknown): ApprovedPolicy {
  if (typeof policy !== "object" || policy === null || !approvedPolicies.has(policy)) {
    throw new TypeError("Expected an Approved Policy from an explicit offline policy approval.");
  }
  return policy as ApprovedPolicy;
}

export function createOfflinePolicyLifecycle() {
  let pending: DraftPolicy | undefined;
  let active: ApprovedPolicy | undefined;
  const approvedRevisions = new Map<string, string>();

  return {
    review(input: unknown): DraftPolicy {
      pending = undefined;
      const draft = validateDraftPolicy(input);
      const previous = approvedRevisions.get(draft.revision);
      if (previous !== undefined && previous !== JSON.stringify(draft)) {
        return invalid("$.revision", "use a new revision for changes to an approved policy");
      }
      pending = draft;
      return draft;
    },
    approve(draft: DraftPolicy): ApprovedPolicy {
      if (!pending || draft !== pending) throw new TypeError("Approve the exact pending Draft Policy after review.");
      const approved = Object.freeze({ ...pending }) as ApprovedPolicy;
      approvedPolicies.add(approved);
      approvedRevisions.set(approved.revision, JSON.stringify(approved));
      pending = undefined;
      active = approved;
      return approved;
    },
    reject(draft: DraftPolicy): void {
      if (!pending || draft !== pending) throw new TypeError("Reject the exact pending Draft Policy after review.");
      pending = undefined;
    },
    getActivePolicy(): ApprovedPolicy | undefined {
      return active;
    },
  };
}
