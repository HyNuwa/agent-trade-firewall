import { createHash } from "node:crypto";
import { requireApprovedPolicy, type ApprovedPolicy, type PriceRule } from "./policy.ts";

export type { ApprovedPolicy } from "./policy.ts";

export type TradeIntent = {
  network: "solana";
  walletRef: string;
  inputMint: string;
  amount: { value: string; unit: "atomic" };
  outputAsset: { coinGeckoId: string };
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

type PriceSubject = {
  network: "solana";
  inputMint: string;
  outputMint: string;
  inputAmountAtomic: string;
};

type PriceValue = { provenance: "synthetic" } & (
  | { status: "observed"; value: string; unit: "micro-usd-per-output-token" }
  | { status: "unavailable"; reason: string }
);

type QuoteEvidence = PriceValue & {
  subject: PriceSubject & { candidateRef: string };
  source: { provider: "fixture"; locator: string };
  timestamp: { value: string; meaning: "quote-observed-at" };
};

type ReferencePriceEvidence = PriceValue & {
  subject: PriceSubject & { coinGeckoId: string };
  source: { provider: "CoinGecko"; locator: "/simple/price"; field: string };
  timestamp: { value: string; meaning: "provider-price-updated-at" };
  retrievedAt: string;
};

export type FixtureSnapshot = {
  evaluatedAt: string;
  candidate: CandidateEvidence;
  identity?: IdentityEvidence;
  quote?: QuoteEvidence | null;
  referencePrice?: ReferencePriceEvidence | null;
};

type RuleOutcome =
  | { status: "pass" }
  | { status: "fail"; severity: "hard" }
  | { status: "unknown"; missingEvidence: string };

type IdentityResult = {
  ruleId: "R-IDENTITY";
  explanation: string;
  observations: readonly [CandidateEvidence] | readonly [CandidateEvidence, IdentityEvidence];
} & RuleOutcome;

type PriceResult = {
  ruleId: "R-PRICE";
  explanation: string;
  observations: readonly (QuoteEvidence | ReferencePriceEvidence)[];
} & RuleOutcome;

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" && value === value.trim();
}

function parseTimestamp(value: string): number {
  const millis = Date.parse(value);
  return Number.isFinite(millis) && new Date(millis).toISOString() === value ? millis : NaN;
}

function validateIntent(intent: TradeIntent) {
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

function priceIssue(
  evidence: QuoteEvidence | ReferencePriceEvidence,
  label: string,
  evaluationTime: number,
  maxAgeMs: number,
): string | undefined {
  const ageMs = evaluationTime - parseTimestamp(evidence.timestamp?.value);
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > maxAgeMs) {
    return `The ${label} has an invalid, future, or stale timestamp.`;
  }
  if (evidence.status === "unavailable") {
    return hasText(evidence.reason) ? evidence.reason : `The ${label} is unavailable.`;
  }
  if (evidence.status !== "observed" || evidence.unit !== "micro-usd-per-output-token" ||
    !hasText(evidence.value) || !/^[1-9]\d*$/.test(evidence.value)) {
    return `The ${label} must have a positive integer price in micro-USD per output token; value or unit is unusable.`;
  }
}

function priceResult(snapshot: FixtureSnapshot, intent: TradeIntent, policy: PriceRule): PriceResult {
  const { candidate, quote, referencePrice, evaluatedAt } = snapshot;
  const observations = [quote, referencePrice].filter((evidence) => evidence != null);
  const base = { ruleId: "R-PRICE", observations } as const;
  const unknown = (reason: string): PriceResult => ({
    ...base,
    status: "unknown",
    explanation: `Cannot compare the swap quote with the CoinGecko reference: ${reason}`,
    missingEvidence: reason,
  });

  if (!quote) return unknown("The synthetic swap quote is missing.");
  if (!referencePrice) return unknown("The synthetic CoinGecko reference price is missing.");
  const matchesTrade = (subject: PriceSubject) =>
    subject?.network === intent.network &&
    subject.inputMint === intent.inputMint &&
    subject.outputMint === candidate.value &&
    subject.inputAmountAtomic === intent.amount.value;
  if (!matchesTrade(quote.subject) || quote.subject.candidateRef !== candidate.subject.candidateRef) {
    return unknown("The quote does not match the candidate and intended mints, direction, and input amount.");
  }
  const coinGeckoId = intent.outputAsset.coinGeckoId;
  if (!matchesTrade(referencePrice.subject) || referencePrice.subject.coinGeckoId !== coinGeckoId ||
    referencePrice.source?.provider !== "CoinGecko" || referencePrice.source.locator !== "/simple/price" ||
    referencePrice.source.field !== `${coinGeckoId}.usd`) {
    return unknown("The CoinGecko reference does not match the intended asset, mints, direction, amount, or currency.");
  }
  if (quote.provenance !== "synthetic" || quote.source?.provider !== "fixture" ||
    !hasText(quote.source.locator) || quote.timestamp?.meaning !== "quote-observed-at") {
    return unknown("The quote lacks synthetic source or observation time metadata.");
  }
  if (referencePrice.provenance !== "synthetic" || referencePrice.timestamp?.meaning !== "provider-price-updated-at") {
    return unknown("The CoinGecko reference lacks synthetic provenance or provider update time metadata.");
  }

  const evaluationTime = parseTimestamp(evaluatedAt);
  const issue = priceIssue(quote, "quote", evaluationTime, policy.maxEvidenceAgeMs)
    ?? priceIssue(referencePrice, "CoinGecko reference price", evaluationTime, policy.maxEvidenceAgeMs);
  if (issue) return unknown(issue);
  const retrievalTime = parseTimestamp(referencePrice.retrievedAt);
  if (!Number.isFinite(retrievalTime) || retrievalTime > evaluationTime ||
    retrievalTime < parseTimestamp(referencePrice.timestamp.value)) {
    return unknown("The CoinGecko reference has an invalid fixture retrieval time.");
  }
  if (quote.status !== "observed" || referencePrice.status !== "observed") {
    return unknown("Both a quote and a reference price must be observed.");
  }

  // O-02 test-only: absolute gap over the reference, with no fee adjustment.
  const reference = BigInt(referencePrice.value);
  const difference = BigInt(quote.value) - reference;
  const gap = difference < 0n ? -difference : difference;
  const exceedsMaximum = gap * 10_000n > reference * BigInt(policy.maxDeviationBps);
  const explanation = `The absolute deviation between quote ${quote.value} and CoinGecko reference ${referencePrice.value} (micro-USD per output token) ${exceedsMaximum ? "exceeds" : "is within"} the approved maximum of ${policy.maxDeviationBps} bps.`;
  return exceedsMaximum
    ? { ...base, status: "fail", severity: "hard", explanation }
    : { ...base, status: "pass", explanation };
}

export function createOfflineEvaluator(snapshot: FixtureSnapshot) {
  return function evaluate(tradeIntent: TradeIntent, policy: ApprovedPolicy | undefined) {
    validateIntent(tradeIntent);
    const approvedPolicy = requireApprovedPolicy(policy);
    if (
      approvedPolicy.scope.network !== tradeIntent.network ||
      approvedPolicy.scope.walletRef !== tradeIntent.walletRef
    ) {
      throw new TypeError("The Approved Policy scope must match the Trade Intent network and wallet.");
    }
    const [identityRule, priceRule] = approvedPolicy.rules;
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

    const identity = identityResult(snapshot, tradeIntent.outputAsset.coinGeckoId, identityRule.maxEvidenceAgeMs);
    const ruleResults = priceRule ? [identity, priceResult(snapshot, tradeIntent, priceRule)] as const : [identity] as const;
    const verdict = ruleResults.some((rule) => rule.status === "fail") ? "block"
      : ruleResults.some((rule) => rule.status === "unknown") ? "escalate" : "allow";
    const decision = {
      mode: "offline-synthetic",
      policyRevision: approvedPolicy.revision,
      candidateRef: candidate.subject.candidateRef,
      evaluatedAt,
      verdict,
      ruleResults,
    } as const;
    const decisionRef = createHash("sha256").update(JSON.stringify([tradeIntent, decision])).digest("hex");
    return { decisionRef, ...decision };
  };
}

export function createOfflineActiveEvaluator(
  snapshot: FixtureSnapshot,
  getActivePolicy: () => ApprovedPolicy | undefined,
) {
  const evaluate = createOfflineEvaluator(snapshot);
  return (tradeIntent: TradeIntent) => evaluate(tradeIntent, getActivePolicy());
}
