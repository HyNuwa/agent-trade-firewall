type RequiredRule = Readonly<{ required: true; onFailure: "block"; maxEvidenceAgeMs: number }>;
type IdentityRule = RequiredRule & Readonly<{ id: "R-IDENTITY" }>;
export type PriceRule = RequiredRule & Readonly<{ id: "R-PRICE"; maxDeviationBps: number }>;
export type LiquidityRule = RequiredRule & Readonly<{ id: "R-LIQUIDITY"; minReserveMicroUsd: number }>;
export type SizeRule = RequiredRule & Readonly<{ id: "R-SIZE"; maxOrderBpsOfReserve: number }>;
export type TradeCapRule = RequiredRule & Readonly<{ id: "R-TRADE-CAP"; maxSpendMicroUsd: number }>;
export type ProgramsRule = RequiredRule & Readonly<{
  id: "R-PROGRAMS"; allowedProgramIds: readonly string[]; allowedVenues?: readonly string[];
}>;
export type SimulationRule = RequiredRule & Readonly<{ id: "R-SIMULATION" }>;
export type MarketRule = PriceRule | LiquidityRule | SizeRule;
export type AgeRule = RequiredRule & Readonly<{ id: "R-AGE"; subject: "token" | "pool"; minAgeMs: number }>;
export type SecurityRule = RequiredRule & Readonly<{
  id: "R-MINT-AUTHORITY" | "R-FREEZE-AUTHORITY" | "R-HONEYPOT";
}>;
export type TokenMetricRule = RequiredRule & (
  | Readonly<{ id: "R-TRUST"; minTrustScore: number }>
  | Readonly<{ id: "R-HOLDERS"; maxTop10HolderPercentage: number }>
  | Readonly<{ id: "R-DEVELOPER"; maxDeveloperHoldingPercentage: number }>
);
export type AdditionalRule = MarketRule | AgeRule | SecurityRule | TokenMetricRule | TradeCapRule | ProgramsRule | SimulationRule;

export type DraftPolicy = Readonly<{
  schemaVersion: 1;
  revision: string;
  scope: Readonly<{ mode: "synthetic"; network: "solana"; walletRef: string }>;
  rules: readonly [IdentityRule, ...AdditionalRule[]];
}>;

declare const approval: unique symbol;
export type ApprovedPolicy = DraftPolicy & { readonly [approval]: true };

const approvedPolicies = new WeakSet<object>();

function invalid(path: string, message: string): never {
  throw new TypeError(`Draft Policy ${path}: ${message}.`);
}

function fields<K extends string>(value: unknown, path: string, keys: readonly K[], optional: readonly K[] = []): Record<K, unknown> {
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
  return Object.fromEntries(keys.filter((key) => !optional.includes(key) || Object.hasOwn(value, key)).map((key) => {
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

const integerThresholds = {
  "R-PRICE": { field: "maxDeviationBps", unit: "basis points" },
  "R-LIQUIDITY": { field: "minReserveMicroUsd", unit: "micro-USD" },
  "R-SIZE": { field: "maxOrderBpsOfReserve", unit: "basis points" },
  "R-TRADE-CAP": { field: "maxSpendMicroUsd", unit: "micro-USD" },
} as const;
const tokenMetricThresholds = {
  "R-TRUST": "minTrustScore",
  "R-HOLDERS": "maxTop10HolderPercentage",
  "R-DEVELOPER": "maxDeveloperHoldingPercentage",
} as const;
const optionalRuleIds = [
  ...Object.keys(integerThresholds), "R-AGE", "R-MINT-AUTHORITY", "R-FREEZE-AUTHORITY", "R-HONEYPOT",
  ...Object.keys(tokenMetricThresholds), "R-PROGRAMS", "R-SIMULATION",
];

const base58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function isSolanaProgramId(value: unknown): value is string {
  if (typeof value !== "string" || value.length < 32 || value.length > 44 || /[^1-9A-HJ-NP-Za-km-z]/.test(value)) return false;
  let decoded = 0n;
  for (const digit of value) decoded = decoded * 58n + BigInt(base58.indexOf(digit));
  const leadingZeros = value.match(/^1*/)?.[0].length ?? 0;
  const bytes = decoded === 0n ? 0 : Math.ceil(decoded.toString(16).length / 2);
  return leadingZeros + bytes === 32;
}

function requireProgramIds(value: unknown, path: string): readonly string[] {
  if (!Array.isArray(value) || Reflect.ownKeys(value).length !== value.length + 1) {
    return invalid(path, "expected an explicit list of Solana program IDs");
  }
  return Object.freeze(Array.from({ length: value.length }, (_, index) => {
    const entry = Object.getOwnPropertyDescriptor(value, String(index));
    if (!entry?.enumerable || !("value" in entry) || !isSolanaProgramId(entry.value)) {
      return invalid(`${path}[${index}]`, "expected a base58-encoded 32-byte Solana program ID");
    }
    return entry.value;
  }));
}

export function isTokenMetricValue(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
}

export function isVenueLabel(value: unknown): value is string {
  return typeof value === "string" && value.length <= 80 && value === value.trim() &&
    /^[a-z\d][a-z\d ._+()/-]*$/i.test(value) && !/^(unknown|null)$/i.test(value);
}

function requireVenues(value: unknown, path: string): readonly string[] {
  if (!Array.isArray(value) || value.length === 0 || Reflect.ownKeys(value).length !== value.length + 1) {
    return invalid(path, "expected a non-empty list of Jupiter venue labels");
  }
  const labels = Array.from({ length: value.length }, (_, index) => {
    const entry = Object.getOwnPropertyDescriptor(value, String(index));
    if (!entry?.enumerable || !("value" in entry) || !isVenueLabel(entry.value)) {
      return invalid(`${path}[${index}]`, "expected a Jupiter venue label");
    }
    return entry.value;
  });
  if (new Set(labels).size !== labels.length) return invalid(path, "duplicate venue labels");
  return Object.freeze(labels);
}

function isAdditionalRuleId(id: unknown): id is AdditionalRule["id"] {
  return typeof id === "string" && optionalRuleIds.includes(id);
}

function ruleEntry(rules: unknown[], index: number) {
  const path = `$.rules[${index}]`;
  const entry = Object.getOwnPropertyDescriptor(rules, String(index));
  if (!entry?.enumerable || !("value" in entry)) return invalid(path, "expected an explicit rule");
  const value: unknown = entry.value;
  const id: unknown = typeof value === "object" && value !== null
    ? Object.getOwnPropertyDescriptor(value, "id")?.value
    : undefined;
  return { path, value, id };
}

function validateRule(value: unknown, path: string, id: "R-IDENTITY"): IdentityRule;
function validateRule(value: unknown, path: string, id: AdditionalRule["id"]): AdditionalRule;
function validateRule(value: unknown, path: string, id: "R-IDENTITY" | AdditionalRule["id"]) {
  const common = ["id", "required", "onFailure", "maxEvidenceAgeMs"] as const;
  const threshold = id === "R-PRICE" || id === "R-LIQUIDITY" || id === "R-SIZE" || id === "R-TRADE-CAP"
    ? integerThresholds[id] : undefined;
  const metricField = id === "R-TRUST" || id === "R-HOLDERS" || id === "R-DEVELOPER" ? tokenMetricThresholds[id] : undefined;
  const rule = fields(value, path, id === "R-AGE" ? [...common, "subject", "minAgeMs"]
    : id === "R-PROGRAMS" ? [...common, "allowedProgramIds", "allowedVenues"]
    : threshold ? [...common, threshold.field] : metricField ? [...common, metricField] : common, ["allowedVenues"]);
  if (rule.required !== true) invalid(`${path}.required`, "expected true");
  if (rule.onFailure !== "block") invalid(`${path}.onFailure`, 'expected "block"');
  const maxEvidenceAgeMs = requireNonNegativeInteger(rule.maxEvidenceAgeMs, `${path}.maxEvidenceAgeMs`, "milliseconds");
  const base = { id, required: true, onFailure: "block", maxEvidenceAgeMs } as const;
  if (id === "R-PROGRAMS") {
    const allowedProgramIds = requireProgramIds(rule.allowedProgramIds, `${path}.allowedProgramIds`);
    const allowedVenues = Object.hasOwn(rule, "allowedVenues") ? requireVenues(rule.allowedVenues, `${path}.allowedVenues`) : undefined;
    return Object.freeze({ ...base, allowedProgramIds, ...(allowedVenues ? { allowedVenues } : {}) });
  }
  if (id === "R-AGE") {
    const { subject, minAgeMs } = rule;
    if (subject !== "token" && subject !== "pool") invalid(`${path}.subject`, 'expected "token" or "pool"');
    return Object.freeze({ ...base, subject, minAgeMs: requireNonNegativeInteger(minAgeMs, `${path}.minAgeMs`, "milliseconds") });
  }
  if (threshold) {
    const limit = requireNonNegativeInteger(rule[threshold.field], `${path}.${threshold.field}`, threshold.unit);
    return Object.freeze({ ...base, [threshold.field]: limit });
  }
  if (metricField) {
    const limit = rule[metricField];
    if (!isTokenMetricValue(limit)) invalid(`${path}.${metricField}`, "expected a finite number from 0 to 100");
    return Object.freeze({ ...base, [metricField]: limit });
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

  if (!Array.isArray(rules) || rules.length === 0 || Reflect.ownKeys(rules).length !== rules.length + 1) {
    return invalid("$.rules", "expected exactly one R-IDENTITY rule first, followed by optional rules at most once each");
  }
  const first = ruleEntry(rules, 0);
  if (first.id !== "R-IDENTITY") invalid(`${first.path}.id`, 'expected "R-IDENTITY"');
  const identity = validateRule(first.value, first.path, "R-IDENTITY");
  const configured = new Set<string>();
  const additionalRules = Array.from({ length: rules.length - 1 }, (_, offset) => {
    const { path, value, id } = ruleEntry(rules, offset + 1);
    if (!isAdditionalRuleId(id)) {
      return invalid(`${path}.id`, `expected a supported optional rule: ${optionalRuleIds.join(", ")}`);
    }
    if (configured.has(id)) invalid(`${path}.id`, `"${id}" is already configured; use one rule per ID`);
    configured.add(id);
    return validateRule(value, path, id);
  });

  return Object.freeze({
    schemaVersion: 1,
    revision: policyRevision,
    scope: Object.freeze({ mode: "synthetic", network: "solana", walletRef: wallet }),
    rules: Object.freeze([identity, ...additionalRules] as const),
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
