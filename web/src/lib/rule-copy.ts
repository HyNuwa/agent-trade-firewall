import type { Decision, EvidenceObservation, RuleResult } from "../types";

export type RuleCopyMeta = {
  question: string;
  category: string;
  passLabel: string;
  failLabel: string;
  unknownLabel: string;
};

const RULE_COPY: Record<string, RuleCopyMeta> = {
  "R-IDENTITY": {
    question: "Is this the real token?",
    category: "Canonical identity",
    passLabel: "Matches CoinGecko canonical Solana Mint",
    failLabel: "Look-alike Mint does not match CoinGecko canonical contract",
    unknownLabel: "Canonical identity could not be verified",
  },
  "R-MINT-AUTHORITY": {
    question: "Can more tokens be minted?",
    category: "Token security",
    passLabel: "Mint authority is revoked",
    failLabel: "Active mint authority detected",
    unknownLabel: "Mint authority status unavailable",
  },
  "R-FREEZE-AUTHORITY": {
    question: "Can your tokens be frozen?",
    category: "Token security",
    passLabel: "Freeze authority is revoked",
    failLabel: "Active freeze authority detected",
    unknownLabel: "Freeze authority status unavailable",
  },
  "R-HONEYPOT": {
    question: "Is this token flagged as a honeypot?",
    category: "Token security",
    passLabel: "Not flagged as a honeypot",
    failLabel: "Flagged as a honeypot",
    unknownLabel: "Honeypot status unknown on Solana",
  },
  "R-LIQUIDITY": {
    question: "Is the routed pool deep enough?",
    category: "Pool liquidity",
    passLabel: "Routed pool reserve meets policy minimum",
    failLabel: "Routed pool reserve is below policy minimum",
    unknownLabel: "Routed pool reserve could not be confirmed",
  },
  "R-AGE": {
    question: "How old is this pool?",
    category: "Pool maturity",
    passLabel: "Pool age meets policy minimum",
    failLabel: "Pool is younger than policy minimum",
    unknownLabel: "Pool creation time unavailable",
  },
  "R-SIZE": {
    question: "Is the order too large for the pool?",
    category: "Market impact",
    passLabel: "Order size within pool share limit",
    failLabel: "Order exceeds allowed share of pool reserve",
    unknownLabel: "Pool reserve share could not be computed",
  },
  "R-TRUST": {
    question: "GeckoTerminal Trust Score",
    category: "Token quality",
    passLabel: "Trust score meets policy minimum",
    failLabel: "Trust score is below policy minimum",
    unknownLabel: "GeckoTerminal trust score unavailable",
  },
  "R-HOLDERS": {
    question: "Top 10 holder concentration",
    category: "Distribution",
    passLabel: "Top 10 holder share within limit",
    failLabel: "Top 10 holder share exceeds limit",
    unknownLabel: "Holder distribution unavailable",
  },
  "R-DEVELOPER": {
    question: "Developer wallet share",
    category: "Distribution",
    passLabel: "Developer holding within limit",
    failLabel: "Developer holding exceeds limit",
    unknownLabel: "Developer holding unavailable",
  },
  "R-PRICE": {
    question: "Jupiter quote vs CoinGecko price",
    category: "Price integrity",
    passLabel: "Quote aligns with CoinGecko reference price",
    failLabel: "Quote deviates beyond allowed price gap",
    unknownLabel: "Reference price or quote unavailable",
  },
  "R-TRADE-CAP": {
    question: "Per-trade spend limit",
    category: "Spend guardrail",
    passLabel: "Swap notional is within per-trade cap",
    failLabel: "Swap notional exceeds per-trade cap",
    unknownLabel: "Swap USD value could not be determined",
  },
  "R-PROGRAMS": {
    question: "Unsigned Jupiter program allowlist",
    category: "Instruction safety",
    passLabel: "All decoded programs and venues are allowlisted",
    failLabel: "Unallowlisted program ID or venue in route",
    unknownLabel: "Unsigned Jupiter instructions unavailable",
  },
  "R-SIMULATION": {
    question: "Solana RPC transaction simulation",
    category: "Execution dry-run",
    passLabel: "Simulated balance changes match intent",
    failLabel: "Simulation failed or balance effects mismatched",
    unknownLabel: "RPC simulation evidence unavailable",
  },
};

export function getRuleCopy(ruleId: string): RuleCopyMeta {
  return (
    RULE_COPY[ruleId] ?? {
      question: ruleId,
      category: "Policy rule",
      passLabel: "Rule passed",
      failLabel: "Rule failed",
      unknownLabel: "Required evidence unavailable",
    }
  );
}

export function getRuleSummaryHeadline(result: RuleResult): string {
  const copy = getRuleCopy(result.ruleId);
  if (result.status === "pass") return copy.passLabel;
  if (result.status === "fail") return copy.failLabel;
  return copy.unknownLabel;
}

export type CrossSourceItem = {
  id: string;
  label: string;
  sources: string;
  status: "pass" | "fail" | "unknown" | "not-configured";
  detail: string;
};

export function extractCrossSourceAgreement(decision: Decision): CrossSourceItem[] {
  const find = (id: string) => decision.ruleResults.find((rule) => rule.ruleId === id);

  const identity = find("R-IDENTITY");
  const price = find("R-PRICE");
  const liquidity = find("R-LIQUIDITY");

  const mapItem = (
    id: string,
    label: string,
    sources: string,
    rule: RuleResult | undefined,
    fallback: string,
  ): CrossSourceItem => {
    if (!rule) {
      return {
        id,
        label,
        sources,
        status: "not-configured",
        detail: fallback,
      };
    }
    return {
      id,
      label,
      sources,
      status: rule.status,
      detail: getRuleSummaryHeadline(rule),
    };
  };

  return [
    mapItem(
      "identity",
      "Identity Match",
      "Swap Mint vs CoinGecko",
      identity,
      "Identity rule not present in policy",
    ),
    mapItem(
      "price",
      "Price Gap",
      "Jupiter Quote vs CoinGecko",
      price,
      "Price deviation rule not enabled in active policy",
    ),
    mapItem(
      "route",
      "Routed Pool",
      "Jupiter AMM vs CoinGecko Reserve",
      liquidity,
      "Pool reserve rule not enabled in active policy",
    ),
  ];
}

export function extractDecodedProgramIds(decision: Decision): {
  programIds: string[];
  routedVenues: string[];
  routePools: string[];
} {
  const programIds = new Set<string>();
  const routedVenues = new Set<string>();
  const routePools = new Set<string>();

  for (const rule of decision.ruleResults) {
    for (const obs of rule.observations ?? []) {
      if (obs.unit === "solana-program-ids" && Array.isArray(obs.value)) {
        for (const id of obs.value) {
          if (typeof id === "string") programIds.add(id);
        }
      }
      if (Array.isArray(obs.routedVenues)) {
        for (const venue of obs.routedVenues) {
          if (typeof venue === "string" && venue.trim()) routedVenues.add(venue);
        }
      }
      if (obs.unit === "solana-pool-addresses" && Array.isArray(obs.value)) {
        for (const addr of obs.value) {
          if (typeof addr === "string") routePools.add(addr);
        }
      }
    }
  }

  return {
    programIds: [...programIds],
    routedVenues: [...routedVenues],
    routePools: [...routePools],
  };
}

export function extractCanonicalMintFromDecision(decision: Decision): {
  mint: string;
  coinGeckoId?: string;
} | null {
  const identityRule = decision.ruleResults.find((rule) => rule.ruleId === "R-IDENTITY");
  if (!identityRule || identityRule.status !== "fail") return null;

  for (const obs of identityRule.observations as EvidenceObservation[]) {
    if (
      obs.source?.provider === "CoinGecko" &&
      obs.status === "observed" &&
      typeof obs.value === "string" &&
      obs.value.length >= 32
    ) {
      const coinGeckoId =
        typeof obs.subject?.coinGeckoId === "string" ? obs.subject.coinGeckoId : undefined;
      return { mint: obs.value, coinGeckoId };
    }
  }
  return null;
}

export function sortRuleResultsForDisplay(results: readonly RuleResult[]): RuleResult[] {
  const rank = { fail: 0, unknown: 1, pass: 2 } as const;
  return [...results].sort((a, b) => rank[a.status] - rank[b.status]);
}
