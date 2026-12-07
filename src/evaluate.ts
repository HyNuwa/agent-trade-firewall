import { createHash } from "node:crypto";
import {
  isSolanaProgramId,
  isTokenMetricValue,
  isVenueLabel,
  requireApprovedPolicy,
  type AdditionalRule,
  type AgeRule,
  type ApprovedPolicy,
  type LiquidityRule,
  type PriceRule,
  type ProgramsRule,
  type SecurityRule,
  type SimulationRule,
  type SizeRule,
  type TokenMetricRule,
  type TradeCapRule,
} from "./policy.ts";

export type { ApprovedPolicy } from "./policy.ts";

export type TradeIntent = {
  network: "solana";
  walletRef: string;
  inputMint: string;
  outputMint: string;
  amount: { value: string; unit: "atomic" };
  outputAsset: { coinGeckoId?: string };
};

type EvidenceProvenance = "live" | "recorded" | "synthetic";
type EvidenceTimestamp<Meaning extends string> = { value: string; meaning: Meaning | "retrieved-at" };
type JupiterSource = { provider: "Jupiter"; locator: string; field?: string };

type CandidateEvidence = {
  subject: { network: "solana"; candidateRef: string };
  source: { provider: "fixture"; locator: string } | { provider: "Trade Intent"; locator: "outputMint" } | JupiterSource;
  timestamp: EvidenceTimestamp<"candidate-observed-at">;
  provenance: EvidenceProvenance;
  value: string;
  unit: "solana-mint";
};

type IdentityEvidence = {
  subject: { network: "solana"; coinGeckoId?: string };
  source: { provider: "CoinGecko"; locator: string; field: "platforms.solana" };
  timestamp: EvidenceTimestamp<"fixture-retrieved-at" | "not-requested-at">;
  provenance: EvidenceProvenance;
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

type PriceValue = { provenance: EvidenceProvenance } & (
  | {
    status: "observed";
    value: string;
    unit: "micro-usd-per-output-token";
    exactValue?: { numerator: string; denominator: string };
  }
  | { status: "unavailable"; reason: string }
);

type QuoteEvidence = PriceValue & {
  subject: PriceSubject & { candidateRef: string };
  source: { provider: "fixture"; locator: string } | JupiterSource;
  timestamp: EvidenceTimestamp<"quote-observed-at">;
};

type ReferencePriceEvidence = PriceValue & {
  subject: PriceSubject & { coinGeckoId?: string };
  source: { provider: "CoinGecko"; locator: string; field: string };
  timestamp: EvidenceTimestamp<"provider-price-updated-at">;
  retrievedAt: string;
};

type UsdValue = { status: "observed"; value: string; unit: "micro-usd" } | { status: "unavailable"; reason: string };

type RouteEvidence = {
  subject: PriceSubject & { candidateRef: string };
  source: { provider: "fixture"; locator: string } | JupiterSource;
  timestamp: EvidenceTimestamp<"route-observed-at">;
  provenance: EvidenceProvenance;
} & (
  | { status: "observed"; value: readonly string[]; unit: "solana-pool-addresses" }
  | { status: "unavailable"; reason: string }
);

type PoolReserveEvidence = {
  subject: { network: "solana"; tokenAddress: string; poolAddress: string };
  source: { provider: "CoinGecko"; locator: string; field: "reserve_in_usd" };
  timestamp: EvidenceTimestamp<"fixture-retrieved-at">;
  provenance: EvidenceProvenance;
} & UsdValue;

type OrderValueEvidence = {
  subject: { network: "solana"; candidateRef: string; inputMint: string; inputAmountAtomic: string };
  source: { provider: "fixture"; locator: string } | { provider: "CoinGecko"; locator: string; field: string };
  timestamp: EvidenceTimestamp<"order-valued-at">;
  provenance: EvidenceProvenance;
} & UsdValue;

type ProgramEvidence = {
  subject: CandidateEvidence["subject"];
  source: { provider: "fixture"; locator: string } | JupiterSource;
  timestamp: EvidenceTimestamp<"programs-observed-at">;
  provenance: EvidenceProvenance;
  requestedVenues?: readonly string[];
  routedVenues?: readonly (string | null)[];
} & (
  | { status: "observed"; value: readonly string[]; unit: "solana-program-ids"; coverage: "complete" | "partial" }
  | { status: "unavailable"; reason: string }
);

export type SimulationResult = { slot: number; taker: string } & (
  | { outcome: "failed" }
  | {
    outcome: "succeeded";
    minOutputAtomic: string;
    feeLamports: string;
    nativeDeltaLamports: string;
    tokenDeltas: readonly { mint: string; deltaAtomic: string }[];
  }
);

type SimulationEvidence = {
  subject: PriceSubject & { candidateRef: string };
  source: { provider: "Solana RPC"; locator: "simulateTransaction"; field: string };
  timestamp: EvidenceTimestamp<never>;
  provenance: EvidenceProvenance;
} & (
  | { status: "observed"; value: SimulationResult }
  | { status: "unavailable"; reason: string }
);

type TokenSubject = { network: "solana"; tokenAddress: string };
type Observation<Value, Details = unknown> = {
  provenance: EvidenceProvenance;
  timestamp: EvidenceTimestamp<"fixture-retrieved-at">;
} & (({ status: "observed"; value: Value } & Details) | { status: "unavailable"; reason: string });

type TopTrader = {
  wallet: string;
  realizedPnlUsd: string;
  buyCount: number;
  sellCount: number;
  averageBuyPriceUsd: string;
  averageSellPriceUsd: string;
};

type TraderEvidence = Observation<readonly TopTrader[]> & {
  subject: TokenSubject;
  source: { provider: "CoinGecko"; locator: string; field: "data.attributes.traders" };
};

type TokenCreationEvidence = Observation<string> & {
  subject: TokenSubject;
  source: { provider: "fixture"; locator: string; field: "token_created_at" };
};

type PoolCreationEvidence = Observation<string> & {
  subject: TokenSubject & { poolAddress: string };
  source: { provider: "CoinGecko"; locator: string; field: "pool_created_at" };
};

const securityFields = {
  "R-MINT-AUTHORITY": "mint_authority",
  "R-FREEZE-AUTHORITY": "freeze_authority",
  "R-HONEYPOT": "is_honeypot",
} as const satisfies Record<SecurityRule["id"], string>;
type SecurityField = typeof securityFields[SecurityRule["id"]];
type CoinGeckoTokenInfo<Field extends string> = {
  subject: TokenSubject;
  source: { provider: "CoinGecko"; locator: string; field: Field };
};
type TokenSecurityEvidence<Field extends SecurityField = SecurityField> =
  Observation<boolean> & CoinGeckoTokenInfo<Field>;

const tokenMetricFields = {
  "R-TRUST": "gt_score",
  "R-HOLDERS": "holders.distribution_percentage.top_10",
  "R-DEVELOPER": "developer_holding_percentage",
} as const satisfies Record<TokenMetricRule["id"], string>;
type TokenMetricField = typeof tokenMetricFields[TokenMetricRule["id"]];
type TokenMetricEvidence<Field extends TokenMetricField = TokenMetricField> = Field extends TokenMetricField
  ? CoinGeckoTokenInfo<Field> & Observation<number,
    Field extends "gt_score" ? { unit: "gt-score-points" }
      : { unit: "percent" } & (Field extends "holders.distribution_percentage.top_10"
        ? { providerUpdatedAt?: { value: string; meaning: "provider-holders-updated-at" } }
        : {})
  >
  : never;

export type EvidenceSnapshot = {
  evaluatedAt: string;
  candidate: CandidateEvidence;
  identity?: IdentityEvidence;
  unavailableRuleEvidence?: Readonly<Partial<Record<AdditionalRule["id"], string>>>;
  quote?: QuoteEvidence | null;
  referencePrice?: ReferencePriceEvidence | null;
  route?: RouteEvidence | null;
  poolReserves?: readonly PoolReserveEvidence[];
  orderValue?: OrderValueEvidence | null;
  programs?: ProgramEvidence | null;
  simulation?: SimulationEvidence | null;
  tokenCreation?: TokenCreationEvidence | null;
  poolCreations?: readonly PoolCreationEvidence[] | null;
  tokenSecurity?: { readonly [Field in SecurityField]?: TokenSecurityEvidence<Field> | null };
  tokenMetrics?: { readonly [Field in TokenMetricField]?: TokenMetricEvidence<Field> | null };
  traderObservations?: TraderEvidence;
};

export type FixtureSnapshot = EvidenceSnapshot;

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

type LiquidityResult = {
  ruleId: "R-LIQUIDITY";
  explanation: string;
  observations: readonly (RouteEvidence | PoolReserveEvidence)[];
} & RuleOutcome;

type SizeResult = {
  ruleId: "R-SIZE";
  explanation: string;
  observations: readonly (RouteEvidence | PoolReserveEvidence | OrderValueEvidence)[];
} & RuleOutcome;

type CandidateRuleResult<Id extends "R-TRADE-CAP" | "R-PROGRAMS" | "R-SIMULATION", Evidence> = {
  ruleId: Id;
  explanation: string;
  observations: readonly (CandidateEvidence | Evidence)[];
} & RuleOutcome;

type TokenRuleResult = {
  ruleId: AgeRule["id"] | SecurityRule["id"] | TokenMetricRule["id"];
  explanation: string;
  observations: readonly (RouteEvidence | TokenCreationEvidence | PoolCreationEvidence | TokenSecurityEvidence | TokenMetricEvidence)[];
} & RuleOutcome;

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" && value === value.trim();
}

function parseTimestamp(value: string): number {
  const millis = Date.parse(value);
  return Number.isFinite(millis) && new Date(millis).toISOString() === value ? millis : NaN;
}

function isFresh(timestamp: string | undefined, evaluationTime: number, maxAgeMs: number): boolean {
  const ageMs = evaluationTime - parseTimestamp(timestamp ?? "");
  return Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= maxAgeMs;
}

function validateIntent(intent: TradeIntent) {
  if (
    intent?.network !== "solana" ||
    !hasText(intent.walletRef) ||
    !hasText(intent.inputMint) ||
    !hasText(intent.outputMint) ||
    !intent.outputAsset ||
    (intent.outputAsset.coinGeckoId !== undefined && !hasText(intent.outputAsset.coinGeckoId)) ||
    intent.amount?.unit !== "atomic" ||
    !hasText(intent.amount.value) ||
    !/^[1-9]\d*$/.test(intent.amount.value)
  ) {
    throw new TypeError("Expected a Solana Trade Intent with a wallet, input and output Mints, and positive atomic amount.");
  }
}

function identityResult(
  snapshot: EvidenceSnapshot,
  expectedId: string | undefined,
  maxEvidenceAgeMs: number,
): IdentityResult {
  const { candidate, identity, evaluatedAt } = snapshot;
  const observations = identity && (expectedId || (
    identity.status === "unavailable" && identity.timestamp?.meaning === "not-requested-at"
  )) ? [candidate, identity] as const : [candidate] as const;
  const base = { ruleId: "R-IDENTITY", observations } as const;
  const unknown = (reason: string): IdentityResult => ({
    ...base,
    status: "unknown",
    explanation: expectedId
      ? `Cannot verify the Canonical Mint for ${expectedId}: ${reason}`
      : `Cannot verify the Canonical Mint: ${reason}`,
    missingEvidence: reason,
  });

  if (!expectedId) return unknown("no CoinGecko ID in intent");
  if (!identity) return unknown("No synthetic identity observation was supplied.");
  if (
    identity.subject.network !== candidate.subject.network ||
    identity.subject.coinGeckoId !== expectedId ||
    identity.source.locator !== `/coins/${encodeURIComponent(expectedId)}`
  ) {
    return unknown("The identity observation does not belong to the intended listed asset.");
  }
  if (!isFresh(identity.timestamp.value, parseTimestamp(evaluatedAt), maxEvidenceAgeMs)) {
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
  if (!isFresh(evidence.timestamp?.value, evaluationTime, maxAgeMs)) {
    return `The ${label} has an invalid, future, or stale timestamp.`;
  }
  if (evidence.status === "unavailable") {
    return hasText(evidence.reason) ? evidence.reason : `The ${label} is unavailable.`;
  }
  if (evidence.status !== "observed" || evidence.unit !== "micro-usd-per-output-token" ||
    !hasText(evidence.value) || !(evidence.provenance === "synthetic" ? /^[1-9]\d*$/ : /^[1-9]\d*(?:\/[1-9]\d*)?$/).test(evidence.value)) {
    return `The ${label} must have a positive price in micro-USD per output token; value or unit is unusable.`;
  }
}

function priceFraction(evidence: Extract<PriceValue, { status: "observed" }>) {
  if (evidence.provenance === "synthetic") return { numerator: BigInt(evidence.value), denominator: 1n };
  const exact = evidence.exactValue;
  if (!hasText(exact?.numerator) || !hasText(exact?.denominator) ||
    !/^[1-9]\d*$/.test(exact.numerator) || !/^[1-9]\d*$/.test(exact.denominator)) return;
  return { numerator: BigInt(exact.numerator), denominator: BigInt(exact.denominator) };
}

function decimal(numerator: bigint, denominator: bigint, places: number): string {
  const scale = 10n ** BigInt(places);
  const rounded = (2n * numerator * scale + denominator) / (2n * denominator);
  if (rounded === 0n && numerator > 0n) return `<0.${"0".repeat(places - 1)}1`;
  const fraction = (rounded % scale).toString().padStart(places, "0").replace(/0+$/, "");
  return `${rounded / scale}${fraction ? `.${fraction}` : ""}`;
}

function usd(microUsd: string | number): string {
  return `$${decimal(BigInt(microUsd), 1_000_000n, 6)}`;
}

function duration(ms: number): string {
  const [unit, unitMs] = ms >= 86_400_000 ? ["day", 86_400_000] as const
    : ms >= 3_600_000 ? ["hour", 3_600_000] as const
      : ms >= 60_000 ? ["minute", 60_000] as const : ["second", 1_000] as const;
  const value = decimal(BigInt(ms), BigInt(unitMs), 3);
  return `${value} ${unit}${value === "1" ? "" : "s"}`;
}

function priceResult(snapshot: EvidenceSnapshot, intent: TradeIntent, policy: PriceRule): PriceResult {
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
  const synthetic = candidate.provenance === "synthetic";
  const referenceMatches = synthetic
    ? referencePrice.subject?.coinGeckoId === coinGeckoId && referencePrice.source?.locator === "/simple/price" &&
      referencePrice.source.field === `${coinGeckoId}.usd`
    : matchesOnchainPrice(referencePrice.source, intent, intent.outputMint);
  if (!matchesTrade(referencePrice.subject) || referencePrice.source?.provider !== "CoinGecko" || !referenceMatches) {
    return unknown("The CoinGecko reference does not match the intended asset, mints, direction, amount, or currency.");
  }
  if (quote.provenance !== candidate.provenance || (synthetic
    ? quote.source?.provider !== "fixture" || !hasText(quote.source.locator) || quote.timestamp?.meaning !== "quote-observed-at"
    : !fromJupiterBuild(quote.source) || quote.source.field !== "outAmount" || quote.timestamp?.meaning !== "retrieved-at" ||
      (quote.status === "observed" && !fromJupiterBuild(candidate.source)))) {
    return unknown(synthetic ? "The quote lacks synthetic source or observation time metadata."
      : "The quote lacks Jupiter Build source or retrieval time metadata.");
  }
  if (referencePrice.provenance !== candidate.provenance || referencePrice.timestamp?.meaning !==
    (synthetic ? "provider-price-updated-at" : "retrieved-at")) {
    return unknown(synthetic ? "The CoinGecko reference lacks synthetic provenance or provider update time metadata."
      : "The CoinGecko reference lacks matching provenance or retrieval time metadata.");
  }

  const evaluationTime = parseTimestamp(evaluatedAt);
  const issue = priceIssue(quote, "quote", evaluationTime, policy.maxEvidenceAgeMs)
    ?? priceIssue(referencePrice, "CoinGecko reference price", evaluationTime, policy.maxEvidenceAgeMs);
  if (issue) return unknown(issue);
  const retrievalTime = parseTimestamp(referencePrice.retrievedAt);
  if (!Number.isFinite(retrievalTime) || retrievalTime > evaluationTime ||
    (synthetic ? retrievalTime < parseTimestamp(referencePrice.timestamp.value)
      : retrievalTime !== parseTimestamp(referencePrice.timestamp.value))) {
    return unknown(synthetic ? "The CoinGecko reference has an invalid fixture retrieval time."
      : "The CoinGecko reference has an invalid retrieval time.");
  }
  if (quote.status !== "observed" || referencePrice.status !== "observed") {
    return unknown("Both a quote and a reference price must be observed.");
  }

  // O-02: absolute gap over the reference, with no fee adjustment; this is a read-only check.
  const quoted = priceFraction(quote);
  const reference = priceFraction(referencePrice);
  if (!quoted || !reference) return unknown("The unrounded quote or reference price is missing or malformed.");
  const scaledReference = reference.numerator * quoted.denominator;
  const difference = quoted.numerator * reference.denominator - scaledReference;
  const gap = difference < 0n ? -difference : difference;
  const exceedsMaximum = gap * 10_000n > scaledReference * BigInt(policy.maxDeviationBps);
  const format = ({ numerator, denominator }: NonNullable<ReturnType<typeof priceFraction>>) =>
    `$${decimal(numerator, denominator * 1_000_000n, numerator >= denominator * 10_000n ? 4 : 10)}`;
  const roundedDeviation = decimal(gap * 10_000n, scaledReference, 2);
  const limit = String(policy.maxDeviationBps);
  const displayedDeviation = exceedsMaximum && (roundedDeviation === limit || roundedDeviation.startsWith("<"))
    ? `>${limit}` : roundedDeviation;
  const explanation = `Quote ${format(quoted)} vs ${format(reference)} CoinGecko reference per output token: deviation ${displayedDeviation} bps, max ${limit} bps.`;
  return exceedsMaximum
    ? { ...base, status: "fail", severity: "hard", explanation }
    : { ...base, status: "pass", explanation };
}

function fromJupiterBuild(source?: CandidateEvidence["source"]): source is JupiterSource {
  return source?.provider === "Jupiter" && source.locator === "/swap/v2/build";
}

function matchesOnchainPrice(source: OrderValueEvidence["source"] | undefined, intent: TradeIntent, mint: string) {
  return source?.provider === "CoinGecko" &&
    source.locator === "/onchain/simple/networks/solana/token_price/" + [...new Set([intent.inputMint, intent.outputMint])].join(",") &&
    source.field === `data.attributes.token_prices.${mint}`;
}

function usdIssue(
  evidence: PoolReserveEvidence | OrderValueEvidence,
  label: string,
  evaluationTime: number,
  maxAgeMs: number,
  valuePattern: RegExp,
): string | undefined {
  if (!isFresh(evidence.timestamp?.value, evaluationTime, maxAgeMs)) {
    return `The ${label} has an invalid, future, or stale timestamp.`;
  }
  if (evidence.status === "unavailable") {
    return hasText(evidence.reason) ? evidence.reason : `The ${label} is unavailable.`;
  }
  if (evidence.status !== "observed" || evidence.unit !== "micro-usd" ||
    !hasText(evidence.value) || !valuePattern.test(evidence.value)) {
    return `The ${label} must be an integer amount of micro-USD; value or unit is unusable.`;
  }
}

type RoutedPool =
  | { issue: string; observations: readonly (RouteEvidence | PoolReserveEvidence)[] }
  | {
    pool: string;
    reserve: PoolReserveEvidence & { status: "observed" };
    observations: readonly [RouteEvidence, PoolReserveEvidence];
  };

type SinglePoolRoute =
  | { issue: string; observations: readonly RouteEvidence[] }
  | { pool: string; route: RouteEvidence };

// O-02: a route must name exactly one pool; split-route semantics stay open.
function singlePoolRoute(snapshot: EvidenceSnapshot, intent: TradeIntent, maxAgeMs: number): SinglePoolRoute {
  const { candidate, route, evaluatedAt } = snapshot;
  if (!route) return { issue: "The synthetic candidate route is missing.", observations: [] };
  const routeOnly = (issue: string) => ({ issue, observations: [route] });
  const { subject } = route;
  if (subject?.network !== intent.network || subject.candidateRef !== candidate.subject.candidateRef ||
    subject.inputMint !== intent.inputMint || subject.outputMint !== candidate.value ||
    subject.inputAmountAtomic !== intent.amount.value) {
    return routeOnly("The route does not match the candidate and intended mints, direction, and input amount.");
  }
  const synthetic = candidate.provenance === "synthetic";
  if (route.provenance !== candidate.provenance || (synthetic
    ? route.source?.provider !== "fixture" || !hasText(route.source.locator) || route.timestamp?.meaning !== "route-observed-at"
    : route.source?.provider !== "Jupiter" || route.source.locator !== "/swap/v2/build" ||
      route.source.field !== "routePlan[].swapInfo.ammKey" || route.timestamp?.meaning !== "retrieved-at")) {
    return routeOnly(synthetic ? "The route lacks synthetic source or observation time metadata."
      : "The route lacks matching Jupiter Build provenance, source, or retrieval time metadata.");
  }
  const evaluationTime = parseTimestamp(evaluatedAt);
  if (!hasText(route.timestamp.value) || !isFresh(route.timestamp.value, evaluationTime, maxAgeMs)) {
    return routeOnly("The route has an invalid, future, or stale timestamp.");
  }
  if (route.status === "unavailable") {
    return routeOnly(hasText(route.reason) ? route.reason : "The candidate route is unavailable.");
  }
  if (route.status !== "observed" || route.unit !== "solana-pool-addresses" ||
    !Array.isArray(route.value) || route.value.length === 0 || !route.value.every(hasText)) {
    return routeOnly("The route must list the candidate's pool addresses; value or unit is unusable.");
  }
  if (route.value.length !== 1) {
    return routeOnly(`The route uses ${route.value.length} pools; split-route semantics are open.`);
  }
  if (!hasText(route.value[0])) return routeOnly("The route does not name a usable pool address.");
  return { pool: route.value[0], route };
}

function routedPool(snapshot: EvidenceSnapshot, intent: TradeIntent, maxAgeMs: number): RoutedPool {
  const routed = singlePoolRoute(snapshot, intent, maxAgeMs);
  if ("issue" in routed) return routed;
  const { pool, route } = routed;
  const { candidate, poolReserves = [], evaluatedAt } = snapshot;
  const routeOnly = (issue: string) => ({ issue, observations: [route] });
  const matches = poolReserves.filter((reserve) => reserve.subject?.network === intent.network &&
    reserve.subject.poolAddress === pool && reserve.subject.tokenAddress === candidate.value);
  if (matches.length === 0) {
    return routeOnly(`No CoinGecko reserve observation for the candidate token matches routed pool ${pool}; absence is not a zero reserve.`);
  }
  if (matches.length > 1) {
    return { issue: `Multiple CoinGecko reserve observations match routed pool ${pool}.`, observations: [route, ...matches] };
  }
  const [reserve] = matches;
  const withReserve = (issue: string) => ({ issue, observations: [route, reserve] });
  const synthetic = route.provenance === "synthetic";
  if (reserve.source?.provider !== "CoinGecko" ||
    reserve.source.locator !== (synthetic ? `/onchain/networks/solana/tokens/${encodeURIComponent(candidate.value)}/pools`
      : `/onchain/networks/solana/pools/multi/${pool}`) ||
    reserve.source.field !== "reserve_in_usd") {
    return withReserve(synthetic ? `The reserve for pool ${pool} does not come from the candidate token's CoinGecko pools query.`
      : `The reserve for pool ${pool} does not come from the CoinGecko pool address lookup.`);
  }
  if (reserve.provenance !== route.provenance ||
    reserve.timestamp?.meaning !== (synthetic ? "fixture-retrieved-at" : "retrieved-at")) {
    return withReserve(synthetic ? "The pool reserve lacks synthetic provenance or retrieval time metadata."
      : "The pool reserve lacks matching provenance or retrieval time metadata.");
  }
  const issue = usdIssue(reserve, "pool reserve", parseTimestamp(evaluatedAt), maxAgeMs, /^(0|[1-9]\d*)$/);
  if (issue || reserve.status !== "observed") return withReserve(issue ?? "The pool reserve must be observed.");
  return { pool, reserve, observations: [route, reserve] };
}

function liquidityResult(snapshot: EvidenceSnapshot, intent: TradeIntent, policy: LiquidityRule): LiquidityResult {
  const routed = routedPool(snapshot, intent, policy.maxEvidenceAgeMs);
  const base = { ruleId: "R-LIQUIDITY", observations: routed.observations } as const;
  if ("issue" in routed) {
    return {
      ...base,
      status: "unknown",
      explanation: `Cannot check the routed pool's reserve: ${routed.issue}`,
      missingEvidence: routed.issue,
    };
  }
  const belowMinimum = BigInt(routed.reserve.value) < BigInt(policy.minReserveMicroUsd);
  const explanation = `CoinGecko reserve ${usd(routed.reserve.value)} for routed pool ${routed.pool} is ${belowMinimum ? "below" : "at or above"} the approved minimum of ${usd(policy.minReserveMicroUsd)}.`;
  return belowMinimum
    ? { ...base, status: "fail", severity: "hard", explanation }
    : { ...base, status: "pass", explanation };
}

function candidateOrderValue(
  { candidate, orderValue, evaluatedAt }: EvidenceSnapshot,
  intent: TradeIntent,
  maxAgeMs: number,
) {
  if (!orderValue) return { issue: "The synthetic order valuation is missing." };
  const { subject } = orderValue;
  if (subject?.network !== intent.network || subject.candidateRef !== candidate.subject.candidateRef ||
    subject.inputMint !== intent.inputMint || subject.inputAmountAtomic !== intent.amount.value) {
    return { issue: "The order valuation does not match the candidate, input mint, and input amount." };
  }
  const synthetic = candidate.provenance === "synthetic";
  if (orderValue.provenance !== candidate.provenance || (synthetic
    ? orderValue.source?.provider !== "fixture" || !hasText(orderValue.source.locator) || orderValue.timestamp?.meaning !== "order-valued-at"
    : !matchesOnchainPrice(orderValue.source, intent, intent.inputMint) || orderValue.timestamp?.meaning !== "retrieved-at")) {
    return { issue: synthetic ? "The order valuation lacks synthetic source or valuation time metadata."
      : "The order valuation lacks CoinGecko onchain source or retrieval time metadata." };
  }
  const issue = usdIssue(orderValue, "order valuation", parseTimestamp(evaluatedAt), maxAgeMs, /^[1-9]\d*$/);
  if (issue || orderValue.status !== "observed") return { issue: issue ?? "The order valuation must be observed." };
  return { value: orderValue.value };
}

function sizeResult(snapshot: EvidenceSnapshot, intent: TradeIntent, policy: SizeRule): SizeResult {
  const { orderValue } = snapshot;
  const routed = routedPool(snapshot, intent, policy.maxEvidenceAgeMs);
  const observations = orderValue ? [...routed.observations, orderValue] : routed.observations;
  const base = { ruleId: "R-SIZE", observations } as const;
  const unknown = (reason: string): SizeResult => ({
    ...base,
    status: "unknown",
    explanation: `Cannot compare the order size with the routed pool's reserve: ${reason}`,
    missingEvidence: reason,
  });

  if ("issue" in routed) return unknown(routed.issue);
  const valuation = candidateOrderValue(snapshot, intent, policy.maxEvidenceAgeMs);
  if (valuation.issue !== undefined) return unknown(valuation.issue);

  // O-02: order value over reserve in basis points, both in micro-USD, with no price impact model.
  const exceedsMaximum = BigInt(valuation.value) * 10_000n > BigInt(routed.reserve.value) * BigInt(policy.maxOrderBpsOfReserve);
  const explanation = `Order value ${valuation.value} micro-USD against CoinGecko reserve ${routed.reserve.value} micro-USD for routed pool ${routed.pool} ${exceedsMaximum ? "exceeds" : "is within"} the approved maximum of ${policy.maxOrderBpsOfReserve} bps of reserve.`;
  return exceedsMaximum
    ? { ...base, status: "fail", severity: "hard", explanation }
    : { ...base, status: "pass", explanation };
}

function tradeCapResult(
  snapshot: EvidenceSnapshot, intent: TradeIntent, rule: TradeCapRule,
): CandidateRuleResult<"R-TRADE-CAP", OrderValueEvidence> {
  const { candidate, orderValue } = snapshot;
  const base = { ruleId: rule.id, observations: orderValue ? [candidate, orderValue] : [candidate] };
  const valuation = candidateOrderValue(snapshot, intent, rule.maxEvidenceAgeMs);
  if (valuation.issue !== undefined) {
    return {
      ...base, status: "unknown", missingEvidence: valuation.issue,
      explanation: `Cannot check the approved per-trade cap of ${usd(rule.maxSpendMicroUsd)}: ${valuation.issue}`,
    };
  }
  const exceedsMaximum = BigInt(valuation.value) > BigInt(rule.maxSpendMicroUsd);
  const explanation = `Candidate spend of ${usd(valuation.value)} ${exceedsMaximum ? "exceeds" : "is within"} the approved per-trade cap of ${usd(rule.maxSpendMicroUsd)}.`;
  return exceedsMaximum
    ? { ...base, status: "fail", severity: "hard", explanation }
    : { ...base, status: "pass", explanation };
}

function programsResult(
  { candidate, programs, evaluatedAt }: EvidenceSnapshot, rule: ProgramsRule,
): CandidateRuleResult<"R-PROGRAMS", ProgramEvidence> {
  const base = { ruleId: rule.id, observations: programs ? [candidate, programs] : [candidate] };
  const allowlist = rule.allowedProgramIds.length ? rule.allowedProgramIds.join(", ") : "(empty)";
  const unknown = (reason: string): CandidateRuleResult<"R-PROGRAMS", ProgramEvidence> => ({
    ...base, status: "unknown", missingEvidence: reason,
    explanation: `Cannot verify candidate programs against the approved allowlist [${allowlist}]: ${reason}`,
  });
  if (!programs) return unknown("No synthetic transaction program observation was supplied.");
  if (programs.subject?.network !== candidate.subject.network ||
    programs.subject.candidateRef !== candidate.subject.candidateRef) {
    return unknown("The transaction program observation does not match the candidate network and reference.");
  }
  const synthetic = candidate.provenance === "synthetic";
  if (programs.provenance !== candidate.provenance || (synthetic
    ? programs.source?.provider !== "fixture" || !hasText(programs.source.locator) || programs.timestamp?.meaning !== "programs-observed-at"
    : !fromJupiterBuild(programs.source) || programs.timestamp?.meaning !== "retrieved-at" ||
      (programs.status === "observed" && !fromJupiterBuild(candidate.source)))) {
    return unknown(synthetic ? "The transaction program observation lacks synthetic source or observation time metadata."
      : "The transaction program observation lacks Jupiter Build source or retrieval time metadata.");
  }
  if (!hasText(programs.timestamp.value) || !isFresh(programs.timestamp.value, parseTimestamp(evaluatedAt), rule.maxEvidenceAgeMs)) {
    return unknown("The transaction program observation has an invalid, future, or stale timestamp.");
  }
  if (programs.status === "unavailable") {
    return unknown(hasText(programs.reason) ? programs.reason : "The candidate's transaction programs are unavailable.");
  }
  if (programs.status !== "observed" || programs.unit !== "solana-program-ids" ||
    (programs.coverage !== "complete" && programs.coverage !== "partial") ||
    !Array.isArray(programs.value)) {
    return unknown("The transaction program observation must contain Solana program IDs and explicit coverage.");
  }
  const reportedIds = [...programs.value];
  const validIds = reportedIds.filter(isSolanaProgramId);
  const disallowed = validIds.filter((id) => !rule.allowedProgramIds.includes(id));
  if (disallowed.length) {
    return {
      ...base, status: "fail", severity: "hard",
      explanation: `Candidate program IDs ${disallowed.join(", ")} are outside the approved allowlist [${allowlist}].`,
    };
  }
  if (validIds.length !== reportedIds.length) {
    return unknown("The transaction program observation contains a malformed program ID.");
  }
  if (programs.coverage !== "complete" || programs.value.length === 0) {
    return unknown("The candidate's transaction program set is empty or incomplete.");
  }
  const allowedVenues = rule.allowedVenues;
  let venueExplanation = "";
  if (allowedVenues) {
    const venues = programs.routedVenues;
    if (!Array.isArray(venues) || venues.length === 0) return unknown("Jupiter did not identify the routed venues.");
    const outside = [...new Set(venues.filter((label) => isVenueLabel(label) && !allowedVenues.includes(label)))];
    if (outside.length) return {
      ...base, status: "fail", severity: "hard",
      explanation: `Routed venues [${outside.join(", ")}] are outside the approved venue list [${allowedVenues.join(", ")}].`,
    };
    if (!venues.every(isVenueLabel)) return unknown("Jupiter did not classify every routed venue.");
    if (!Array.isArray(programs.requestedVenues) || programs.requestedVenues.length !== allowedVenues.length ||
      !allowedVenues.every((label, index) => programs.requestedVenues?.[index] === label)) {
      return unknown("Jupiter Build Evidence does not identify the approved venue restriction as requested.");
    }
    venueExplanation = ` All routed venues [${venues.join(", ")}] are in the approved venue list [${allowedVenues.join(", ")}].`;
  }
  return {
    ...base, status: "pass",
    explanation: `All candidate program IDs [${programs.value.join(", ")}] are in the approved allowlist [${allowlist}].${venueExplanation}`,
  };
}

function fixtureObservationIssue(evidence: Observation<unknown>, evaluationTime: number, maxAgeMs: number): string | undefined {
  if (evidence.provenance !== "synthetic" || evidence.timestamp?.meaning !== "fixture-retrieved-at") {
    return "The observation lacks synthetic provenance or retrieval time metadata.";
  }
  return retrievalIssue(evidence, evaluationTime, maxAgeMs);
}

function retrievalIssue(evidence: Observation<unknown>, evaluationTime: number, maxAgeMs: number): string | undefined {
  if (!hasText(evidence.timestamp.value) || !isFresh(evidence.timestamp.value, evaluationTime, maxAgeMs)) {
    return "The observation has an invalid, future, or stale retrieval time.";
  }
  if (evidence.status === "unavailable") {
    return hasText(evidence.reason) ? evidence.reason : "The observation is unavailable.";
  }
}

function unknownTokenRule(
  ruleId: TokenRuleResult["ruleId"], label: string, reason: string, observations: TokenRuleResult["observations"],
): TokenRuleResult {
  return { ruleId, observations, status: "unknown", explanation: `Cannot verify ${label}: ${reason}`, missingEvidence: reason };
}

function tokenRuleOutcome(
  ruleId: TokenRuleResult["ruleId"], fails: boolean, explanation: string, observations: TokenRuleResult["observations"],
): TokenRuleResult {
  const base = { ruleId, observations, explanation };
  return fails ? { ...base, status: "fail", severity: "hard" } : { ...base, status: "pass" };
}

function ageResult(snapshot: EvidenceSnapshot, intent: TradeIntent, rule: AgeRule): TokenRuleResult {
  const { candidate, evaluatedAt, tokenCreation, poolCreations } = snapshot;
  const evaluationTime = parseTimestamp(evaluatedAt);
  const label = `${rule.subject} age`;
  const unknown = (reason: string, observations: TokenRuleResult["observations"] = []) =>
    unknownTokenRule(rule.id, label, reason, observations);
  const ageFrom = (evidence: TokenCreationEvidence | PoolCreationEvidence, observations: TokenRuleResult["observations"], subject: string) => {
    const createdAt = evidence.status === "observed" && hasText(evidence.value) ? parseTimestamp(evidence.value) : NaN;
    const age = evaluationTime - createdAt;
    if (!Number.isFinite(age) || createdAt > parseTimestamp(evidence.timestamp.value)) {
      return unknown("The creation time is missing, invalid, or later than the retrieval time.", observations);
    }
    const tooYoung = age < rule.minAgeMs;
    const actual = duration(age);
    const minimum = duration(rule.minAgeMs);
    const difference = actual === minimum && age !== rule.minAgeMs
      ? ` (difference: ${Math.abs(age - rule.minAgeMs)} ms)` : "";
    return tokenRuleOutcome(rule.id, tooYoung,
      `The ${label} for ${subject} is ${actual}, ${tooYoung ? "below" : "at or above"} the approved minimum of ${minimum}${difference}.`,
      observations);
  };

  if (rule.subject === "token") {
    if (!tokenCreation) return unknown(candidate.provenance === "synthetic"
      ? "No synthetic token creation observation was supplied; pool creation does not establish token age."
      : "No token creation observation was supplied; pool creation does not establish token age.");
    const observations = [tokenCreation];
    if (tokenCreation.subject?.network !== intent.network || tokenCreation.subject.tokenAddress !== candidate.value ||
      tokenCreation.source?.provider !== "fixture" || tokenCreation.source.field !== "token_created_at" ||
      !hasText(tokenCreation.source.locator)) {
      return unknown("The creation observation is not from a token creation fixture for the candidate Mint.", observations);
    }
    const issue = fixtureObservationIssue(tokenCreation, evaluationTime, rule.maxEvidenceAgeMs);
    return issue ? unknown(issue, observations) : ageFrom(tokenCreation, observations, candidate.value);
  }

  const routed = singlePoolRoute(snapshot, intent, rule.maxEvidenceAgeMs);
  if ("issue" in routed) return unknown(routed.issue, routed.observations);
  const { route, pool } = routed;
  const matches = (Array.isArray(poolCreations) ? poolCreations : []).filter((entry: PoolCreationEvidence) => entry?.subject?.network === intent.network &&
    entry.subject.tokenAddress === candidate.value && entry.subject.poolAddress === pool);
  const observations = [route, ...matches];
  if (matches.length !== 1) return unknown(
    `${matches.length === 0 ? "No" : "Multiple"} pool creation observations for the candidate token match routed pool ${pool}.`,
    observations);
  const [creation] = matches;
  const synthetic = route.provenance === "synthetic";
  if (creation.source?.provider !== "CoinGecko" || creation.source.field !== "pool_created_at" ||
    creation.source.locator !== (synthetic ? `/onchain/networks/solana/tokens/${encodeURIComponent(candidate.value)}/pools`
      : `/onchain/networks/solana/pools/multi/${pool}`)) {
    return unknown(synthetic ? "The pool creation observation does not come from the candidate token's CoinGecko pools query."
      : "The pool creation observation does not come from the CoinGecko pool address lookup.", observations);
  }
  if (creation.provenance !== route.provenance ||
    creation.timestamp?.meaning !== (synthetic ? "fixture-retrieved-at" : "retrieved-at")) {
    return unknown(synthetic ? "The observation lacks synthetic provenance or retrieval time metadata."
      : "The pool creation observation lacks matching provenance or retrieval time metadata.", observations);
  }
  const issue = retrievalIssue(creation, evaluationTime, rule.maxEvidenceAgeMs);
  return issue ? unknown(issue, observations) : ageFrom(creation, observations, pool);
}

function tokenInfoIssue(
  evidence: Observation<unknown> & CoinGeckoTokenInfo<string>, field: string,
  { candidate, evaluatedAt }: EvidenceSnapshot, intent: TradeIntent, maxAgeMs: number,
): string | undefined {
  if (evidence.subject?.network !== intent.network || evidence.subject.tokenAddress !== candidate.value ||
    evidence.source?.provider !== "CoinGecko" || evidence.source.field !== field ||
    evidence.source.locator !== `/onchain/networks/solana/tokens/${encodeURIComponent(candidate.value)}/info`) {
    return "The observation does not match the candidate Mint and CoinGecko token info field.";
  }
  if (evidence.provenance === "synthetic") {
    return fixtureObservationIssue(evidence, parseTimestamp(evaluatedAt), maxAgeMs);
  }
  if ((evidence.provenance !== "live" && evidence.provenance !== "recorded") ||
    evidence.timestamp?.meaning !== "retrieved-at") {
    return "The observation lacks live or recorded provenance with retrieval time metadata.";
  }
  return retrievalIssue(evidence, parseTimestamp(evaluatedAt), maxAgeMs);
}

function securityResult(snapshot: EvidenceSnapshot, intent: TradeIntent, rule: SecurityRule): TokenRuleResult {
  const { candidate, tokenSecurity } = snapshot;
  const field = securityFields[rule.id];
  const evidence = tokenSecurity?.[field];
  const observations = evidence ? [evidence] : [];
  const unknown = (reason: string) => unknownTokenRule(rule.id, field, reason, observations);
  if (!evidence) return unknown(`No ${field} observation was supplied for the candidate Mint.`);
  const issue = tokenInfoIssue(evidence, field, snapshot, intent, rule.maxEvidenceAgeMs);
  if (issue) return unknown(issue);
  if (evidence.status !== "observed" || typeof evidence.value !== "boolean") {
    return unknown(`The ${field} observation is not an explicit positive or negative signal.`);
  }
  return tokenRuleOutcome(rule.id, evidence.value,
    `CoinGecko ${field} for candidate Mint ${candidate.value} is ${evidence.value ? "confirmed positive" : "confirmed negative"} in the ${evidence.provenance} observation.`,
    observations);
}

function tokenMetricResult(snapshot: EvidenceSnapshot, intent: TradeIntent, rule: TokenMetricRule): TokenRuleResult {
  const { candidate, evaluatedAt, tokenMetrics } = snapshot;
  const field = tokenMetricFields[rule.id];
  const evidence = tokenMetrics?.[field];
  const observations = evidence ? [evidence] : [];
  const unknown = (reason: string) => unknownTokenRule(rule.id, field, reason, observations);
  if (!evidence) return unknown(`No ${field} observation was supplied for the candidate Mint.`);
  const issue = tokenInfoIssue(evidence, field, snapshot, intent, rule.maxEvidenceAgeMs);
  if (issue) return unknown(issue);
  const score = rule.id === "R-TRUST";
  const unit = score ? "GT score points" : "%";
  if (evidence.status !== "observed" || !isTokenMetricValue(evidence.value) ||
    evidence.unit !== (score ? "gt-score-points" : "percent")) {
    return unknown(`The ${field} observation must be a finite number from 0 to 100 in ${unit}.`);
  }
  if (rule.id === "R-HOLDERS" && "providerUpdatedAt" in evidence && evidence.providerUpdatedAt !== undefined) {
    const updated = evidence.providerUpdatedAt;
    if (updated?.meaning !== "provider-holders-updated-at" || !hasText(updated.value) ||
      !isFresh(updated.value, parseTimestamp(evaluatedAt), rule.maxEvidenceAgeMs) ||
      parseTimestamp(updated.value) > parseTimestamp(evidence.timestamp.value)) {
      return unknown("The holders.last_updated time is invalid, stale, or later than retrieval.");
    }
  }
  const limit = rule.id === "R-TRUST" ? rule.minTrustScore : rule.id === "R-HOLDERS"
    ? rule.maxTop10HolderPercentage : rule.maxDeveloperHoldingPercentage;
  const fails = score ? evidence.value < limit : evidence.value > limit;
  const comparison = score ? (fails ? "below" : "at or above") : (fails ? "above" : "at or below");
  const round = (value: number) => Number(value.toFixed(2));
  const sameWhenRounded = evidence.value !== limit && round(evidence.value) === round(limit);
  const observed = sameWhenRounded ? evidence.value : round(evidence.value);
  const threshold = sameWhenRounded ? limit : round(limit);
  return tokenRuleOutcome(rule.id, fails,
    `CoinGecko ${field} for candidate Mint ${candidate.value} is ${observed} ${unit}, ${comparison} the approved ${score ? "minimum" : "maximum"} of ${threshold} ${unit}.`,
    observations);
}

const nativeMint = "So11111111111111111111111111111111111111112";

function simulationResult(
  { candidate, simulation, evaluatedAt }: EvidenceSnapshot, intent: TradeIntent, rule: SimulationRule,
): CandidateRuleResult<"R-SIMULATION", SimulationEvidence> {
  const base = { ruleId: rule.id, observations: simulation ? [candidate, simulation] : [candidate] };
  const unknown = (reason: string): CandidateRuleResult<"R-SIMULATION", SimulationEvidence> => ({
    ...base, status: "unknown", missingEvidence: reason, explanation: `Cannot verify simulation: ${reason}`,
  });
  const fail = (explanation: string): CandidateRuleResult<"R-SIMULATION", SimulationEvidence> => ({
    ...base, status: "fail", severity: "hard", explanation,
  });
  if (!simulation) return unknown("No simulation Evidence was supplied.");
  const { subject, source, timestamp } = simulation;
  if (subject?.network !== intent.network || subject.candidateRef !== candidate.subject.candidateRef ||
    candidate.value !== intent.outputMint || subject.inputMint !== intent.inputMint ||
    subject.outputMint !== intent.outputMint || subject.inputAmountAtomic !== intent.amount.value) {
    return unknown("Simulation Evidence does not match the Swap Candidate and Trade Intent.");
  }
  if (simulation.provenance !== candidate.provenance || source?.provider !== "Solana RPC" ||
    source.locator !== "simulateTransaction" || timestamp?.meaning !== "retrieved-at" ||
    !isFresh(timestamp.value, parseTimestamp(evaluatedAt), rule.maxEvidenceAgeMs)) {
    return unknown("Simulation Evidence is not from the expected source or is stale.");
  }
  if (simulation.status === "unavailable") return unknown(simulation.reason);
  const result = simulation.value;
  if (simulation.provenance !== "live" || !fromJupiterBuild(candidate.source) ||
    !isSolanaProgramId(result?.taker) || !Number.isSafeInteger(result.slot) || result.slot < 0) {
    return unknown("Simulation Evidence lacks live Jupiter Candidate or RPC context.");
  }
  if (result.outcome === "failed") return fail("Solana RPC reported that the unsigned Swap Candidate failed simulation.");
  const signedAtomic = (value: unknown): value is string =>
    typeof value === "string" && /^(0|-?[1-9]\d*)$/.test(value);
  if (result.outcome !== "succeeded" || !signedAtomic(result.nativeDeltaLamports) ||
    !signedAtomic(result.feeLamports) || BigInt(result.feeLamports) < 0n ||
    !signedAtomic(result.minOutputAtomic) || BigInt(result.minOutputAtomic) <= 0n ||
    !Array.isArray(result.tokenDeltas) || intent.inputMint === intent.outputMint) {
    return unknown("Simulation balance effects are incomplete or not comparable.");
  }
  const deltas = new Map<string, bigint>();
  for (const entry of result.tokenDeltas) {
    if (!isSolanaProgramId(entry?.mint) || !signedAtomic(entry.deltaAtomic) || deltas.has(entry.mint)) {
      return unknown("Simulation token balance effects are malformed.");
    }
    deltas.set(entry.mint, BigInt(entry.deltaAtomic));
  }
  const nativeSwapDelta = BigInt(result.nativeDeltaLamports) + BigInt(result.feeLamports);
  const deltaFor = (mint: string) => mint === nativeMint ? nativeSwapDelta : deltas.get(mint);
  const input = deltaFor(intent.inputMint);
  const output = deltaFor(intent.outputMint);
  if ((input !== undefined && input !== -BigInt(intent.amount.value)) ||
    (output !== undefined && output < BigInt(result.minOutputAtomic)) ||
    (intent.inputMint !== nativeMint && intent.outputMint !== nativeMint && nativeSwapDelta !== 0n) ||
    [...deltas].some(([mint, delta]) => mint !== nativeMint && mint !== intent.inputMint &&
      mint !== intent.outputMint && delta !== 0n)) {
    return fail("Simulated balance effects are inconsistent with the ExactIn Trade Intent and Jupiter minimum output.");
  }
  if (input === undefined || output === undefined) return unknown("Simulation did not report balance effects for both swap Mints.");
  return { ...base, status: "pass", explanation: "The unsigned Swap Candidate simulated with the expected balance effects." };
}

function additionalRuleResult(snapshot: EvidenceSnapshot, intent: TradeIntent, rule: AdditionalRule) {
  const unavailable = snapshot.unavailableRuleEvidence?.[rule.id];
  if (unavailable) {
    return {
      ruleId: rule.id, status: "unknown", missingEvidence: unavailable,
      explanation: `Cannot evaluate ${rule.id}: ${unavailable}`, observations: [],
    } as const;
  }
  switch (rule.id) {
    case "R-PRICE": return priceResult(snapshot, intent, rule);
    case "R-LIQUIDITY": return liquidityResult(snapshot, intent, rule);
    case "R-SIZE": return sizeResult(snapshot, intent, rule);
    case "R-TRADE-CAP": return tradeCapResult(snapshot, intent, rule);
    case "R-PROGRAMS": return programsResult(snapshot, rule);
    case "R-SIMULATION": return simulationResult(snapshot, intent, rule);
    case "R-AGE": return ageResult(snapshot, intent, rule);
    case "R-MINT-AUTHORITY":
    case "R-FREEZE-AUTHORITY":
    case "R-HONEYPOT": return securityResult(snapshot, intent, rule);
    case "R-TRUST":
    case "R-HOLDERS":
    case "R-DEVELOPER": return tokenMetricResult(snapshot, intent, rule);
  }
}

export function createOfflineEvaluator(snapshot: EvidenceSnapshot) {
  return function evaluate(tradeIntent: TradeIntent, policy: ApprovedPolicy | undefined) {
    validateIntent(tradeIntent);
    const approvedPolicy = requireApprovedPolicy(policy);
    if (
      approvedPolicy.scope.network !== tradeIntent.network ||
      approvedPolicy.scope.walletRef !== tradeIntent.walletRef
    ) {
      throw new TypeError("The Approved Policy scope must match the Trade Intent network and wallet.");
    }
    const [identityRule, ...additionalRules] = approvedPolicy.rules;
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
      throw new TypeError("Expected a Solana candidate Mint observation and valid evaluation time.");
    }

    const identity = identityResult(snapshot, tradeIntent.outputAsset.coinGeckoId, identityRule.maxEvidenceAgeMs);
    const ruleResults = [identity, ...additionalRules.map((rule) => additionalRuleResult(snapshot, tradeIntent, rule))];
    const verdict = ruleResults.some((rule) => rule.status === "fail") ? "block"
      : candidate.source.provider === "Trade Intent" || ruleResults.some((rule) => rule.status === "unknown")
        ? "escalate" : "allow";
    const decision = {
      mode: candidate.provenance === "synthetic" ? "offline-synthetic" : candidate.provenance,
      policyRevision: approvedPolicy.revision,
      candidateRef: candidate.subject.candidateRef,
      evaluatedAt,
      verdict,
      ruleResults,
      ...(snapshot.traderObservations === undefined ? {} : { traderObservations: snapshot.traderObservations }),
    } as const;
    const decisionRef = createHash("sha256").update(JSON.stringify([tradeIntent, decision])).digest("hex");
    return { decisionRef, ...decision };
  };
}

export type Decision = ReturnType<ReturnType<typeof createOfflineEvaluator>>;

export function createOfflineActiveEvaluator(
  snapshot: EvidenceSnapshot,
  getActivePolicy: () => ApprovedPolicy | undefined,
) {
  const evaluate = createOfflineEvaluator(snapshot);
  return (tradeIntent: TradeIntent) => evaluate(tradeIntent, getActivePolicy());
}
