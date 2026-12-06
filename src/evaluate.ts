import { createHash } from "node:crypto";

export type TradeIntent = {
  network: "solana";
  walletRef: string;
  inputMint: string;
  amount: { value: string; unit: "atomic" };
  outputAsset: { coinGeckoId: string };
};

export type ApprovedPolicy = {
  schemaVersion: 1;
  revision: string;
  scope: { mode: "synthetic"; network: "solana"; walletRef: string };
  rules: readonly [{
    id: "R-IDENTITY";
    required: true;
    onFailure: "block";
    maxEvidenceAgeMs: number;
  }];
};

type CandidateEvidence = {
  subject: { network: "solana"; candidateRef: string };
  source: { provider: "fixture"; locator: string };
  timestamp: { value: string; meaning: "candidate-observed-at" };
  provenance: "synthetic";
  value: string;
  unit: "solana-mint";
};

type IdentityEvidence = {
  subject: { network: "solana"; coinGeckoId: string };
  source: { provider: "CoinGecko"; locator: string; field: "platforms.solana" };
  timestamp: { value: string; meaning: "fixture-retrieved-at" };
  provenance: "synthetic";
} & (
  | { status: "observed"; value: string; unit: "solana-mint" }
  | { status: "unavailable"; reason: string }
);

export type FixtureSnapshot = {
  evaluatedAt: string;
  candidate: CandidateEvidence;
  identity?: IdentityEvidence;
};

type IdentityResult = {
  ruleId: "R-IDENTITY";
  explanation: string;
  observations: readonly [CandidateEvidence] | readonly [CandidateEvidence, IdentityEvidence];
} & (
  | { status: "pass" }
  | { status: "fail"; severity: "hard" }
  | { status: "unknown"; missingEvidence: string }
);

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" && value === value.trim();
}

function parseTimestamp(value: string): number {
  const millis = Date.parse(value);
  return Number.isFinite(millis) && new Date(millis).toISOString() === value ? millis : NaN;
}

function validate(intent: TradeIntent, policy: ApprovedPolicy) {
  if (
    intent?.network !== "solana" ||
    !hasText(intent.walletRef) ||
    !hasText(intent.inputMint) ||
    !hasText(intent.outputAsset?.coinGeckoId) ||
    intent.amount?.unit !== "atomic" ||
    !hasText(intent.amount.value) ||
    !/^[1-9]\d*$/.test(intent.amount.value)
  ) {
    throw new TypeError("Expected a Solana Trade Intent with a listed output asset, wallet, input mint, and positive atomic amount.");
  }

  const rule = policy?.rules?.[0];
  if (
    policy?.schemaVersion !== 1 ||
    !hasText(policy.revision) ||
    policy.scope?.mode !== "synthetic" ||
    policy.scope.network !== intent.network ||
    policy.scope.walletRef !== intent.walletRef ||
    policy.rules?.length !== 1 ||
    rule?.id !== "R-IDENTITY" ||
    rule.required !== true ||
    rule.onFailure !== "block" ||
    !Number.isSafeInteger(rule.maxEvidenceAgeMs) ||
    rule.maxEvidenceAgeMs < 0
  ) {
    throw new TypeError("Expected a scoped synthetic Approved Policy with one required, hard-blocking R-IDENTITY rule and an explicit evidence age limit.");
  }
  return rule;
}

function identityResult(
  snapshot: FixtureSnapshot,
  expectedId: string,
  maxEvidenceAgeMs: number,
): IdentityResult {
  const { candidate, identity, evaluatedAt } = snapshot;
  const observations = identity ? [candidate, identity] as const : [candidate] as const;
  const base = { ruleId: "R-IDENTITY", observations } as const;
  const unknown = (reason: string): IdentityResult => ({
    ...base,
    status: "unknown",
    explanation: `Cannot verify the Canonical Mint for ${expectedId}: ${reason}`,
    missingEvidence: reason,
  });

  if (!identity) return unknown("No synthetic identity observation was supplied.");
  if (
    identity.subject.network !== candidate.subject.network ||
    identity.subject.coinGeckoId !== expectedId ||
    identity.source.locator !== `/coins/${encodeURIComponent(expectedId)}`
  ) {
    return unknown("The identity observation does not belong to the intended listed asset.");
  }
  const ageMs = parseTimestamp(evaluatedAt) - parseTimestamp(identity.timestamp.value);
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > maxEvidenceAgeMs) {
    return unknown("The identity observation has a missing, invalid, future, or stale timestamp.");
  }
  if (identity.status === "unavailable") {
    return unknown(hasText(identity.reason) ? identity.reason : "The Canonical Mint is unavailable.");
  }
  if (identity.status !== "observed" || identity.unit !== "solana-mint" || !hasText(identity.value)) {
    return unknown("The Canonical Mint observation is empty or malformed.");
  }

  if (candidate.value !== identity.value) {
    return {
      ...base,
      status: "fail",
      severity: "hard",
      explanation: `Candidate Mint ${candidate.value} does not match Canonical Mint ${identity.value} for ${expectedId}.`,
    };
  }
  return {
    ...base,
    status: "pass",
    explanation: `Candidate Mint ${candidate.value} matches the Canonical Mint for ${expectedId}.`,
  };
}

export function createOfflineEvaluator(snapshot: FixtureSnapshot) {
  return function evaluate(tradeIntent: TradeIntent, approvedPolicy: ApprovedPolicy) {
    const rule = validate(tradeIntent, approvedPolicy);
    const { candidate, evaluatedAt } = snapshot;
    const candidateTime = parseTimestamp(candidate.timestamp.value);
    const evaluationTime = parseTimestamp(evaluatedAt);
    if (
      candidate.subject.network !== tradeIntent.network ||
      !hasText(candidate.subject.candidateRef) ||
      !hasText(candidate.value) ||
      !Number.isFinite(candidateTime) ||
      !Number.isFinite(evaluationTime) ||
      candidateTime > evaluationTime
    ) {
      throw new TypeError("Expected a synthetic Solana candidate mint observation and valid evaluation time.");
    }

    const result = identityResult(snapshot, tradeIntent.outputAsset.coinGeckoId, rule.maxEvidenceAgeMs);
    const verdict = { pass: "allow", fail: "block", unknown: "escalate" } as const;
    const decision = {
      mode: "offline-synthetic",
      policyRevision: approvedPolicy.revision,
      candidateRef: candidate.subject.candidateRef,
      evaluatedAt,
      verdict: verdict[result.status],
      ruleResults: [result],
    } as const;
    const decisionRef = createHash("sha256").update(JSON.stringify([tradeIntent, decision])).digest("hex");
    return { decisionRef, ...decision };
  };
}
