import { useState } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { CANONICAL_BONK_MINT, LOOKALIKE_BONK_MINT } from "../lib/format";
import type { ScenarioId, WorkspaceTab } from "../types";
import { CopyButton } from "./CopyButton";
import { PixelIcon } from "./PixelIcon";

type ExampleVariant = "lookalike" | "canonical";
type StageIndex = 0 | 1 | 2 | 3 | 4;
type InspectorTab = "stage" | "rules" | "json";

type SignalCheck = {
  check: string;
  source: string;
  observed: string;
  threshold: string;
  status: "pass" | "fail";
};

type StageDetail = {
  id: StageIndex;
  code: string;
  label: string;
  endpoint: string;
  summary: string;
  observation: string;
};

type RuleTraceItem = {
  id: string;
  name: string;
  status: "pass" | "fail" | "unknown";
  note: string;
};

type InvestigationScenario = {
  id: ExampleVariant;
  scenarioId: ScenarioId;
  toggleLabel: string;
  verdict: "block" | "allow";
  verdictLabel: string;
  decisionRef: string;
  fullDecisionRef: string;
  mintShort: string;
  summaryHeadline: string;
  advisoryAction: string;
  epistemicNote: string;
  signals: ReadonlyArray<SignalCheck>;
  stages: ReadonlyArray<StageDetail>;
  rules: ReadonlyArray<RuleTraceItem>;
  mcpJson: Record<string, unknown>;
};

const LAB_EASE = [0.23, 1, 0.32, 1] as const;

const SCENARIOS: Record<ExampleVariant, InvestigationScenario> = {
  lookalike: {
    id: "lookalike",
    scenarioId: "lookalike",
    toggleLabel: "Counterfeit BONK · Block",
    verdict: "block",
    verdictLabel: "Block",
    decisionRef: "f21c8db9…486ec0",
    fullDecisionRef: "f21c8db9b032a9d528cb29772c1f660d02f1b28a3a34be583a877c9d81486ec0",
    mintShort: "CK6JS9…VGY3C6",
    summaryHeadline: "Look-alike mint and thin pool flagged before signing",
    advisoryAction:
      "Advisory gate returns BLOCK. Calling agent refuses to sign or submit the swap and can requote CoinGecko's canonical BONK mint (DezX…B263).",
    epistemicNote:
      "Recorded CoinGecko Pro + Jupiter V2 snapshot. Mako returns a deterministic policy decision and never holds signing keys.",
    signals: [
      {
        check: "Canonical Mint",
        source: "CoinGecko /coins/bonk",
        observed: "CK6JS9…VGY3C6",
        threshold: "Must equal DezX…B263",
        status: "fail",
      },
      {
        check: "Pool Reserve",
        source: "CoinGecko pools/multi",
        observed: "$1,407",
        threshold: "Min $50,000 reserve",
        status: "fail",
      },
      {
        check: "Trust & Holders",
        source: "GeckoTerminal token info",
        observed: "GT 44.16 · Top-10 100%",
        threshold: "GT ≥ 60 · Top-10 ≤ 50%",
        status: "fail",
      },
      {
        check: "SPL Authorities",
        source: "GeckoTerminal token info",
        observed: "Mint & freeze revoked",
        threshold: "Both must be revoked",
        status: "pass",
      },
    ],
    stages: [
      {
        id: 0,
        code: "01",
        label: "Agent request",
        endpoint: "MCP tools/call · evaluate",
        summary:
          "An AI assistant receives a tip to buy 0.001 SOL of BONK using mint CK6JS9…VGY3C6 and submits the structured TradeIntent to Mako before signing.",
        observation: "input: 0.001 SOL · outputMint: CK6JS9…VGY3C6 · coinGeckoId: bonk",
      },
      {
        id: 1,
        code: "02",
        label: "Evidence collection",
        endpoint: "CoinGecko Pro + Jupiter Swap V2",
        summary:
          "Mako queries CoinGecko for BONK's canonical Solana address, token safety info, and routed pool reserves, while fetching an unsigned Jupiter V2 swap route.",
        observation: "Canonical mint DezX…B263 ≠ CK6J…Y3C6 · Pump.fun pool reserve $1,407",
      },
      {
        id: 2,
        code: "03",
        label: "Risk evaluation",
        endpoint: "Pure policy engine · 11 active rules",
        summary:
          "The deterministic rule engine evaluates the collected snapshot against the operator's approved policy without network side effects.",
        observation: "5 hard failures (R-IDENTITY, R-LIQUIDITY, R-TRUST, R-HOLDERS, R-SIZE) · 6 pass",
      },
      {
        id: 3,
        code: "04",
        label: "Policy decision",
        endpoint: "Advisory verdict · block",
        summary:
          "Because hard-failure rules triggered, Mako returns a structured BLOCK decision with every cited observation so the agent halts before touching a wallet.",
        observation: "verdict: block · 0 transactions signed or broadcast",
      },
      {
        id: 4,
        code: "05",
        label: "Attested receipt",
        endpoint: "SHA-256 digest + Ed25519 signature",
        summary:
          "Mako canonicalizes the decision payload, computes its SHA-256 decisionRef, and signs the receipt with its Ed25519 attestation key for independent audit.",
        observation: "decisionRef: f21c8db9…486ec0 (proves payload integrity, not market truth)",
      },
    ],
    rules: [
      { id: "R-IDENTITY", name: "Canonical Mint", status: "fail", note: "CK6J…Y3C6 ≠ DezX…B263" },
      { id: "R-LIQUIDITY", name: "Pool Reserve", status: "fail", note: "$1,407 < $50,000 min" },
      { id: "R-TRUST", name: "GT Trust Score", status: "fail", note: "44.16 < 60 threshold" },
      { id: "R-HOLDERS", name: "Top-10 Share", status: "fail", note: "100% > 50% cap" },
      { id: "R-SIZE", name: "Order / Pool Ratio", status: "fail", note: "Pool below depth floor" },
      { id: "R-MINT-AUTHORITY", name: "Mint Authority", status: "pass", note: "Revoked" },
      { id: "R-FREEZE-AUTHORITY", name: "Freeze Authority", status: "pass", note: "Revoked" },
      { id: "R-DEVELOPER", name: "Dev Holdings", status: "pass", note: "Within policy limit" },
      { id: "R-TRADE-CAP", name: "Per-Trade Spend", status: "pass", note: "$0.06 / $2.00 cap" },
      { id: "R-PROGRAMS", name: "Program Allowlist", status: "pass", note: "Allowed Jupiter route" },
      { id: "R-PRICE", name: "Price Spread", status: "unknown", note: "No CG ref for spoof mint" },
    ],
    mcpJson: {
      playbook: "evaluate",
      mode: "recorded",
      verdict: "block",
      policyRevision: "provider-demo-v3",
      decisionRef: "f21c8db9b032a9d528cb29772c1f660d02f1b28a3a34be583a877c9d81486ec0",
      attestation: { algorithm: "Ed25519", scope: "decision-payload-integrity" },
      hardFailures: [
        { ruleId: "R-IDENTITY", observed: LOOKALIKE_BONK_MINT, expected: CANONICAL_BONK_MINT },
        { ruleId: "R-LIQUIDITY", observedUsd: 1407.34, minUsd: 50000 },
        { ruleId: "R-TRUST", observedScore: 44.16, minScore: 60 },
        { ruleId: "R-HOLDERS", observedTop10Pct: 100, maxPct: 50 },
      ],
      attribution: "Data provided by CoinGecko",
    },
  },
  canonical: {
    id: "canonical",
    scenarioId: "healthy",
    toggleLabel: "Canonical BONK · Allow",
    verdict: "allow",
    verdictLabel: "Allow",
    decisionRef: "a690f02f…dcd49e",
    fullDecisionRef: "a690f02fa1e4c0409855045980ec82bf00438d51db50bbee69db5c218adcd49e",
    mintShort: "DezXAZ…pPB263",
    summaryHeadline: "Canonical mint, deep Whirlpool, and tight spread verified",
    advisoryAction:
      "Advisory gate returns ALLOW. All 11 active policy thresholds are satisfied at evaluation time; the calling agent may proceed to its own signing boundary.",
    epistemicNote:
      "Passing a policy check confirms configured risk rules were met — it is not investment advice or a guarantee that an asset's price cannot fall.",
    signals: [
      {
        check: "Canonical Mint",
        source: "CoinGecko /coins/bonk",
        observed: "Matches DezX…B263",
        threshold: "Must equal DezX…B263",
        status: "pass",
      },
      {
        check: "Pool Reserve & Age",
        source: "CoinGecko Whirlpool",
        observed: "$189,574 · 227d old",
        threshold: "Min $50,000 · ≥ 24h",
        status: "pass",
      },
      {
        check: "Quote Spread",
        source: "Jupiter V2 vs CoinGecko",
        observed: "12.68 bps",
        threshold: "Max 500 bps spread",
        status: "pass",
      },
      {
        check: "Trust & Holders",
        source: "GeckoTerminal token info",
        observed: "GT 59.35 · Top-10 40.78%",
        threshold: "Revoked authorities",
        status: "pass",
      },
    ],
    stages: [
      {
        id: 0,
        code: "01",
        label: "Agent request",
        endpoint: "MCP tools/call · evaluate",
        summary:
          "The agent requests a pre-trade check for swapping 0.001 SOL into canonical BONK (DezXAZ…pPB263) under the operator's approved Solana policy.",
        observation: "input: 0.001 SOL · outputMint: DezXAZ…pPB263 · coinGeckoId: bonk",
      },
      {
        id: 1,
        code: "02",
        label: "Evidence collection",
        endpoint: "CoinGecko Pro + Jupiter Swap V2",
        summary:
          "Mako confirms canonical identity on CoinGecko, reads the routed Orca Whirlpool's $189,574 depth and 227-day age, and compares the Jupiter V2 quote.",
        observation: "Whirlpool reserve $189,574 · spread 12.68 bps · authorities revoked",
      },
      {
        id: 2,
        code: "03",
        label: "Risk evaluation",
        endpoint: "Pure policy engine · 11 active rules",
        summary:
          "Every active rule evaluates deterministically against the collected snapshot with zero unavailable fields and zero hard failures.",
        observation: "11 pass · 0 fail · 0 unknown",
      },
      {
        id: 3,
        code: "04",
        label: "Policy decision",
        endpoint: "Advisory verdict · allow",
        summary:
          "Mako returns an ALLOW verdict with cited evidence. The calling agent or wallet still owns transaction signing and execution.",
        observation: "verdict: allow · thresholds met (not a guarantee of market safety)",
      },
      {
        id: 4,
        code: "05",
        label: "Attested receipt",
        endpoint: "SHA-256 digest + Ed25519 signature",
        summary:
          "The decision payload is hashed to decisionRef a690f02f…dcd49e and signed with Mako's Ed25519 attestation key so anyone can verify it was not altered.",
        observation: "decisionRef: a690f02f…dcd49e · verifiable via /api/verify-receipt",
      },
    ],
    rules: [
      { id: "R-IDENTITY", name: "Canonical Mint", status: "pass", note: "Matches DezX…B263" },
      { id: "R-LIQUIDITY", name: "Pool Reserve", status: "pass", note: "$189,574 ≥ $50,000" },
      { id: "R-AGE", name: "Pool Age", status: "pass", note: "227 days ≥ 24h" },
      { id: "R-PRICE", name: "Price Spread", status: "pass", note: "12.68 bps ≤ 500 bps" },
      { id: "R-TRUST", name: "GT Trust Score", status: "pass", note: "59.35 within policy" },
      { id: "R-HOLDERS", name: "Top-10 Share", status: "pass", note: "40.78% ≤ 50% cap" },
      { id: "R-MINT-AUTHORITY", name: "Mint Authority", status: "pass", note: "Revoked" },
      { id: "R-FREEZE-AUTHORITY", name: "Freeze Authority", status: "pass", note: "Revoked" },
      { id: "R-DEVELOPER", name: "Dev Holdings", status: "pass", note: "Within policy limit" },
      { id: "R-TRADE-CAP", name: "Per-Trade Spend", status: "pass", note: "$0.06 / $2.00 cap" },
      { id: "R-PROGRAMS", name: "Program Allowlist", status: "pass", note: "Allowed Whirlpool route" },
    ],
    mcpJson: {
      playbook: "evaluate",
      mode: "recorded",
      verdict: "allow",
      policyRevision: "provider-demo-v3",
      decisionRef: "a690f02fa1e4c0409855045980ec82bf00438d51db50bbee69db5c218adcd49e",
      attestation: { algorithm: "Ed25519", scope: "decision-payload-integrity" },
      summary: {
        passedRules: 11,
        failedRules: 0,
        poolReserveUsd: 189573.52,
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
  onOpenWorkbench: (tab?: WorkspaceTab, scenarioId?: ScenarioId) => void;
};

export function HowItWorksSection({ onOpenWorkbench }: HowItWorksSectionProps) {
  const [variant, setVariant] = useState<ExampleVariant>("lookalike");
  const [activeStage, setActiveStage] = useState<StageIndex>(2);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("stage");
  const shouldReduceMotion = useReducedMotion();

  const active = SCENARIOS[variant];
  const stage = active.stages[activeStage];
  const json = JSON.stringify(active.mcpJson, null, 2);

  return (
    <MotionConfig reducedMotion="user">
      <section id="how-it-works" className="mako-section mako-section-paper">
        <div className="mako-container">
          {/* Unified Section Header */}
          <div className="mako-section-header">
            <div className="mako-section-heading">
              <p className="mako-kicker">
                <span className="fw-tabular">01</span>
                <span>How it works</span>
              </p>
              <h2 className="mako-h2">
                One ticker. Two completely different{" "}
                <span className="mako-text-accent">risk profiles.</span>
              </h2>
            </div>
            <p className="mako-section-lead">
              Follow one pre-trade investigation from agent request to attested receipt. Switch
              between a counterfeit BONK mint and canonical BONK to compare every signal side by
              side.
            </p>
          </div>

          {/* Single Cohesive Interactive Investigation Instrument */}
          <div className="mako-inv-shell" aria-label="Interactive pre-trade investigation">
            {/* Top Bar: Scenario Switcher + Provenance */}
            <div className="mako-inv-topbar">
              <div
                className="mako-inv-switcher"
                role="group"
                aria-label="Compare recorded BONK scenarios"
              >
                {(Object.values(SCENARIOS) as InvestigationScenario[]).map((scenario) => (
                  <button
                    key={scenario.id}
                    type="button"
                    className="mako-inv-switch-btn"
                    aria-pressed={variant === scenario.id}
                    data-tone={scenario.verdict}
                    onClick={() => setVariant(scenario.id)}
                  >
                    <PixelIcon
                      name={scenario.verdict === "block" ? "warning" : "check"}
                      size={13}
                    />
                    <span>{scenario.toggleLabel}</span>
                  </button>
                ))}
              </div>

              <div className="mako-inv-provenance">
                <span className="mako-prov-badge">RECORDED COINGECKO PRO</span>
                <code className="mako-inv-mint fw-tabular">{active.mintShort}</code>
              </div>
            </div>

            {/* 5-Stage Interactive Pipeline Rail */}
            <div className="mako-pipeline" role="tablist" aria-label="Investigation sequence">
              {active.stages.map((item) => {
                const isSelected = activeStage === item.id;
                const isVerdictStage = item.id === 3;
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className="mako-pipe-step"
                    data-active={isSelected}
                    data-verdict={isVerdictStage ? active.verdict : undefined}
                    onClick={() => {
                      setActiveStage(item.id);
                      setInspectorTab("stage");
                    }}
                  >
                    <span className="mako-pipe-num fw-tabular">{item.code}</span>
                    <span className="mako-pipe-label">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Main 2-Column Investigation Canvas */}
            <div className="mako-inv-body">
              {/* Left Column: Decisive Signal Comparison + Advisory Outcome */}
              <div className="mako-inv-signals">
                <div className="mako-inv-col-head">
                  <span className="mako-mono-label">FORENSIC SIGNALS</span>
                  <span className="mako-verdict-tag" data-verdict={active.verdict}>
                    <PixelIcon
                      name={active.verdict === "block" ? "warning" : "check"}
                      size={12}
                    />
                    {active.verdict === "block" ? "BLOCK" : "ALLOW"}
                  </span>
                </div>

                <h3 className="mako-inv-summary-title">{active.summaryHeadline}</h3>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={active.id}
                    className="mako-signal-list"
                    initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18, ease: LAB_EASE }}
                  >
                    {active.signals.map((sig) => (
                      <div key={sig.check} className="mako-signal-row">
                        <div className="mako-signal-meta">
                          <span className="mako-signal-name">{sig.check}</span>
                          <span className="mako-signal-src">{sig.source}</span>
                        </div>
                        <div className="mako-signal-val">
                          <span className="mako-signal-obs fw-tabular">{sig.observed}</span>
                          <span className="mako-signal-thresh">{sig.threshold}</span>
                        </div>
                        <span className="mako-inst-status" data-status={sig.status}>
                          <PixelIcon name={sig.status === "pass" ? "check" : "cross"} size={10} />
                          {sig.status === "pass" ? "PASS" : "FAIL"}
                        </span>
                      </div>
                    ))}
                  </motion.div>
                </AnimatePresence>

                {/* Outcome & Epistemic Boundary Banner */}
                <div className="mako-inv-outcome" data-tone={active.verdict}>
                  <p className="mako-inv-outcome-action">{active.advisoryAction}</p>
                  <p className="mako-inv-outcome-note">{active.epistemicNote}</p>
                </div>
              </div>

              {/* Right Column: Progressive Disclosure Inspector */}
              <div className="mako-inv-inspector">
                <div className="mako-inspector-tabs" role="tablist" aria-label="Inspect trace details">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inspectorTab === "stage"}
                    className="mako-inspector-tab"
                    onClick={() => setInspectorTab("stage")}
                  >
                    Stage {stage.code}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inspectorTab === "rules"}
                    className="mako-inspector-tab"
                    onClick={() => setInspectorTab("rules")}
                  >
                    Rule Trace (11)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inspectorTab === "json"}
                    className="mako-inspector-tab"
                    onClick={() => setInspectorTab("json")}
                  >
                    MCP JSON &amp; Receipt
                  </button>
                </div>

                <div className="mako-inspector-panel">
                  {inspectorTab === "stage" && (
                    <div className="mako-stage-detail">
                      <div className="mako-stage-detail-top">
                        <span className="mako-stage-pill fw-tabular">
                          STEP {stage.code} / 05
                        </span>
                        <code className="mako-stage-endpoint">{stage.endpoint}</code>
                      </div>
                      <h4 className="mako-stage-heading">{stage.label}</h4>
                      <p className="mako-stage-copy">{stage.summary}</p>
                      <div className="mako-stage-obs-box">
                        <span className="mako-mono-label">RECORDED OBSERVATION</span>
                        <code className="fw-tabular">{stage.observation}</code>
                      </div>

                      <div className="mako-stage-nav">
                        <button
                          type="button"
                          className="mako-ghost-btn"
                          disabled={activeStage === 0}
                          onClick={() => setActiveStage((s) => Math.max(0, s - 1) as StageIndex)}
                        >
                          Previous step
                        </button>
                        <button
                          type="button"
                          className="mako-ghost-btn"
                          disabled={activeStage === 4}
                          onClick={() => setActiveStage((s) => Math.min(4, s + 1) as StageIndex)}
                        >
                          Next step <PixelIcon name="arrow" size={13} />
                        </button>
                      </div>
                    </div>
                  )}

                  {inspectorTab === "rules" && (
                    <div className="mako-rule-trace" aria-label="11 policy rule outcomes">
                      {active.rules.map((rule) => (
                        <div key={rule.id} className="mako-rule-trace-row">
                          <code className="mako-rule-id">{rule.id}</code>
                          <span className="mako-rule-note">{rule.note}</span>
                          <span className="mako-inst-status" data-status={rule.status}>
                            {rule.status.toUpperCase()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectorTab === "json" && (
                    <div className="mako-json-inspector">
                      <div className="mako-json-bar">
                        <span className="mako-mono-label fw-tabular">
                          REF {active.decisionRef}
                        </span>
                        <CopyButton
                          text={json}
                          label="Copy JSON"
                          size="sm"
                          className="mako-json-copy"
                        />
                      </div>
                      <pre className="mako-json-pre">
                        <code>{json}</code>
                      </pre>
                    </div>
                  )}
                </div>

                {/* Inspector Footer: Direct Workbench & Verification Actions */}
                <div className="mako-inspector-footer">
                  <div className="mako-inspector-ref">
                    <PixelIcon name="lock" size={12} className="mako-inst-lock-icon" />
                    <span className="fw-tabular">Ed25519 · {active.decisionRef}</span>
                  </div>
                  <div className="mako-inspector-actions">
                    <button
                      type="button"
                      className="mako-inst-btn mako-inst-btn-primary"
                      onClick={() => onOpenWorkbench("firewall", active.scenarioId)}
                    >
                      Open in Workbench <PixelIcon name="upRight" size={12} />
                    </button>
                    <button
                      type="button"
                      className="mako-inst-btn mako-inst-btn-secondary"
                      onClick={() => onOpenWorkbench("verify", active.scenarioId)}
                    >
                      Verify receipt
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}
