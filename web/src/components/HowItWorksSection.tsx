import { useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { CANONICAL_BONK_MINT, LOOKALIKE_BONK_MINT } from "../lib/format";
import { CopyButton } from "./CopyButton";
import { PixelIcon } from "./PixelIcon";
import IPhone17ProMax, { type DynamicIslandSize } from "./ui/apple-iphone-17-pro";
import {
  ChatTail,
  FoldedCard,
  FoldedCardBadge,
  FoldedCardBorder,
  FoldedCardDescription,
  FoldedCardFold,
  FoldedCardFooter,
  FoldedCardGrid,
  FoldedCardHeading,
  FoldedCardPreview,
  FoldedCardTitle,
} from "./ui/folded-card";

type ExampleVariant = "lookalike" | "canonical";

type MeaningRow = {
  label: string;
  status: "pass" | "fail";
  value: string;
  detail: string;
};

type PhoneMetric = {
  label: string;
  value: string;
  tone: "pass" | "fail";
};

type ExampleShowcase = {
  id: ExampleVariant;
  toggleLabel: string;
  verdict: "block" | "allow";
  verdictLabel: string;
  phonePillLabel: string;
  islandStatusLabel: string;
  islandSubLabel: string;
  tokenLine: string;
  phoneUserBubble: string;
  foldedUserBubble: string;
  foldedReplySummary: string;
  meaningHeadline: string;
  meaningRows: ReadonlyArray<MeaningRow>;
  phoneMetrics: ReadonlyArray<PhoneMetric>;
  whatToDo: string;
  mcpJson: Record<string, unknown>;
};

const EMIL_EASE = [0.23, 1, 0.32, 1] as const;

const PLAYBOOK_STEPS = [
  "CoinGecko /coins/bonk",
  "Jupiter V2 /build",
  "Ed25519 Receipt",
] as const;

const EXAMPLES: Record<ExampleVariant, ExampleShowcase> = {
  lookalike: {
    id: "lookalike",
    toggleLabel: "Look-alike BONK (Block)",
    verdict: "block",
    verdictLabel: "Block",
    phonePillLabel: "Block",
    islandStatusLabel: "Mako · Block",
    islandSubLabel: "5 policy checks failed",
    tokenLine: "Bonk · CK6J...Y3C6",
    phoneUserBubble: "Buy 0.001 SOL of BONK (CK6J...)",
    foldedUserBubble: "Buy 0.001 SOL of BONK (CK6J...Y3C6)",
    foldedReplySummary:
      "Blocked before signing: look-alike mint routes into a $1,407 pool (GT 44.16, 100% top-10).",
    meaningHeadline: "Mint mismatch and shallow pool caught before signing",
    meaningRows: [
      {
        label: "Canonical Mint",
        status: "fail",
        value: "Mismatch",
        detail: "CK6J...Y3C6 does not match CoinGecko canonical BONK (DezX...B263).",
      },
      {
        label: "Pool Liquidity & Trust",
        status: "fail",
        value: "$1,407 · GT 44.16",
        detail: "Reserve depth and trust score sit far below the $50,000 liquidity floor.",
      },
      {
        label: "Top 10 Holders",
        status: "fail",
        value: "100%",
        detail: "Top 10 wallets hold the entire supply reported by GeckoTerminal.",
      },
      {
        label: "Mint & Freeze Authority",
        status: "pass",
        value: "Revoked",
        detail: "Both onchain SPL authorities are revoked, yet liquidity and identity still fail.",
      },
    ],
    phoneMetrics: [
      { label: "Mint authority", value: "Revoked", tone: "pass" },
      { label: "Freeze authority", value: "Revoked", tone: "pass" },
      { label: "Top 10 holders", value: "100%", tone: "fail" },
      { label: "Pool liquidity", value: "$1,407", tone: "fail" },
    ],
    whatToDo:
      "Do not sign this swap. Switch to CoinGecko's canonical BONK mint (DezX...B263) before requesting a quote.",
    mcpJson: {
      playbook: "evaluate_swap_candidate",
      verdict: "block",
      policyRevision: "provider-demo-v3",
      decisionRef: "dec-bonk-lookalike",
      attestation: { algorithm: "Ed25519", signed: true },
      hardFailures: [
        { ruleId: "R-IDENTITY", observed: LOOKALIKE_BONK_MINT, expected: CANONICAL_BONK_MINT },
        { ruleId: "R-LIQUIDITY", observedUsd: 1407, minUsd: 50000 },
        { ruleId: "R-TRUST", observedScore: 44.16, minScore: 60 },
        { ruleId: "R-HOLDERS", observedTop10Pct: 100, maxPct: 50 },
      ],
      attribution: "Data provided by CoinGecko",
    },
  },
  canonical: {
    id: "canonical",
    toggleLabel: "Canonical BONK (Allow)",
    verdict: "allow",
    verdictLabel: "Allow",
    phonePillLabel: "Low risk · Allow",
    islandStatusLabel: "Mako · Allow",
    islandSubLabel: "All 11 checks verified",
    tokenLine: "Bonk · DezX...B263",
    phoneUserBubble: "Is BONK safe to buy?",
    foldedUserBubble: "Is BONK safe to buy?",
    foldedReplySummary:
      "Low risk: canonical BONK verified with $189.6k Whirlpool depth, 227d age, and 12.68 bps spread.",
    meaningHeadline: "Canonical mint, deep Whirlpool, and tight spread verified",
    meaningRows: [
      {
        label: "Canonical Mint",
        status: "pass",
        value: "DezX...B263",
        detail: "Matches CoinGecko canonical BONK with both SPL authorities revoked.",
      },
      {
        label: "Pool Liquidity & Age",
        status: "pass",
        value: "$189.6k · 227d",
        detail: "Routed through an established Whirlpool with 59.35 GT trust score.",
      },
      {
        label: "Top 10 Holders",
        status: "pass",
        value: "40.78%",
        detail: "Top-10 concentration stays within the approved policy threshold.",
      },
      {
        label: "Price Spread",
        status: "pass",
        value: "12.68 bps",
        detail: "Jupiter executable quote aligns closely with CoinGecko reference price.",
      },
    ],
    phoneMetrics: [
      { label: "Mint authority", value: "Revoked", tone: "pass" },
      { label: "Freeze authority", value: "Revoked", tone: "pass" },
      { label: "Top 10 holders", value: "40.8%", tone: "pass" },
      { label: "Pool liquidity", value: "$189.6k", tone: "pass" },
    ],
    whatToDo:
      "Safe to review for signing. Canonical mint, $189.6k pool depth, 227d Whirlpool age, and 12.68 bps spread all pass.",
    mcpJson: {
      playbook: "token_safety_check",
      verdict: "allow",
      policyRevision: "provider-demo-v3",
      decisionRef: "dec-bonk-canonical",
      attestation: { algorithm: "Ed25519", signed: true },
      summary: {
        passedRules: 11,
        failedRules: 0,
        poolReserveUsd: 189600,
        gtScore: 59.35,
        top10HoldersPct: 40.78,
        poolAgeDays: 227,
        priceSpreadBps: 12.68,
      },
      attribution: "Data provided by CoinGecko",
    },
  },
};

type HowItWorksSectionProps = {
  playbookCount: number;
  onJumpToPlaybooks: () => void;
};

export function HowItWorksSection({
  playbookCount,
  onJumpToPlaybooks,
}: HowItWorksSectionProps) {
  const [variant, setVariant] = useState<ExampleVariant>("lookalike");
  const [islandSize, setIslandSize] = useState<DynamicIslandSize>("compact");

  const active = EXAMPLES[variant];
  const json = JSON.stringify(active.mcpJson, null, 2);

  function handleToggleIsland() {
    setIslandSize((prev) => (prev === "expanded" ? "compact" : "expanded"));
  }

  return (
    <MotionConfig reducedMotion="user">
      <section id="how-it-works" className="fw-section fw-hiw">
        {/* Editorial Header Bar */}
        <div className="fw-hiw-bar">
          <div className="fw-hiw-kicker">
            <span className="fw-hiw-num fw-tabular">01</span>
            <span>How it works</span>
          </div>
          <span className="fw-hiw-example-tag">Example: BONK</span>
        </div>

        {/* Split Editorial Headline Row */}
        <div className="fw-hiw-head">
          <h2>
            Ask a question.
            <br />
            <em>Get a clear answer.</em>
          </h2>
          <div className="fw-hiw-lead">
            <p className="fw-note">
              Ask your assistant to scout a new pool, verify a token, or sanity-check a quote. Each
              research task it runs for you is a Playbook.
            </p>
            <button
              type="button"
              className="fw-text-link fw-demo-cta"
              onClick={onJumpToPlaybooks}
            >
              Explore {playbookCount} Playbooks <PixelIcon name="arrow" size={16} />
            </button>
          </div>
        </div>

        {/* Interactive 2-Column Showcase */}
        <div className="fw-hiw-stage">
          {/* Left Column: Switcher + Plain-English Breakdown + Authentic Cult-UI FoldedCard */}
          <div className="fw-hiw-left">
            <div className="fw-hiw-controls">
              <div className="fw-tabs" role="group" aria-label="Switch recorded BONK example">
                {Object.values(EXAMPLES).map((example) => (
                  <button
                    key={example.id}
                    type="button"
                    aria-pressed={variant === example.id}
                    onClick={() => setVariant(example.id)}
                  >
                    <PixelIcon
                      name={example.verdict === "block" ? "warning" : "check"}
                      size={14}
                    />
                    <span>{example.toggleLabel}</span>
                  </button>
                ))}
              </div>
              <span className="fw-attest-badge">
                <PixelIcon name="lock" size={13} />
                Ed25519 Signed
              </span>
            </div>

            {/* Plain-English "What it means" Panel */}
            <div className="fw-hiw-meaning" aria-live="polite">
              <div className="fw-hiw-meaning-head">
                <div>
                  <p className="fw-hiw-meaning-label">What it means</p>
                  <p className="fw-hiw-meaning-title">{active.meaningHeadline}</p>
                </div>
                <span className="fw-verdict-pill" data-verdict={active.verdictLabel}>
                  <PixelIcon
                    name={active.verdict === "block" ? "warning" : "check"}
                    size={13}
                  />
                  {active.verdictLabel}
                </span>
              </div>

              <AnimatePresence mode="wait">
                <motion.dl
                  key={active.id}
                  className="fw-hiw-dl"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.22, ease: EMIL_EASE }}
                >
                  {active.meaningRows.map((row) => (
                    <div key={row.label} className="fw-hiw-dl-row">
                      <dt>
                        <span>{row.label}</span>
                        <span className="fw-row-status fw-tabular" data-status={row.status}>
                          <PixelIcon name={row.status === "pass" ? "check" : "cross"} size={11} />
                          {row.value}
                        </span>
                      </dt>
                      <dd>{row.detail}</dd>
                    </div>
                  ))}
                </motion.dl>
              </AnimatePresence>
            </div>

            {/* Authentic Cult-UI FoldedCard */}
            <motion.div
              className="fw-folded-motion"
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.35, ease: EMIL_EASE }}
            >
              <FoldedCard className="w-full max-w-none mx-0 fw-folded-card">
                <FoldedCardFold />
                <FoldedCardBorder />

                <FoldedCardPreview className="fw-folded-preview">
                  <FoldedCardGrid rows={4} columns={5} />

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={active.id}
                      className="fw-folded-chat"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.24, ease: EMIL_EASE }}
                    >
                      {/* User Message Bubble (Right) */}
                      <div className="fw-chat-row fw-chat-row-user">
                        <div className="fw-chat-bubble fw-chat-bubble-user">
                          <span className="fw-chat-sender">You</span>
                          <p>{active.foldedUserBubble}</p>
                          <ChatTail
                            isLight={false}
                            side="right"
                            className="fw-chat-tail fw-chat-tail-right"
                          />
                        </div>
                      </div>

                      {/* Mako Playbook Reply Bubble (Left) */}
                      <div className="fw-chat-row fw-chat-row-mako">
                        <div className="fw-chat-bubble fw-chat-bubble-mako">
                          <div className="fw-chat-mako-head">
                            <span className="fw-chat-mako-brand">
                              <PixelIcon name="shield" size={13} />
                              Mako Playbook
                            </span>
                            <span
                              className="fw-chat-verdict-chip"
                              data-verdict={active.verdict}
                            >
                              {active.verdictLabel}
                            </span>
                          </div>

                          <div className="fw-chat-pipeline" aria-label="Playbook execution steps">
                            {PLAYBOOK_STEPS.map((step, index) => (
                              <span key={step} className="fw-chat-step-group">
                                <span className="fw-chat-step">{step}</span>
                                {index < PLAYBOOK_STEPS.length - 1 ? (
                                  <span className="fw-chat-step-arrow" aria-hidden="true">
                                    →
                                  </span>
                                ) : null}
                              </span>
                            ))}
                          </div>

                          <p className="fw-chat-mako-summary">{active.foldedReplySummary}</p>

                          <ChatTail
                            isLight={true}
                            side="left"
                            className="fw-chat-tail fw-chat-tail-left"
                          />
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </FoldedCardPreview>

                <FoldedCardFooter className="fw-folded-footer">
                  <FoldedCardHeading className="justify-between flex-wrap gap-2">
                    <FoldedCardTitle className="fw-folded-title">
                      Playbook: Pre-Trade &amp; Token Safety
                    </FoldedCardTitle>
                    <FoldedCardBadge className="fw-folded-badge">
                      100% deterministic
                    </FoldedCardBadge>
                  </FoldedCardHeading>

                  <FoldedCardDescription className="fw-folded-desc">
                    Every prompt resolves against recorded or live CoinGecko Pro and Jupiter
                    evidence, then seals the answer in an Ed25519 Decision Receipt.
                  </FoldedCardDescription>

                  <details className="fw-folded-json">
                    <summary>
                      <span className="fw-json-label">
                        <PixelIcon name="code" size={15} />
                        For developers: the same answer as JSON
                      </span>
                    </summary>
                    <div className="fw-json-bar">
                      <CopyButton text={json} label="Copy JSON" size="sm" />
                    </div>
                    <pre>{json}</pre>
                  </details>
                </FoldedCardFooter>
              </FoldedCard>
            </motion.div>
          </div>

          {/* Right Column: Authentic Cult-UI IPhone17ProMax with Mako Mobile Chat View */}
          <motion.div
            className="fw-hiw-right"
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.4, ease: EMIL_EASE }}
          >
            <div className="fw-phone-frame">
              <div className="fw-phone-scaler">
                <IPhone17ProMax
                  frameColor="graphite"
                  time="9:41"
                  batteryLevel={96}
                  signalStrength={4}
                  dynamicIslandSize={islandSize}
                  onDynamicIslandTap={handleToggleIsland}
                  className="!p-0"
                  dynamicIslandContent={
                    <div className="fw-island-pill">
                      <div className="fw-island-left">
                        <span className="fw-island-mark" data-verdict={active.verdict}>
                          <PixelIcon name="shield" size={13} />
                        </span>
                        <div className="fw-island-text">
                          <strong>{active.islandStatusLabel}</strong>
                          <span>{active.islandSubLabel}</span>
                        </div>
                      </div>
                      <span className="fw-island-badge" data-verdict={active.verdict}>
                        Ed25519
                      </span>
                    </div>
                  }
                >
                  {/* Mako Mobile Chat View inside the iPhone screen */}
                  <div className="fw-ios-app">
                    <div className="fw-ios-topbar">
                      <div className="fw-ios-brand">
                        <span className="fw-ios-brand-mark" aria-hidden="true">
                          <PixelIcon name="shield" size={12} />
                        </span>
                        <strong>Mako</strong>
                      </div>
                      <span className="fw-ios-mcp-badge">
                        <span className="fw-ios-mcp-dot" aria-hidden="true" />
                        Live MCP
                      </span>
                    </div>

                    <div className="fw-ios-stream">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={active.id}
                          className="fw-ios-thread"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.24, ease: EMIL_EASE }}
                        >
                          {/* Right-aligned dark user chat bubble */}
                          <div className="fw-ios-user-wrap">
                            <div className="fw-ios-user-bubble">{active.phoneUserBubble}</div>
                          </div>

                          {/* Left-aligned Mako Playbook Answer Card */}
                          <article className="fw-ios-card" data-verdict={active.verdict}>
                            <div className="fw-ios-card-head">
                              <div className="fw-ios-card-title-row">
                                <h3>Token Safety Check</h3>
                                <span
                                  className="fw-ios-verdict-pill"
                                  data-verdict={active.verdict}
                                >
                                  {active.phonePillLabel}
                                </span>
                              </div>
                              <p className="fw-ios-token-line fw-tabular">{active.tokenLine}</p>
                            </div>

                            <div className="fw-ios-metrics-grid">
                              {active.phoneMetrics.map((metric) => (
                                <div key={metric.label} className="fw-ios-metric">
                                  <span className="fw-ios-metric-label">{metric.label}</span>
                                  <strong
                                    className="fw-ios-metric-val fw-tabular"
                                    data-tone={metric.tone}
                                  >
                                    {metric.value}
                                  </strong>
                                </div>
                              ))}
                            </div>

                            <div className="fw-ios-guidance" data-verdict={active.verdict}>
                              <span className="fw-ios-guidance-label">What to do</span>
                              <p>{active.whatToDo}</p>
                            </div>

                            <footer className="fw-ios-card-foot">
                              <div className="fw-ios-foot-chips">
                                <span>Recorded Pro · Free</span>
                                <span>Ed25519 Signed</span>
                              </div>
                              <span className="fw-ios-foot-attr">Data by CoinGecko</span>
                            </footer>
                          </article>
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    <div className="fw-ios-composer" aria-hidden="true">
                      <span>Ask Mako to check any Solana token...</span>
                      <span className="fw-ios-send">
                        <PixelIcon name="arrow" size={12} />
                      </span>
                    </div>
                  </div>
                </IPhone17ProMax>
              </div>
              <p className="fw-phone-hint">
                Tap Dynamic Island to toggle live Mako status
              </p>
            </div>
          </motion.div>
        </div>
      </section>
    </MotionConfig>
  );
}
