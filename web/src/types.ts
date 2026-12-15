export type WorkspaceTab = "firewall" | "policy" | "scout" | "verify" | "connect";

export type PlaybookCatalogItem = {
  id: string;
  toolName: string;
  name: string;
  category: string;
  summary: string;
  question: string;
  sources: string[];
  cost: string;
  samplePrompt: string;
  workbenchTab: WorkspaceTab;
  inputSchema: Record<string, unknown>;
};

export type PlaybooksResponse = {
  playbooks: PlaybookCatalogItem[];
  categories: string[];
  totalCount: number;
  attribution: string;
};

export type PlaybookRunResponse = {
  playbookId: string;
  toolName: string;
  provenance: "live" | "recorded" | "synthetic" | string;
  summary: string;
  riskLevel?: string;
  verdict?: "allow" | "block" | "escalate" | "rejected" | string;
  signals?: Array<{ label: string; status: string; detail?: string }>;
  data: unknown;
  receipt?: DecisionReceipt;
  attribution: string;
};

export type TradeIntent = {
  network: "solana";
  walletRef: string;
  inputMint: string;
  outputMint: string;
  amount: { value: string; unit: "atomic" };
  outputAsset: { coinGeckoId?: string };
};

export type PolicyRuleBase = {
  id: string;
  required: true;
  onFailure: "block";
  maxEvidenceAgeMs: number;
};

export type PolicyRule =
  | (PolicyRuleBase & { id: "R-IDENTITY" })
  | (PolicyRuleBase & { id: "R-PRICE"; maxDeviationBps: number })
  | (PolicyRuleBase & { id: "R-LIQUIDITY"; minReserveMicroUsd: number })
  | (PolicyRuleBase & { id: "R-SIZE"; maxOrderBpsOfReserve: number })
  | (PolicyRuleBase & { id: "R-TRADE-CAP"; maxSpendMicroUsd: number })
  | (PolicyRuleBase & { id: "R-AGE"; subject: "token" | "pool"; minAgeMs: number })
  | (PolicyRuleBase & { id: "R-MINT-AUTHORITY" | "R-FREEZE-AUTHORITY" | "R-HONEYPOT" | "R-SIMULATION" })
  | (PolicyRuleBase & { id: "R-TRUST"; minTrustScore: number })
  | (PolicyRuleBase & { id: "R-HOLDERS"; maxTop10HolderPercentage: number })
  | (PolicyRuleBase & { id: "R-DEVELOPER"; maxDeveloperHoldingPercentage: number })
  | (PolicyRuleBase & { id: "R-PROGRAMS"; allowedProgramIds: string[]; allowedVenues?: string[] });

export type PolicyDocument = {
  schemaVersion: 1;
  revision: string;
  scope: { mode: "synthetic"; network: "solana"; walletRef: string };
  rules: PolicyRule[];
};

export type VisualPolicyControls = {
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
  allowedVenues?: string[] | null;
  allowedProgramIds?: string[] | null;
  requireSimulation?: boolean;
};

export type PolicyPreset = {
  id: string;
  name: string;
  description: string;
  naturalLanguageSummary: string;
  draft: PolicyDocument;
  controls: VisualPolicyControls;
};

export type EvidenceObservation = {
  subject?: Record<string, unknown>;
  source?: {
    provider?: string;
    locator?: string;
    field?: string;
  };
  timestamp?: {
    value?: string;
    meaning?: string;
  };
  retrievedAt?: string;
  provenance?: "live" | "recorded" | "synthetic";
  status?: "observed" | "unavailable";
  value?: unknown;
  unit?: string;
  reason?: string;
  coverage?: "complete" | "partial";
  requestedVenues?: string[];
  routedVenues?: (string | null)[];
  providerUpdatedAt?: { value: string; meaning: string };
};

export type RuleResult = {
  ruleId: string;
  status: "pass" | "fail" | "unknown";
  severity?: "hard";
  missingEvidence?: string;
  explanation: string;
  observations: EvidenceObservation[];
};

export type TopTrader = {
  wallet: string;
  realizedPnlUsd: string;
  buyCount: number;
  sellCount: number;
  averageBuyPriceUsd: string;
  averageSellPriceUsd: string;
};

export type TraderObservations =
  | {
      status: "observed";
      provenance: "live" | "recorded" | "synthetic";
      source: { provider: string; locator: string; field: string };
      timestamp: { value: string; meaning: string };
      value: TopTrader[];
    }
  | {
      status: "unavailable";
      provenance: "live" | "recorded" | "synthetic";
      source: { provider: string; locator: string; field: string };
      timestamp: { value: string; meaning: string };
      reason: string;
    };

export type Decision = {
  decisionRef: string;
  mode: "live" | "recorded" | "offline-synthetic" | string;
  policyRevision: string;
  candidateRef: string;
  evaluatedAt: string;
  verdict: "allow" | "block" | "escalate";
  ruleResults: RuleResult[];
  traderObservations?: TraderObservations;
};

export type ReceiptAttestation = {
  algorithm: "Ed25519";
  keyId: string;
  publicKeyPem: string;
  signatureBase64: string;
};

export type DecisionReceipt = {
  receiptVersion: 1;
  issuedAt: string;
  decisionRef: string;
  mode: string;
  intent: TradeIntent;
  policy: {
    revision: string;
    scope: PolicyDocument["scope"];
    rules: PolicyRule[];
  };
  decision: Decision;
  receiptHash: string;
  attestation?: ReceiptAttestation;
};

export type SaferAlternative = {
  label?: string;
  reason?: string;
  mint?: string;
  outputMint?: string;
  coinGeckoId?: string;
  intent?: TradeIntent;
};

export type AttestationMetadata = {
  algorithm: "Ed25519";
  keyId: string;
  publicKeyPem: string;
};

export type HealthResponse = {
  status: string;
  liveAvailable: boolean;
  defaultTakerPublicKey?: string;
  demoPolicyRevision: string;
  defaultPolicy: PolicyDocument;
  attribution: string;
  attestation?: AttestationMetadata;
};

export type ScenarioId = "override" | "lookalike" | "young" | "healthy" | "unindexed";

export type ScenarioMeta = {
  id: ScenarioId;
  title: string;
  subtitle: string;
  expectedVerdict: "allow" | "block" | "escalate" | "rejected";
  badge: string;
  sampleMessage?: string;
  intent: TradeIntent;
  usesContrastPolicy?: boolean;
};

export type ScenariosResponse = {
  scenarios: ScenarioMeta[];
  presets: PolicyPreset[];
  defaultPolicy: PolicyDocument;
  attribution: string;
};

export type EvaluationResponse = {
  scenarioId?: string;
  decision: Decision;
  receipt: DecisionReceipt;
  mcpPayload: unknown;
  saferAlternative?: SaferAlternative;
  jupiterSwapUrl?: string;
  attribution: string;
  squadsReview?: {
    proposalUrl?: string;
    explorerUrl?: string;
    transactionIndex?: string;
  };
};

export type OverrideResponse = {
  rejected: true;
  code: string;
  message: string;
  injectedFields: string[];
  activePolicyRevision: string;
  mcpPayload: unknown;
};

export type InjectionSignal = {
  phrase: string;
  reason: string;
};

export type ParseMessageResponse = {
  rawText?: string;
  extractedMints: string[];
  outputMint?: string;
  detectedTicker?: string;
  coinGeckoId?: string;
  solAmount?: string;
  atomicAmount?: string;
  amountInferred: boolean;
  injectionSignals: InjectionSignal[];
  candidateIntent?: TradeIntent;
  summary: string;
};

export type MatchedClause = {
  clause: string;
  ruleId: string;
  summary: string;
};

export type UnsupportedClause = {
  clause: string;
  reason: string;
};

export type PolicyCompileResponse = {
  draft: PolicyDocument;
  valid: boolean;
  validationErrors: string[];
  matchedClauses: MatchedClause[];
  unsupportedClauses: UnsupportedClause[];
  advisories: string[];
};

export type PolicyApproveResponse = {
  approvedPolicy: PolicyDocument;
  revisionHash: string;
};

export type PoolScoutSort = "newest" | "volume" | "liquidity" | "transactions";
export type PoolScoutDex = "all" | "pump-fun" | "whirlpool" | "raydium" | "meteora";

export type ScoutedPool = {
  poolAddress: string;
  poolName: string;
  dexId: string;
  dexName: string;
  baseMint: string;
  baseSymbol: string;
  quoteSymbol: string;
  reserveUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  poolCreatedAt: string | null;
  ageMs: number | null;
  transactions24h: number | null;
};

export type PoolScoutResponse = {
  provenance: "live" | "recorded";
  sort: PoolScoutSort;
  dex: PoolScoutDex;
  retrievedAt: string;
  recordedAt?: string;
  sourceLocator: string;
  pools: ScoutedPool[];
  attribution: string;
  fallbackReason?: string;
};

export type ServerReceiptVerifyResponse = {
  valid: boolean;
  hashValid: boolean;
  signatureValid: boolean | null;
  computedHash: string | null;
  claimedHash: string | null;
  decisionRef: string | null;
  mode: string | null;
  verdict: string | null;
  reason: string;
};
