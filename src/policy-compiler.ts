import {
  createOfflinePolicyLifecycle,
  isVenueLabel,
  type AdditionalRule,
  type DraftPolicy,
} from "./policy.ts";

export const standardSolanaProgramIds = Object.freeze([
  "11111111111111111111111111111111",
  "ComputeBudget111111111111111111111111111111",
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
] as const);

export const SOLANA_HONEYPOT_ADVISORY =
  'CoinGecko reports is_honeypot as "unknown" on Solana, so enabling R-HONEYPOT causes Solana swaps to escalate for human review.';

const DEFAULT_WALLET_REF = "read-only-solana-demo";
const DEFAULT_REVISION = "custom-policy-v1";
const COMMON_RULE = { required: true, onFailure: "block", maxEvidenceAgeMs: 120_000 } as const;
const HOLDERS_EVIDENCE_AGE_MS = 86_400_000;

export type MatchedClause = Readonly<{
  clause: string;
  ruleId: string;
  summary: string;
}>;

export type UnsupportedClause = Readonly<{
  clause: string;
  reason: string;
}>;

export type VisualPolicyControls = Readonly<{
  revision?: string;
  walletRef?: string;
  maxSpendUsd?: number | null;
  maxDeviationBps?: number | null;
  minLiquidityUsd?: number | null;
  minPoolAgeMs?: number | null;
  poolAgeSubject?: "pool" | "token";
  maxOrderBpsOfReserve?: number | null;
  blockMintAuthority?: boolean;
  blockFreezeAuthority?: boolean;
  blockHoneypot?: boolean;
  minTrustScore?: number | null;
  maxTop10HolderPercentage?: number | null;
  maxDeveloperHoldingPercentage?: number | null;
  allowedVenues?: readonly string[] | null;
  allowedProgramIds?: readonly string[] | null;
  requireSimulation?: boolean;
}>;

export type PolicyCompilationResult = Readonly<{
  valid: boolean;
  validationErrors: readonly string[];
  draft: DraftPolicy;
  matchedClauses: readonly MatchedClause[];
  unsupportedClauses: readonly UnsupportedClause[];
  advisories: readonly string[];
}>;

export type CompilePolicyOptions = Readonly<{
  revision?: string;
  walletRef?: string;
  basePresetId?: string;
}>;

export type PolicyPreset = Readonly<{
  id: string;
  name: string;
  description: string;
  naturalLanguageSummary: string;
  draft: DraftPolicy;
  controls: VisualPolicyControls;
}>;

const CANONICAL_VENUES: Readonly<Record<string, string>> = Object.freeze({
  whirlpool: "Whirlpool",
  "orca whirlpool": "Whirlpool",
  orca: "Orca",
  "pump.fun": "Pump.fun",
  pumpfun: "Pump.fun",
  "pump-fun": "Pump.fun",
  pump: "Pump.fun",
  raydium: "Raydium",
  "raydium clmm": "Raydium CLMM",
  "raydium cp": "Raydium CP",
  meteora: "Meteora",
  "meteora dlmm": "Meteora DLMM",
  phoenix: "Phoenix",
  lifinity: "Lifinity",
  openbook: "OpenBook",
  scorch: "Scorch",
  solfi: "SolFi",
  stabble: "Stabble",
  aldrin: "Aldrin",
  saber: "Saber",
  sanctum: "Sanctum",
});

function normalizeVenueName(raw: string): string {
  const trimmed = raw.trim().replace(/^[•*-]\s*/, "");
  const mapped = CANONICAL_VENUES[trimmed.toLowerCase()];
  return mapped ?? trimmed;
}

function isKnownVenueName(raw: string): boolean {
  return Object.hasOwn(CANONICAL_VENUES, raw.trim().toLowerCase());
}

function dedupeVenues(venues: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of venues) {
    const normalized = normalizeVenueName(raw);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(normalized);
    }
  }
  return Object.freeze(result);
}

function scaleDecimalToInteger(rawNumber: string, scalePower10: number): number | undefined {
  const cleaned = rawNumber.replace(/,/g, "").trim();
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return undefined;
  const [whole, frac = ""] = cleaned.split(".");
  let total: bigint;
  if (frac.length <= scalePower10) {
    const padded = frac.padEnd(scalePower10, "0");
    total = BigInt(whole) * (10n ** BigInt(scalePower10)) + BigInt(padded || "0");
  } else {
    const kept = frac.slice(0, scalePower10);
    const nextDigit = Number(frac[scalePower10]);
    total = BigInt(whole) * (10n ** BigInt(scalePower10)) + BigInt(kept || "0");
    if (nextDigit >= 5) total += 1n;
  }
  if (total < 0n || total > BigInt(Number.MAX_SAFE_INTEGER)) return undefined;
  return Number(total);
}

function parseUsdToMicroUsd(amountText: string, suffix?: string): number | undefined {
  const normalizedSuffix = suffix?.toLowerCase();
  const extraPower =
    normalizedSuffix === "k" ? 3 :
    normalizedSuffix === "m" || normalizedSuffix === "million" ? 6 :
    normalizedSuffix === "b" || normalizedSuffix === "billion" ? 9 :
    0;
  return scaleDecimalToInteger(amountText, 6 + extraPower);
}

function parseNumberText(raw: string): number | undefined {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return undefined;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : undefined;
}

function parsePercentOrBpsToBps(valueText: string, unitText: string): number | undefined {
  const unit = unitText.trim().toLowerCase();
  if (unit === "%" || unit === "pct" || unit === "percent") {
    return scaleDecimalToInteger(valueText, 2);
  }
  if (unit === "bps" || unit === "bp" || unit === "basis points" || unit === "basis point") {
    return scaleDecimalToInteger(valueText, 0);
  }
  return undefined;
}

function parseDurationToMs(valueText: string, unitText: string): number | undefined {
  const num = parseNumberText(valueText);
  if (num === undefined || num < 0) return undefined;
  const unit = unitText.trim().toLowerCase();
  let multiplier: number;
  if (/^(s|sec|secs|second|seconds)$/.test(unit)) multiplier = 1_000;
  else if (/^(m|min|mins|minute|minutes)$/.test(unit)) multiplier = 60_000;
  else if (/^(h|hr|hrs|hour|hours)$/.test(unit)) multiplier = 3_600_000;
  else if (/^(d|day|days)$/.test(unit)) multiplier = 86_400_000;
  else if (/^(w|wk|wks|week|weeks)$/.test(unit)) multiplier = 604_800_000;
  else return undefined;

  const ms = Math.round(num * multiplier);
  if (!Number.isSafeInteger(ms) || ms < 0) return undefined;
  return ms;
}

function usdNumberToMicroUsd(value: number): number {
  if (!Number.isFinite(value)) return value;
  return Math.round(value * 1_000_000);
}

interface InternalDraftBuildOptions {
  readonly matchedClauses?: readonly MatchedClause[];
  readonly unsupportedClauses?: readonly UnsupportedClause[];
  readonly extraAdvisories?: readonly string[];
  readonly extraErrors?: readonly string[];
  readonly exactMicroUsd?: Readonly<{
    maxSpendMicroUsd?: number;
    minReserveMicroUsd?: number;
  }>;
}

function compileControlsToResult(
  controls: VisualPolicyControls,
  internal: InternalDraftBuildOptions = {},
): PolicyCompilationResult {
  const revision = controls.revision ?? DEFAULT_REVISION;
  const walletRef = controls.walletRef ?? DEFAULT_WALLET_REF;
  const advisories: string[] = [...(internal.extraAdvisories ?? [])];
  const additionalRules: AdditionalRule[] = [];

  if (controls.maxDeviationBps !== undefined && controls.maxDeviationBps !== null) {
    additionalRules.push({
      id: "R-PRICE",
      ...COMMON_RULE,
      maxDeviationBps: controls.maxDeviationBps,
    });
  }

  const maxSpendMicroUsd =
    internal.exactMicroUsd?.maxSpendMicroUsd ??
    (controls.maxSpendUsd !== undefined && controls.maxSpendUsd !== null
      ? usdNumberToMicroUsd(controls.maxSpendUsd)
      : undefined);
  if (maxSpendMicroUsd !== undefined) {
    additionalRules.push({
      id: "R-TRADE-CAP",
      ...COMMON_RULE,
      maxSpendMicroUsd,
    });
  }

  if (controls.blockMintAuthority) {
    additionalRules.push({ id: "R-MINT-AUTHORITY", ...COMMON_RULE });
  }

  if (controls.blockFreezeAuthority) {
    additionalRules.push({ id: "R-FREEZE-AUTHORITY", ...COMMON_RULE });
  }

  if (controls.blockHoneypot) {
    additionalRules.push({ id: "R-HONEYPOT", ...COMMON_RULE });
    if (!advisories.includes(SOLANA_HONEYPOT_ADVISORY)) {
      advisories.push(SOLANA_HONEYPOT_ADVISORY);
    }
  }

  if (controls.minTrustScore !== undefined && controls.minTrustScore !== null) {
    additionalRules.push({
      id: "R-TRUST",
      ...COMMON_RULE,
      minTrustScore: controls.minTrustScore,
    });
  }

  if (controls.maxTop10HolderPercentage !== undefined && controls.maxTop10HolderPercentage !== null) {
    additionalRules.push({
      id: "R-HOLDERS",
      ...COMMON_RULE,
      maxEvidenceAgeMs: HOLDERS_EVIDENCE_AGE_MS,
      maxTop10HolderPercentage: controls.maxTop10HolderPercentage,
    });
  }

  if (controls.maxDeveloperHoldingPercentage !== undefined && controls.maxDeveloperHoldingPercentage !== null) {
    additionalRules.push({
      id: "R-DEVELOPER",
      ...COMMON_RULE,
      maxDeveloperHoldingPercentage: controls.maxDeveloperHoldingPercentage,
    });
  }

  const minReserveMicroUsd =
    internal.exactMicroUsd?.minReserveMicroUsd ??
    (controls.minLiquidityUsd !== undefined && controls.minLiquidityUsd !== null
      ? usdNumberToMicroUsd(controls.minLiquidityUsd)
      : undefined);
  if (minReserveMicroUsd !== undefined) {
    additionalRules.push({
      id: "R-LIQUIDITY",
      ...COMMON_RULE,
      minReserveMicroUsd,
    });
  }

  if (controls.maxOrderBpsOfReserve !== undefined && controls.maxOrderBpsOfReserve !== null) {
    additionalRules.push({
      id: "R-SIZE",
      ...COMMON_RULE,
      maxOrderBpsOfReserve: controls.maxOrderBpsOfReserve,
    });
  }

  if (controls.minPoolAgeMs !== undefined && controls.minPoolAgeMs !== null) {
    additionalRules.push({
      id: "R-AGE",
      ...COMMON_RULE,
      subject: controls.poolAgeSubject ?? "pool",
      minAgeMs: controls.minPoolAgeMs,
    });
  }

  const normalizedVenues = controls.allowedVenues ? dedupeVenues(controls.allowedVenues) : undefined;
  const hasVenues = normalizedVenues !== undefined && normalizedVenues.length > 0;
  const hasProgramIds = controls.allowedProgramIds !== undefined && controls.allowedProgramIds !== null;
  if (hasVenues || hasProgramIds) {
    const allowedProgramIds = controls.allowedProgramIds ?? standardSolanaProgramIds;
    additionalRules.push({
      id: "R-PROGRAMS",
      ...COMMON_RULE,
      allowedProgramIds: [...allowedProgramIds],
      ...(hasVenues ? { allowedVenues: [...normalizedVenues] } : {}),
    });
  }

  if (controls.requireSimulation) {
    additionalRules.push({ id: "R-SIMULATION", ...COMMON_RULE });
  }

  const candidateDraft: DraftPolicy = {
    schemaVersion: 1,
    revision,
    scope: { mode: "synthetic", network: "solana", walletRef },
    rules: [{ id: "R-IDENTITY", ...COMMON_RULE }, ...additionalRules],
  };

  const validationErrors: string[] = [...(internal.extraErrors ?? [])];
  let reviewedDraft: DraftPolicy = candidateDraft;
  try {
    reviewedDraft = createOfflinePolicyLifecycle().review(candidateDraft);
  } catch (error) {
    validationErrors.push(error instanceof Error ? error.message : String(error));
  }

  return Object.freeze({
    valid: validationErrors.length === 0,
    validationErrors: Object.freeze(validationErrors),
    draft: reviewedDraft,
    matchedClauses: Object.freeze([...(internal.matchedClauses ?? [])]),
    unsupportedClauses: Object.freeze([...(internal.unsupportedClauses ?? [])]),
    advisories: Object.freeze(advisories),
  });
}

export function buildPolicyFromVisualControls(controls: VisualPolicyControls): PolicyCompilationResult {
  return compileControlsToResult(controls);
}

function createPreset(
  id: string,
  name: string,
  description: string,
  naturalLanguageSummary: string,
  controls: VisualPolicyControls,
): PolicyPreset {
  const built = buildPolicyFromVisualControls({
    ...controls,
    revision: id,
    walletRef: controls.walletRef ?? DEFAULT_WALLET_REF,
  });
  if (!built.valid) {
    throw new TypeError(`Invalid preset "${id}": ${built.validationErrors.join("; ")}`);
  }
  return Object.freeze({
    id,
    name,
    description,
    naturalLanguageSummary,
    draft: built.draft,
    controls: Object.freeze({ ...controls, revision: id, walletRef: controls.walletRef ?? DEFAULT_WALLET_REF }),
  });
}

export const policyPresets: readonly PolicyPreset[] = Object.freeze([
  createPreset(
    "strict-treasury-v1",
    "Strict Treasury",
    "Conservative DAO and treasury guardrails: tight spend caps, deep liquidity, seasoned pools, and strict holder concentration limits.",
    "Max $10 per trade, max 2% price deviation, min $250k liquidity, pool at least 7 days old, max 1% of pool, block mint and freeze authority, min GT score 70, max 35% top 10 holders, max 2% dev holding, only Whirlpool and Raydium.",
    {
      maxSpendUsd: 10,
      maxDeviationBps: 200,
      minLiquidityUsd: 250_000,
      minPoolAgeMs: 7 * 86_400_000,
      maxOrderBpsOfReserve: 100,
      blockMintAuthority: true,
      blockFreezeAuthority: true,
      minTrustScore: 70,
      maxTop10HolderPercentage: 35,
      maxDeveloperHoldingPercentage: 2,
      allowedVenues: ["Whirlpool", "Raydium"],
    },
  ),
  createPreset(
    "balanced-trader-v1",
    "Balanced Trader",
    "Everyday Solana trading limits balancing access to liquid pools with anti-spoof, authority, and slippage protections.",
    "Max $50 per trade, max 5% price deviation, min $50k liquidity, pool at least 24h old, max 2% of pool, block mint and freeze authority, min GT score 55, max 50% top 10 holders, max 5% dev holding, allow Whirlpool, Raydium, Meteora, and Pump.fun.",
    {
      maxSpendUsd: 50,
      maxDeviationBps: 500,
      minLiquidityUsd: 50_000,
      minPoolAgeMs: 86_400_000,
      maxOrderBpsOfReserve: 200,
      blockMintAuthority: true,
      blockFreezeAuthority: true,
      minTrustScore: 55,
      maxTop10HolderPercentage: 50,
      maxDeveloperHoldingPercentage: 5,
      allowedVenues: ["Whirlpool", "Raydium", "Meteora", "Pump.fun"],
    },
  ),
  createPreset(
    "long-tail-scout-v1",
    "Long-Tail Scout",
    "Small-cap discovery profile for newer Solana pools with strict per-trade caps and revoked-authority requirements.",
    "Max $5 per trade, max 8% price deviation, min $10k liquidity, pool at least 1h old, max 3% of pool, block mint and freeze authority, min GT score 40, max 65% top 10 holders, max 10% dev holding, allow Whirlpool, Pump.fun, Raydium, and Meteora.",
    {
      maxSpendUsd: 5,
      maxDeviationBps: 800,
      minLiquidityUsd: 10_000,
      minPoolAgeMs: 3_600_000,
      maxOrderBpsOfReserve: 300,
      blockMintAuthority: true,
      blockFreezeAuthority: true,
      minTrustScore: 40,
      maxTop10HolderPercentage: 65,
      maxDeveloperHoldingPercentage: 10,
      allowedVenues: ["Whirlpool", "Pump.fun", "Raydium", "Meteora"],
    },
  ),
  createPreset(
    "agent-demo-v1",
    "Firewall Demo Policy",
    "Matches the recorded CoinGecko Pro and Jupiter V2 demonstration thresholds (equivalent to provider-demo-v3).",
    "Max $2 per trade, max 5% price deviation, min $50k liquidity, pool at least 24h old, block mint and freeze authority, min GT score 50, max 50% top 10 holders, max 5% dev holding, only Whirlpool and Pump.fun.",
    {
      maxSpendUsd: 2,
      maxDeviationBps: 500,
      minLiquidityUsd: 50_000,
      minPoolAgeMs: 86_400_000,
      blockMintAuthority: true,
      blockFreezeAuthority: true,
      minTrustScore: 50,
      maxTop10HolderPercentage: 50,
      maxDeveloperHoldingPercentage: 5,
      allowedVenues: ["Whirlpool", "Pump.fun"],
    },
  ),
]);

export function getPolicyPreset(id: string): PolicyPreset | undefined {
  return policyPresets.find((preset) => preset.id === id);
}

// --- Clause splitting helpers ---

const VENUE_CLAUSE_PREFIX = /^(?:only(?:\s+allow|\s+use)?|allow(?:ed)?|use\s+only|venues?|dex(?:es)?|allowed\s+venues?|permitted\s+venues?)\b/i;

function isPureVenueListFragment(fragment: string): boolean {
  const cleaned = fragment.trim().replace(/^(?:and|&|or)\s+/i, "").trim();
  if (!cleaned) return false;
  const parts = cleaned.split(/\s*(?:,|\/|\band\b|&)\s*/i).map((p) => p.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((part) => isKnownVenueName(part));
}

function protectDotsAndThousands(text: string): string {
  // Protect Pump.fun dot, decimal dots, and thousands commas with placeholders before splitting
  return text
    .replace(/pump\.fun/gi, (match) => match.replace(".", "__PUMP_DOT__"))
    .replace(/(?<=\d)\.(?=\d)/g, "__DEC_DOT__")
    .replace(/(?<=\d),(?=\d{3}(?!\d))/g, "__THOUSANDS_COMMA__");
}

function restorePlaceholders(text: string): string {
  return text
    .replace(/__PUMP_DOT__/g, ".")
    .replace(/__DEC_DOT__/g, ".")
    .replace(/__THOUSANDS_COMMA__/g, ",");
}

function splitAndSegments(segment: string): string[] {
  const parts = segment.split(/\s+(?:and|&)\s+/i).map((part) => part.trim()).filter(Boolean);
  if (parts.length <= 1) return parts;

  const merged: string[] = [];
  for (const part of parts) {
    const prev = merged[merged.length - 1];
    if (prev !== undefined) {
      // Keep "mint and freeze authority" / "freeze and mint authority" together
      const isAuthorityContinuation =
        (/\bmint\b/i.test(prev) && /\bfreeze\b/i.test(part) && !/\b(?:liquidity|reserve|price|slippage|score|holder|dev|pool|trade|cap|spend|honeypot)\b/i.test(part)) ||
        (/\bfreeze\b/i.test(prev) && /\bmint\b/i.test(part) && !/\b(?:liquidity|reserve|price|slippage|score|holder|dev|pool|trade|cap|spend|honeypot)\b/i.test(part));

      // Keep "only Whirlpool and Pump.fun" together while allowing "only Whirlpool and Pump.fun and max $50 per trade" to split
      const isVenueContinuation = VENUE_CLAUSE_PREFIX.test(prev) && isPureVenueListFragment(part);

      if (isAuthorityContinuation || isVenueContinuation) {
        merged[merged.length - 1] = `${prev} and ${part}`;
        continue;
      }
    }
    merged.push(part);
  }
  return merged;
}

function splitPolicyClauses(input: string): string[] {
  const protectedInput = protectDotsAndThousands(input);
  const rawSegments = protectedInput
    .split(/[\r\n;]+/)
    .flatMap((line) => line.split(/\.(?:\s+|$)/))
    .flatMap((sentence) => sentence.split(","))
    .map((part) => restorePlaceholders(part).trim())
    .filter(Boolean);

  // Re-attach comma-separated venue continuations (e.g. "allow Raydium, Whirlpool, Meteora")
  const recombined: string[] = [];
  for (const segment of rawSegments) {
    const prev = recombined[recombined.length - 1];
    if (prev !== undefined && VENUE_CLAUSE_PREFIX.test(prev) && isPureVenueListFragment(segment)) {
      recombined[recombined.length - 1] = `${prev}, ${segment}`;
      continue;
    }
    recombined.push(segment);
  }

  return recombined
    .flatMap((segment) => splitAndSegments(segment))
    .map((clause) => clause.replace(/^[•*-]\s*/, "").replace(/\.+$/, "").trim())
    .filter(Boolean);
}

// --- Individual clause parsers ---

const TIME_WINDOW_SPEND = /\b(?:daily|weekly|monthly|hourly|per\s+day|per\s+week|per\s+month|per\s+hour)\b/i;

function parseLiquidityClause(clause: string): { microUsd: number; summary: string } | undefined {
  if (!/\b(?:liquidity|reserve|reserves|tvl)\b/i.test(clause)) return undefined;
  const match =
    clause.match(/\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k|m|b|million|billion)?\b/i) ??
    clause.match(/(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k|m|b|million|billion)?\s*(?:usd|usdc|dollars?)\b/i);
  if (!match) return undefined;
  const microUsd = parseUsdToMicroUsd(match[1], match[2]);
  if (microUsd === undefined) return undefined;
  return { microUsd, summary: `Minimum pool reserve ${(microUsd / 1_000_000).toLocaleString("en-US")} USD` };
}

function parseTradeCapClause(clause: string): { microUsd: number; summary: string } | undefined {
  if (TIME_WINDOW_SPEND.test(clause)) return undefined;
  if (/\b(?:liquidity|reserve|reserves|tvl)\b/i.test(clause)) return undefined;
  if (!/\b(?:max|cap|spend|trade|swap|order|no\s+more\s+than|never\s+spend|limit|under|below)\b|<=|≤/i.test(clause)) {
    return undefined;
  }
  const match =
    clause.match(/\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k|m|b|million|billion)?\b/i) ??
    clause.match(/(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k|m|b|million|billion)?\s*(?:usd|usdc|dollars?)\b/i);
  if (!match) return undefined;
  const microUsd = parseUsdToMicroUsd(match[1], match[2]);
  if (microUsd === undefined) return undefined;
  return { microUsd, summary: `Maximum spend ${(microUsd / 1_000_000).toLocaleString("en-US")} USD per trade` };
}

function parsePriceClause(clause: string): { maxDeviationBps: number; summary: string } | undefined {
  if (!/\b(?:price\s+(?:deviation|gap|diff(?:erence)?|impact)|slippage|deviation)\b/i.test(clause)) {
    return undefined;
  }
  const match = clause.match(/(\d+(?:\.\d+)?)\s*(%|(?:pct|percent|bps|bp|basis\s+points?)\b)/i);
  if (!match) return undefined;
  const maxDeviationBps = parsePercentOrBpsToBps(match[1], match[2]);
  if (maxDeviationBps === undefined) return undefined;
  return { maxDeviationBps, summary: `Maximum price deviation ${maxDeviationBps} bps` };
}

function parseAgeClause(clause: string): { subject: "pool" | "token"; minAgeMs: number; summary: string } | undefined {
  if (!/\b(?:age|old|older|younger|created|launched)\b/i.test(clause)) return undefined;
  const match = clause.match(/(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds?|m|min|mins|minutes?|h|hr|hrs|hours?|d|days?|w|wk|wks|weeks?)\b/i);
  if (!match) return undefined;
  const minAgeMs = parseDurationToMs(match[1], match[2]);
  if (minAgeMs === undefined) return undefined;
  const subject: "pool" | "token" = /\btoken\b/i.test(clause) && !/\bpool\b/i.test(clause) ? "token" : "pool";
  return { subject, minAgeMs, summary: `Minimum ${subject} age ${minAgeMs} ms` };
}

function parseSizeClause(clause: string): { maxOrderBpsOfReserve: number; summary: string } | undefined {
  const isSizeConstraint =
    /\bof\s+(?:the\s+)?(?:pool|reserve|reserves|liquidity)\b/i.test(clause) ||
    /\b(?:order|trade|swap)\s+size\b/i.test(clause) ||
    /\b(?:max\s+size|size\s+(?:under|below|<=|≤|max))\b/i.test(clause);
  if (!isSizeConstraint) return undefined;
  const match = clause.match(/(\d+(?:\.\d+)?)\s*(%|(?:pct|percent|bps|bp|basis\s+points?)\b)/i);
  if (!match) return undefined;
  const maxOrderBpsOfReserve = parsePercentOrBpsToBps(match[1], match[2]);
  if (maxOrderBpsOfReserve === undefined) return undefined;
  return { maxOrderBpsOfReserve, summary: `Maximum order size ${maxOrderBpsOfReserve} bps of pool reserve` };
}

function parseAuthoritiesClause(clause: string): { mint: boolean; freeze: boolean } | undefined {
  if (!/\b(?:authorit(?:y|ies)|mint|freeze)\b/i.test(clause)) return undefined;
  const hasRevokeVerb = /\b(?:block|no|revoke|revoked|disallow|deny|reject|forbid|disable|require|without)\b/i.test(clause);
  if (!hasRevokeVerb) return undefined;

  const mentionsMint = /\bmint\b/i.test(clause);
  const mentionsFreeze = /\bfreeze\b/i.test(clause);
  const mentionsGenericRevokedAuthorities =
    /\b(?:revoked|active)\s+authorities\b/i.test(clause) ||
    /\bno\s+authorities\b/i.test(clause) ||
    /\bblock\s+authorities\b/i.test(clause);

  if (mentionsMint || mentionsFreeze) {
    return { mint: mentionsMint, freeze: mentionsFreeze };
  }
  if (mentionsGenericRevokedAuthorities) {
    return { mint: true, freeze: true };
  }
  return undefined;
}

function parseHoneypotClause(clause: string): boolean {
  return /\bhoneypots?\b/i.test(clause) &&
    /\b(?:block|no|disallow|deny|reject|forbid|check|enable|prevent|avoid)\b/i.test(clause);
}

function parseTrustScoreClause(clause: string): { minTrustScore: number; summary: string } | undefined {
  if (!/\b(?:gt\s+score|geckoterminal\s+score|trust\s+score|min\s+score|score\s*(?:>=|≥|at\s+least|above|over))\b/i.test(clause)) {
    return undefined;
  }
  const match = clause.match(
    /(?:score\s*(?:>=|≥|at\s+least|above|over|of|:)?\s*|(?:min(?:imum)?|at\s+least|>=|≥)\s+(?:(?:gt|geckoterminal|trust)\s+score\s*(?:of|:)?\s*)?)(-?\d+(?:\.\d+)?)/i,
  );
  if (!match) return undefined;
  const minTrustScore = parseNumberText(match[1]);
  if (minTrustScore === undefined) return undefined;
  return { minTrustScore, summary: `Minimum GeckoTerminal trust score ${minTrustScore}` };
}

function parseTop10HoldersClause(clause: string): { maxTop10HolderPercentage: number; summary: string } | undefined {
  if (!/\b(?:top[\s-]?10|holders?)\b/i.test(clause)) return undefined;
  // Avoid confusing "top 10" itself as the percentage: strip "top 10" / "top-10" before reading the percentage
  const withoutTop10 = clause.replace(/\btop[\s-]?10\b/gi, "TOP_TEN");
  const match = withoutTop10.match(/(-?\d+(?:\.\d+)?)\s*%|(?:under|below|<=|≤|max(?:imum)?|at\s+most)\s+(-?\d+(?:\.\d+)?)/i);
  if (!match) return undefined;
  const maxTop10HolderPercentage = parseNumberText(match[1] ?? match[2]);
  if (maxTop10HolderPercentage === undefined) return undefined;
  return { maxTop10HolderPercentage, summary: `Maximum top-10 holder share ${maxTop10HolderPercentage}%` };
}

function parseDeveloperHoldingClause(clause: string): { maxDeveloperHoldingPercentage: number; summary: string } | undefined {
  if (!/\b(?:dev|developer|creator)\b/i.test(clause)) return undefined;
  const match = clause.match(/(-?\d+(?:\.\d+)?)\s*%|(?:under|below|<=|≤|max(?:imum)?|at\s+most)\s+(-?\d+(?:\.\d+)?)/i);
  if (!match) return undefined;
  const maxDeveloperHoldingPercentage = parseNumberText(match[1] ?? match[2]);
  if (maxDeveloperHoldingPercentage === undefined) return undefined;
  return { maxDeveloperHoldingPercentage, summary: `Maximum developer holding ${maxDeveloperHoldingPercentage}%` };
}

function parseVenuesClause(clause: string): { allowedVenues: readonly string[]; summary: string } | undefined {
  if (!VENUE_CLAUSE_PREFIX.test(clause)) return undefined;
  const explicitVenueKeyword = /\b(?:venues?|dex(?:es)?|exchanges?|amms?|routes?)\b/i.test(clause);
  const body = clause
    .replace(/^(?:only(?:\s+allow|\s+use)?|allow(?:ed)?|use\s+only|permitted)\s+/i, "")
    .replace(/^(?:venues?|dex(?:es)?|exchanges?|amms?|routes?)\s*[:=]?\s*/i, "")
    .replace(/\s+(?:venues?|dex(?:es)?|only)\s*$/i, "")
    .trim();
  if (!body) return undefined;

  const rawItems = body
    .split(/\s*(?:,|\/|\band\b|&)\s*/i)
    .map((item) => item.trim())
    .filter(Boolean);
  if (rawItems.length === 0) return undefined;

  // Without an explicit "venues"/"dexes" keyword, require every item to be a recognized Solana venue
  if (!explicitVenueKeyword && !rawItems.every((item) => isKnownVenueName(item))) {
    return undefined;
  }

  const normalized = dedupeVenues(rawItems);
  if (normalized.length === 0 || !normalized.every((label) => isVenueLabel(label))) {
    return undefined;
  }
  return { allowedVenues: normalized, summary: `Allowed venues: ${normalized.join(", ")}` };
}

function parseSimulationClause(clause: string): boolean {
  return /\b(?:simulat(?:e|ion))\b/i.test(clause) &&
    /\b(?:require|enable|must|enforce|run|check)\b/i.test(clause);
}

function explainUnsupportedClause(clause: string): string {
  if (/\b(?:memecoin|sector|category|portfolio|allocation)\b/i.test(clause)) {
    return "Portfolio allocation and token category limits are not supported by the deterministic swap policy schema.";
  }
  if (/\b(?:stop[\s-]?loss|take[\s-]?profit|trailing\s+stop)\b/i.test(clause)) {
    return "Post-trade stop-loss and take-profit orders are not supported by pre-signing swap evaluation.";
  }
  if (TIME_WINDOW_SPEND.test(clause)) {
    return "Time-window spend caps (hourly/daily/weekly/monthly) are not supported; specify a per-trade cap instead.";
  }
  if (/\b(?:leverage|margin|short|futures|perp)\b/i.test(clause)) {
    return "Margin and derivatives constraints are out of scope for Solana spot swap evaluation.";
  }
  return "Unsupported or unrecognized policy constraint; use a supported firewall rule.";
}

export function compileNaturalLanguagePolicy(
  input: string,
  options: CompilePolicyOptions = {},
): PolicyCompilationResult {
  const extraErrors: string[] = [];
  const advisories: string[] = [];
  let baseControls: VisualPolicyControls = {};

  if (options.basePresetId !== undefined) {
    const preset = getPolicyPreset(options.basePresetId);
    if (!preset) {
      extraErrors.push(`Unknown base preset "${options.basePresetId}".`);
    } else {
      baseControls = preset.controls;
    }
  }

  const mutableControls: {
    revision?: string;
    walletRef?: string;
    maxSpendUsd?: number | null;
    maxDeviationBps?: number | null;
    minLiquidityUsd?: number | null;
    minPoolAgeMs?: number | null;
    poolAgeSubject?: "pool" | "token";
    maxOrderBpsOfReserve?: number | null;
    blockMintAuthority?: boolean;
    blockFreezeAuthority?: boolean;
    blockHoneypot?: boolean;
    minTrustScore?: number | null;
    maxTop10HolderPercentage?: number | null;
    maxDeveloperHoldingPercentage?: number | null;
    allowedVenues?: readonly string[] | null;
    allowedProgramIds?: readonly string[] | null;
    requireSimulation?: boolean;
  } = { ...baseControls };

  mutableControls.revision = options.revision ?? (options.basePresetId ? `${options.basePresetId}-custom` : DEFAULT_REVISION);
  mutableControls.walletRef = options.walletRef ?? baseControls.walletRef ?? DEFAULT_WALLET_REF;

  const exactMicroUsd: { maxSpendMicroUsd?: number; minReserveMicroUsd?: number } = {};
  const matchedClauses: MatchedClause[] = [];
  const unsupportedClauses: UnsupportedClause[] = [];
  const seenRuleIds = new Set<string>();

  const recordMatch = (clause: string, ruleId: string, summary: string) => {
    if (seenRuleIds.has(ruleId)) {
      advisories.push(`Rule ${ruleId} was specified multiple times; using the latest value (${summary}).`);
    }
    seenRuleIds.add(ruleId);
    matchedClauses.push(Object.freeze({ clause, ruleId, summary }));
  };

  for (const clause of splitPolicyClauses(input)) {
    const liquidity = parseLiquidityClause(clause);
    if (liquidity) {
      exactMicroUsd.minReserveMicroUsd = liquidity.microUsd;
      mutableControls.minLiquidityUsd = liquidity.microUsd / 1_000_000;
      recordMatch(clause, "R-LIQUIDITY", liquidity.summary);
      continue;
    }

    const tradeCap = parseTradeCapClause(clause);
    if (tradeCap) {
      exactMicroUsd.maxSpendMicroUsd = tradeCap.microUsd;
      mutableControls.maxSpendUsd = tradeCap.microUsd / 1_000_000;
      recordMatch(clause, "R-TRADE-CAP", tradeCap.summary);
      continue;
    }

    const price = parsePriceClause(clause);
    if (price) {
      mutableControls.maxDeviationBps = price.maxDeviationBps;
      recordMatch(clause, "R-PRICE", price.summary);
      continue;
    }

    const age = parseAgeClause(clause);
    if (age) {
      mutableControls.minPoolAgeMs = age.minAgeMs;
      mutableControls.poolAgeSubject = age.subject;
      recordMatch(clause, "R-AGE", age.summary);
      continue;
    }

    const size = parseSizeClause(clause);
    if (size) {
      mutableControls.maxOrderBpsOfReserve = size.maxOrderBpsOfReserve;
      recordMatch(clause, "R-SIZE", size.summary);
      continue;
    }

    const authorities = parseAuthoritiesClause(clause);
    if (authorities) {
      if (authorities.mint) {
        mutableControls.blockMintAuthority = true;
        recordMatch(clause, "R-MINT-AUTHORITY", "Require revoked mint authority");
      }
      if (authorities.freeze) {
        mutableControls.blockFreezeAuthority = true;
        recordMatch(clause, "R-FREEZE-AUTHORITY", "Require revoked freeze authority");
      }
      continue;
    }

    if (parseHoneypotClause(clause)) {
      mutableControls.blockHoneypot = true;
      recordMatch(clause, "R-HONEYPOT", "Require non-honeypot evidence");
      continue;
    }

    const trust = parseTrustScoreClause(clause);
    if (trust) {
      mutableControls.minTrustScore = trust.minTrustScore;
      recordMatch(clause, "R-TRUST", trust.summary);
      continue;
    }

    const holders = parseTop10HoldersClause(clause);
    if (holders) {
      mutableControls.maxTop10HolderPercentage = holders.maxTop10HolderPercentage;
      recordMatch(clause, "R-HOLDERS", holders.summary);
      continue;
    }

    const developer = parseDeveloperHoldingClause(clause);
    if (developer) {
      mutableControls.maxDeveloperHoldingPercentage = developer.maxDeveloperHoldingPercentage;
      recordMatch(clause, "R-DEVELOPER", developer.summary);
      continue;
    }

    const venues = parseVenuesClause(clause);
    if (venues) {
      mutableControls.allowedVenues = venues.allowedVenues;
      mutableControls.allowedProgramIds = standardSolanaProgramIds;
      recordMatch(clause, "R-PROGRAMS", venues.summary);
      continue;
    }

    if (parseSimulationClause(clause)) {
      mutableControls.requireSimulation = true;
      recordMatch(clause, "R-SIMULATION", "Require RPC transaction simulation");
      continue;
    }

    unsupportedClauses.push(Object.freeze({
      clause,
      reason: explainUnsupportedClause(clause),
    }));
  }

  return compileControlsToResult(mutableControls, {
    matchedClauses,
    unsupportedClauses,
    extraAdvisories: advisories,
    extraErrors,
    exactMicroUsd,
  });
}
