type RequiredRule = Readonly<{ required: true; onFailure: "block"; maxEvidenceAgeMs: number }>;
type IdentityRule = RequiredRule & Readonly<{ id: "R-IDENTITY" }>;
export type PriceRule = RequiredRule & Readonly<{ id: "R-PRICE"; maxDeviationBps: number }>;

export type DraftPolicy = Readonly<{
  schemaVersion: 1;
  revision: string;
  scope: Readonly<{ mode: "synthetic"; network: "solana"; walletRef: string }>;
  rules: readonly [IdentityRule, PriceRule?];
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

function requireNonNegativeInteger(value: unknown, path: string, unit: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    return invalid(path, `expected a non-negative safe integer in ${unit}`);
  }
  return value;
}

function validateRule(rules: unknown[], index: 0, expectedId: "R-IDENTITY"): IdentityRule;
function validateRule(rules: unknown[], index: 1, expectedId: "R-PRICE"): PriceRule;
function validateRule(rules: unknown[], index: number, expectedId: "R-IDENTITY" | "R-PRICE") {
  const path = `$.rules[${index}]`;
  const entry = Object.getOwnPropertyDescriptor(rules, String(index));
  if (!entry?.enumerable || !("value" in entry)) invalid(path, `expected an explicit ${expectedId} rule`);
  const common = ["id", "required", "onFailure", "maxEvidenceAgeMs"] as const;
  const rule = expectedId === "R-PRICE"
    ? fields(entry.value, path, [...common, "maxDeviationBps"])
    : fields(entry.value, path, common);
  if (rule.id !== expectedId) invalid(`${path}.id`, `expected "${expectedId}"`);
  if (rule.required !== true) invalid(`${path}.required`, "expected true");
  if (rule.onFailure !== "block") invalid(`${path}.onFailure`, 'expected "block"');
  const maxEvidenceAgeMs = requireNonNegativeInteger(rule.maxEvidenceAgeMs, `${path}.maxEvidenceAgeMs`, "milliseconds");
  const base = { id: expectedId, required: true, onFailure: "block", maxEvidenceAgeMs } as const;
  if ("maxDeviationBps" in rule) {
    const maxDeviationBps = requireNonNegativeInteger(rule.maxDeviationBps, `${path}.maxDeviationBps`, "basis points");
    return Object.freeze({ ...base, maxDeviationBps });
  }
  return Object.freeze(base);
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

  if (!Array.isArray(rules) || (rules.length !== 1 && rules.length !== 2) ||
    Reflect.ownKeys(rules).length !== rules.length + 1) {
    return invalid("$.rules", "expected exactly one R-IDENTITY rule, optionally followed by one R-PRICE rule");
  }
  const identity = validateRule(rules, 0, "R-IDENTITY");
  const price = rules.length === 2 ? validateRule(rules, 1, "R-PRICE") : undefined;

  return Object.freeze({
    schemaVersion: 1,
    revision: policyRevision,
    scope: Object.freeze({ mode: "synthetic", network: "solana", walletRef: wallet }),
    rules: price ? Object.freeze([identity, price] as const) : Object.freeze([identity] as const),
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
