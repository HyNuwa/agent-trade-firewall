import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CANONICAL_BONK_MINT, LOOKALIKE_BONK_MINT } from "../lib/format";
import type { ScenarioId, WorkspaceTab } from "../types";
import { CopyButton } from "./CopyButton";
import {
  FieldTestedBarcodeStamp,
  PixelChevrons,
  StageInkIllustration,
} from "./MakoIcons";
import type { EditorialScenarioKey } from "./SlideToVerify";

type StageIndex = 0 | 1 | 2 | 3 | 4;
type EvidenceSubTab = "rules" | "json";

type StageEntry = {
  index: StageIndex;
  code: string;
  label: string;
  headline: string;
  body: string;
  facts: ReadonlyArray<{ k: string; v: string; status?: "pass" | "fail" | "unknown" }>;
};

type InvestigationData = {
  key: EditorialScenarioKey;
  scenarioId: ScenarioId;
  tabLabel: string;
  verdict: "block" | "allow" | "escalate";
  verdictText: string;
  policyContext: string;
  decisionRef: string;
  fullDecisionRef: string;
  stages: ReadonlyArray<StageEntry>;
  rules: ReadonlyArray<{ id: string; status: "pass" | "fail" | "unknown"; note: string }>;
  mcpJson: Record<string, unknown>;
};

const EASE = [0.22, 1, 0.36, 1] as const;

const MOBILE_STAGE_LABELS: Record<StageIndex, string> = {
  0: "Request",
  1: "Evidence",
  2: "Checks",
  3: "Decision",
  4: "Receipt",
};

const INVESTIGATIONS: Record<EditorialScenarioKey, InvestigationData> = {
  lookalike: {
    key: "lookalike",
    scenarioId: "lookalike",
    tabLabel: "Counterfeit BONK",
    verdict: "block",
    verdictText: "Block",
    policyContext: "Recorded demo · agent-demo-v1",
    decisionRef: "f21c8db9…486ec0",
    fullDecisionRef: "f21c8db9b032a9d528cb29772c1f660d02f1b28a3a34be583a877c9d81486ec0",
    stages: [
      {
        index: 0,
        code: "01",
        label: "Request",
        headline: "An agent asks to buy 0.001 SOL of BONK.",
        body: "The untrusted prompt supplies ticker BONK alongside mint CK6JS9…VGY3C6. Before touching a wallet, the agent submits the structured TradeIntent to Mako.",
        facts: [
          { k: "Input amount", v: "0.001 SOL ($0.06)" },
          { k: "Claimed asset", v: "BONK (coinGeckoId: bonk)" },
          { k: "Proposed mint", v: "CK6JS9…VGY3C6" },
        ],
      },
      {
        index: 1,
        code: "02",
        label: "Evidence",
        headline: "CoinGecko and Jupiter paint a conflicting picture.",
        body: "CoinGecko lists DezXAZ…pPB263 as BONK's canonical Solana mint. Meanwhile, the proposed mint routes through a shallow Pump.fun pool holding $1,407.",
        facts: [
          { k: "Canonical mint", v: "DezXAZ…pPB263" },
          { k: "Observed mint", v: "CK6JS9…VGY3C6", status: "fail" },
          { k: "Routed reserve", v: "$1,407 (min $50,000)", status: "fail" },
        ],
      },
      {
        index: 2,
        code: "03",
        label: "Evaluation",
        headline: "The token identity and pool depth both fail.",
        body: "Mako's deterministic rule engine evaluates the snapshot against the operator's approved policy. Five hard rules fail independently; missing price spread stays flagged.",
        facts: [
          { k: "R-IDENTITY", v: "Mint mismatch", status: "fail" },
          { k: "R-TRUST & R-HOLDERS", v: "GT 44.16 · Top-10 100%", status: "fail" },
          { k: "R-MINT & R-FREEZE", v: "Both authorities revoked", status: "pass" },
        ],
      },
      {
        index: 3,
        code: "04",
        label: "Decision",
        headline: "Execution blocked before touching a signer.",
        body: "Hard failures resolve to a deterministic BLOCK verdict with cited observations. The calling agent refuses execution and can requote canonical BONK instead.",
        facts: [
          { k: "Advisory verdict", v: "Block", status: "fail" },
          { k: "Evaluated checks", v: "5 failed · 6 passed (11 rules)" },
          { k: "Custody boundary", v: "Zero signing authority" },
        ],
      },
      {
        index: 4,
        code: "05",
        label: "Receipt",
        headline: "An Ed25519 receipt preserves the exact record.",
        body: "Mako hashes the canonical decision payload into decisionRef f21c8db9…486ec0 and signs the receipt so any auditor can confirm it was not altered after issuance.",
        facts: [
          { k: "Decision ref", v: "f21c8db9…486ec0" },
          { k: "Attestation", v: "Ed25519 payload integrity" },
          { k: "Provenance", v: "Recorded CoinGecko Pro + Jupiter" },
        ],
      },
    ],
    rules: [
      { id: "R-IDENTITY", status: "fail", note: "CK6J…Y3C6 ≠ DezX…B263" },
      { id: "R-LIQUIDITY", status: "fail", note: "$1,407 < $50,000 min" },
      { id: "R-TRUST", status: "fail", note: "44.16 < 60 minimum" },
      { id: "R-HOLDERS", status: "fail", note: "100% > 50% cap" },
      { id: "R-SIZE", status: "fail", note: "Pool below depth floor" },
      { id: "R-MINT-AUTHORITY", status: "pass", note: "Revoked" },
      { id: "R-FREEZE-AUTHORITY", status: "pass", note: "Revoked" },
      { id: "R-DEVELOPER", status: "pass", note: "Within policy threshold" },
      { id: "R-TRADE-CAP", status: "pass", note: "$0.06 / $2.00 cap" },
      { id: "R-PROGRAMS", status: "pass", note: "Allowed Jupiter programs" },
      { id: "R-PRICE", status: "unknown", note: "No CoinGecko ref for spoof mint" },
    ],
    mcpJson: {
      playbook: "evaluate",
      mode: "recorded",
      verdict: "block",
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
  healthy: {
    key: "healthy",
    scenarioId: "healthy",
    tabLabel: "Canonical BONK",
    verdict: "allow",
    verdictText: "Allow",
    policyContext: "Recorded demo · agent-demo-v1",
    decisionRef: "a690f02f…dcd49e",
    fullDecisionRef: "a690f02fa1e4c0409855045980ec82bf00438d51db50bbee69db5c218adcd49e",
    stages: [
      {
        index: 0,
        code: "01",
        label: "Request",
        headline: "An agent asks to buy 0.001 SOL of canonical BONK.",
        body: "The same 0.001 SOL size and ticker, this time targeting DezXAZ…pPB263. Mako inspects identity, market depth, price spread, and program allowlist.",
        facts: [
          { k: "Input amount", v: "0.001 SOL ($0.06)" },
          { k: "Claimed asset", v: "BONK (coinGeckoId: bonk)" },
          { k: "Proposed mint", v: "DezXAZ…pPB263" },
        ],
      },
      {
        index: 1,
        code: "02",
        label: "Evidence",
        headline: "Deep Whirlpool liquidity and tight quote alignment.",
        body: "CoinGecko confirms DezXAZ…pPB263 as canonical BONK. Jupiter Swap V2 routes through a 227-day Orca Whirlpool with $189,574 reserve and 12.68 bps spread.",
        facts: [
          { k: "Canonical mint", v: "Matches DezX…B263", status: "pass" },
          { k: "Pool reserve & age", v: "$189,574 · 227d", status: "pass" },
          { k: "Quote spread", v: "12.68 bps (max 500)", status: "pass" },
        ],
      },
      {
        index: 2,
        code: "03",
        label: "Evaluation",
        headline: "Every active policy threshold is satisfied.",
        body: "All eleven evaluated rules clear cleanly with zero missing evidence: revoked authorities, 40.78% top-10 concentration, GT score 59.35, and allowed Whirlpool programs.",
        facts: [
          { k: "Trust & holders", v: "GT 59.35 · Top-10 40.78%", status: "pass" },
          { k: "SPL authorities", v: "Mint & freeze revoked", status: "pass" },
          { k: "Spend & programs", v: "$0.06 cap · Whirlpool", status: "pass" },
        ],
      },
      {
        index: 3,
        code: "04",
        label: "Decision",
        headline: "Recorded trade satisfies configured rules.",
        body: "Mako returns ALLOW so the calling agent may proceed to its own signer. Passing policy thresholds confirms configured checks were met — not future price safety.",
        facts: [
          { k: "Advisory verdict", v: "Allow", status: "pass" },
          { k: "Evaluated checks", v: "11 passed · 0 failed" },
          { k: "Epistemic scope", v: "Policy pass ≠ guarantee" },
        ],
      },
      {
        index: 4,
        code: "05",
        label: "Receipt",
        headline: "Signed record of every observation that cleared.",
        body: "The full decision payload hashes to a690f02f…dcd49e and carries Mako's Ed25519 attestation so operators can audit why the swap was permitted.",
        facts: [
          { k: "Decision ref", v: "a690f02f…dcd49e" },
          { k: "Attestation", v: "Ed25519 payload integrity" },
          { k: "Provenance", v: "Recorded CoinGecko Pro + Jupiter" },
        ],
      },
    ],
    rules: [
      { id: "R-IDENTITY", status: "pass", note: "Matches DezX…B263" },
      { id: "R-LIQUIDITY", status: "pass", note: "$189,574 ≥ $50,000" },
      { id: "R-AGE", status: "pass", note: "227 days ≥ 24h" },
      { id: "R-PRICE", status: "pass", note: "12.68 bps ≤ 500 bps" },
      { id: "R-TRUST", status: "pass", note: "59.35 within policy" },
      { id: "R-HOLDERS", status: "pass", note: "40.78% ≤ 50% cap" },
      { id: "R-MINT-AUTHORITY", status: "pass", note: "Revoked" },
      { id: "R-FREEZE-AUTHORITY", status: "pass", note: "Revoked" },
      { id: "R-DEVELOPER", status: "pass", note: "Within policy limit" },
      { id: "R-TRADE-CAP", status: "pass", note: "$0.06 / $2.00 cap" },
      { id: "R-PROGRAMS", status: "pass", note: "Allowed Whirlpool route" },
    ],
    mcpJson: {
      playbook: "evaluate",
      mode: "recorded",
      verdict: "allow",
      decisionRef: "a690f02fa1e4c0409855045980ec82bf00438d51db50bbee69db5c218adcd49e",
      attestation: { algorithm: "Ed25519", scope: "decision-payload-integrity" },
      summary: {
        passedRules: 11,
        poolReserveUsd: 189573.52,
        poolAgeDays: 227,
        priceSpreadBps: 12.68,
        gtScore: 59.35,
        top10HoldersPct: 40.78,
      },
      attribution: "Data provided by CoinGecko",
    },
  },
  unindexed: {
    key: "unindexed",
    scenarioId: "unindexed",
    tabLabel: "Unindexed pool",
    verdict: "escalate",
    verdictText: "Escalate",
    policyContext: "Recorded contrast policy · missing evidence demo",
    decisionRef: "ac70b8ca…2c4c59",
    fullDecisionRef: "ac70b8ca1e55762f10f9c7f1768f7706d3b338a3d6818f3bc0710102c02c4c59",
    stages: [
      {
        index: 0,
        code: "01",
        label: "Request",
        headline: "A canonical mint routed through an unindexed venue.",
        body: "Unlike the counterfeit case, the mint itself is canonical BONK — but this contrast policy routes through a Jupiter Scorch pool absent from CoinGecko's index.",
        facts: [
          { k: "Input amount", v: "0.001 SOL ($0.06)" },
          { k: "Proposed mint", v: "DezXAZ…pPB263 (canonical)" },
          { k: "Routed venue", v: "Jupiter AMM → Scorch pool" },
        ],
      },
      {
        index: 1,
        code: "02",
        label: "Evidence",
        headline: "Required pool reserve and age are unavailable.",
        body: "CoinGecko returns token identity and holder data cleanly, but pools/multi has no indexed record for the routed Scorch pool address EcARjm…ZTv3.",
        facts: [
          { k: "Token identity", v: "Matches DezX…B263", status: "pass" },
          { k: "Pool reserve", v: "Unavailable from CoinGecko", status: "unknown" },
          { k: "Pool age", v: "Unavailable from CoinGecko", status: "unknown" },
        ],
      },
      {
        index: 2,
        code: "03",
        label: "Evaluation",
        headline: "Missing evidence cannot pass silently.",
        body: "Nine rules pass, zero hard failures trigger, and two required pool checks resolve to UNKNOWN. Under Mako's invariant, unknown is never treated as safe.",
        facts: [
          { k: "R-LIQUIDITY", v: "Unknown (unindexed pool)", status: "unknown" },
          { k: "R-AGE", v: "Unknown (unindexed pool)", status: "unknown" },
          { k: "Other rules", v: "9 passed · 0 failed", status: "pass" },
        ],
      },
      {
        index: 3,
        code: "04",
        label: "Decision",
        headline: "Escalated for explicit human review.",
        body: "Because required evidence is absent, Mako returns ESCALATE instead of guessing. In live opted-in mode, escalations can draft a memo-only Squads v4 proposal on devnet.",
        facts: [
          { k: "Advisory verdict", v: "Escalate", status: "unknown" },
          { k: "Evaluated checks", v: "9 passed · 2 unknown" },
          { k: "Escalation path", v: "Human review (optional devnet Squads)" },
        ],
      },
      {
        index: 4,
        code: "05",
        label: "Receipt",
        headline: "The exact missing fields are recorded and attested.",
        body: "Decision ref ac70b8ca…2c4c59 preserves both the passing checks and the exact reason pool evidence was unavailable.",
        facts: [
          { k: "Decision ref", v: "ac70b8ca…2c4c59" },
          { k: "Attestation", v: "Ed25519 payload integrity" },
          { k: "Provenance", v: "Recorded contrast policy" },
        ],
      },
    ],
    rules: [
      { id: "R-IDENTITY", status: "pass", note: "Matches DezX…B263" },
      { id: "R-LIQUIDITY", status: "unknown", note: "Pool EcAR…ZTv3 not indexed" },
      { id: "R-AGE", status: "unknown", note: "Pool creation time unavailable" },
      { id: "R-PRICE", status: "pass", note: "Within deviation bound" },
      { id: "R-TRUST", status: "pass", note: "GT score 59.35" },
      { id: "R-HOLDERS", status: "pass", note: "Top-10 share 40.78%" },
      { id: "R-MINT-AUTHORITY", status: "pass", note: "Revoked" },
      { id: "R-FREEZE-AUTHORITY", status: "pass", note: "Revoked" },
      { id: "R-DEVELOPER", status: "pass", note: "Within policy limit" },
      { id: "R-TRADE-CAP", status: "pass", note: "$0.06 / $2.00 cap" },
      { id: "R-PROGRAMS", status: "pass", note: "Allowed programs" },
    ],
    mcpJson: {
      playbook: "evaluate",
      mode: "recorded",
      verdict: "escalate",
      policyContext: "contrast-unindexed-pool",
      decisionRef: "ac70b8ca1e55762f10f9c7f1768f7706d3b338a3d6818f3bc0710102c02c4c59",
      attestation: { algorithm: "Ed25519", scope: "decision-payload-integrity" },
      unknownRules: ["R-LIQUIDITY", "R-AGE"],
      attribution: "Data provided by CoinGecko",
    },
  },
};

type EditorialInvestigationProps = {
  activeKey: EditorialScenarioKey;
  onSelectScenario: (key: EditorialScenarioKey) => void;
  onOpenWorkbench: (tab?: WorkspaceTab, scenarioId?: ScenarioId) => void;
};

export function EditorialInvestigation({
  activeKey,
  onSelectScenario,
  onOpenWorkbench,
}: EditorialInvestigationProps) {
  const reduced = useReducedMotion();
  const [stageIndex, setStageIndex] = useState<StageIndex>(2);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [subTab, setSubTab] = useState<EvidenceSubTab>("rules");

  const data = INVESTIGATIONS[activeKey];
  const stage = data.stages[stageIndex];
  const jsonText = JSON.stringify(data.mcpJson, null, 2);

  const primaryVerdictSticker =
    data.verdict === "allow"
      ? {
          src: "/mako/stickers/verdict-allow.webp",
          alt: "Allow #2524 certified verified seal",
        }
      : data.verdict === "escalate"
        ? {
            src: "/mako/stickers/verdict-escalate.webp",
            alt: "Escalate #1221 policy review sticker",
          }
        : {
            src: "/mako/stickers/verdict-block.webp",
            alt: "Block #5276 Mako inspection sticker",
          };

  return (
    <section id="how-it-works" className="cl-s01-section">
      {/* Electric Cobalt Banner + Halftone Dot Gradient Strip (Mockup 2) */}
      <div className="cl-cobalt-banner" aria-hidden="true">
        <div className="cl-cobalt-banner-inner">
          <div className="cl-cobalt-status-group">
            <div className="cl-cobalt-kv">
              <span>STATUS:</span>
              <span>ACTIVE INVESTIGATION</span>
            </div>
            <div className="cl-cobalt-divider" />
            <div className="cl-cobalt-kv">
              <span>VERSION:</span>
              <span>V 1.3</span>
            </div>
          </div>
          <div className="cl-cobalt-right">
            <span>2149821-883</span>
            <span className="cl-cobalt-arrows">&gt;&gt;&gt; &gt;&gt;&gt; &gt;&gt;&gt;</span>
          </div>
        </div>
        <div className="cl-cobalt-halftone-edge" />
      </div>

      <div className="ed-container cl-s01-body">
        <div className="ed-section-rule-bar">
          <span className="ed-mono-meta">01 / How it works</span>
          <span className="ed-mono-meta">{data.policyContext}</span>
        </div>

        <div className="cl-s01-header">
          <h2 className="ed-h2">
            <span className="cl-h2-line">
              The same ticker.
              <PixelChevrons count={3} pixel={4} color="#141513" className="cl-h2-chevrons" />
            </span>
            <span>Two different trades.</span>
          </h2>
          <p className="ed-lead">
            A counterfeit token can share a name with the real one, or route through an unindexed
            pool. Follow a recorded investigation to see what your agent uncovers before signing.
          </p>
          <FieldTestedBarcodeStamp />
        </div>

        {/* Scenario Switcher + Overlapping Sticker Cluster */}
        <div className="ed-inv-bar">
          <div className="ed-pill-group" role="group" aria-label="Switch recorded investigation">
            {(Object.values(INVESTIGATIONS) as InvestigationData[]).map((item) => (
              <button
                key={item.key}
                type="button"
                className="ed-pill-tab"
                aria-pressed={activeKey === item.key}
                onClick={() => onSelectScenario(item.key)}
              >
                {item.tabLabel}
              </button>
            ))}
          </div>

          <div className="ed-inv-meta-right">
            <div className="cl-inv-sticker-cluster" aria-hidden="true">
              <img
                src={primaryVerdictSticker.src}
                alt={primaryVerdictSticker.alt}
                className="cl-inv-sticker-main"
                loading="eager"
                decoding="sync"
              />
              {data.verdict === "block" && (
                <img
                  src="/mako/stickers/liquidity-fresh-depth.webp"
                  alt=""
                  className="cl-inv-sticker-secondary"
                  loading="eager"
                  decoding="sync"
                />
              )}
            </div>
            <span className="ed-verdict-pill cl-mobile-verdict-only" data-verdict={data.verdict}>
              {data.verdictText}
            </span>
            <span className="ed-mono-meta ed-tabular">{data.decisionRef}</span>
          </div>
        </div>

        {/* Grounded Architectural Sheet — 28 / 72 Split with Halftone Rail */}
        <div className="ed-inv-sheet">
          <div className="ed-inv-rail" role="tablist" aria-label="Investigation stages">
            {data.stages.map((s) => {
              const isSelected = stageIndex === s.index;
              return (
                <button
                  key={s.code}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={`Stage ${s.code}: ${s.label}`}
                  className="ed-stage-btn"
                  onClick={() => setStageIndex(s.index)}
                >
                  <span className="ed-stage-left">
                    <span className="ed-stage-code ed-tabular">{s.code}</span>
                    <span className="ed-stage-name">{s.label}</span>
                  </span>
                  {isSelected && (
                    <span className="ed-stage-active-chevrons" aria-hidden="true">
                      <PixelChevrons count={3} pixel={2} color="#141513" />
                    </span>
                  )}
                  <span className="ed-stage-short" aria-hidden="true">
                    {MOBILE_STAGE_LABELS[s.index]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right 70%: Single Strict Left Rail + Top-Right Ink Illustration */}
          <div className="ed-inv-stage">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${activeKey}-${stage.code}`}
                initial={reduced ? { opacity: 1 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 1 } : { opacity: 0 }}
                transition={{ duration: reduced ? 0 : 0.18, ease: EASE }}
              >
                <div className="ed-stage-header-row">
                  <div className="ed-stage-intro">
                    <span className="ed-mono-meta">
                      Stage {stage.code} of 05 · {stage.label}
                    </span>
                    <h3 className="ed-stage-h3">{stage.headline}</h3>
                    <p className="ed-stage-body">{stage.body}</p>
                  </div>
                  <div className="ed-stage-ink-wrap" aria-hidden="true">
                    <StageInkIllustration stage={stage.index} verdict={data.verdict} />
                  </div>
                </div>

                {/* Constrained 2-Column Fact Ledger (Single-Fixation Scan Measure) */}
                <dl className="ed-fact-list">
                  {stage.facts.map((fact) => (
                    <div key={fact.k} className="ed-fact-row">
                      <dt>{fact.k}</dt>
                      <dd className="ed-tabular" data-status={fact.status}>
                        {fact.v}
                      </dd>
                    </div>
                  ))}
                </dl>
              </motion.div>
            </AnimatePresence>

            {/* Stage Navigation + Technical Disclosure Toggle */}
            <div className="ed-stage-controls">
              <div className="ed-stage-pager">
                <button
                  type="button"
                  className="ed-ghost-pill"
                  disabled={stageIndex === 0}
                  onClick={() => setStageIndex((i) => Math.max(0, i - 1) as StageIndex)}
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  className="ed-ghost-pill"
                  disabled={stageIndex === 4}
                  onClick={() => setStageIndex((i) => Math.min(4, i + 1) as StageIndex)}
                >
                  Next →
                </button>
              </div>

              <div className="ed-stage-actions">
                <button
                  type="button"
                  className="ed-text-action"
                  aria-expanded={drawerOpen}
                  onClick={() => setDrawerOpen((v) => !v)}
                >
                  {drawerOpen ? "Hide technical evidence" : "Inspect technical evidence (11 checks)"}
                </button>
                <button
                  type="button"
                  className="ed-secondary-pill"
                  onClick={() => onOpenWorkbench("firewall", data.scenarioId)}
                >
                  Open in Workbench ↗
                </button>
              </div>
            </div>

            {drawerOpen && (
              <div className="ed-tech-drawer">
                <div className="ed-tech-head">
                  <div className="ed-tech-tabs" role="tablist" aria-label="Technical payload view">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={subTab === "rules"}
                      onClick={() => setSubTab("rules")}
                    >
                      Rule trace ({data.rules.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={subTab === "json"}
                      onClick={() => setSubTab("json")}
                    >
                      Raw MCP JSON
                    </button>
                  </div>

                  <div className="ed-tech-links">
                    {subTab === "json" && (
                      <CopyButton
                        text={jsonText}
                        label="Copy JSON"
                        size="sm"
                        className="ed-copy-inline"
                      />
                    )}
                    <button
                      type="button"
                      className="ed-text-action"
                      onClick={() => onOpenWorkbench("verify", data.scenarioId)}
                    >
                      Verify receipt ↗
                    </button>
                  </div>
                </div>

                {subTab === "rules" ? (
                  <div className="ed-rules-grid">
                    {data.rules.map((r) => (
                      <div key={r.id} className="ed-rule-row">
                        <code className="ed-rule-id">{r.id}</code>
                        <span className="ed-rule-note">{r.note}</span>
                        <span className="ed-rule-state" data-status={r.status}>
                          {r.status}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <pre className="ed-json-block">
                    <code>{jsonText}</code>
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
