import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ScenarioId, WorkspaceTab } from "../types";
import { PixelIcon } from "./PixelIcon";

export type InstrumentScenarioKey = "lookalike" | "canonical" | "unindexed";

type EvidenceStatus = "fail" | "pass" | "unknown";

type InstrumentEvidenceRow = {
  check: string;
  source: string;
  observed: string;
  status: EvidenceStatus;
};

type SpectrumCounts = {
  fail: number;
  unknown: number;
  pass: number;
  caption: string;
};

type InstrumentScenario = {
  key: InstrumentScenarioKey;
  tabLabel: string;
  scenarioId: ScenarioId;
  spectrum: SpectrumCounts;
  inputAction: string;
  inputRef: string;
  inputTag: string;
  evidence: ReadonlyArray<InstrumentEvidenceRow>;
  decisionTone: "block" | "allow" | "escalate";
  decisionTitle: string;
  decisionExplanation: string;
  receiptRef: string;
};

const INSTRUMENT_EASE = [0.23, 1, 0.32, 1] as const;

const SCENARIOS: ReadonlyArray<InstrumentScenario> = [
  {
    key: "lookalike",
    tabLabel: "BONK Spoof",
    scenarioId: "lookalike",
    spectrum: {
      fail: 10,
      unknown: 0,
      pass: 12,
      caption: "5 fail · 6 pass · 11 rules",
    },
    inputAction: "Swap 0.001 SOL → BONK",
    inputRef: "CK6JS9…VGY3C6",
    inputTag: "ID: bonk",
    evidence: [
      {
        check: "Token identity",
        source: "CoinGecko /coins/bonk",
        observed: "CK6J ≠ DezX canonical",
        status: "fail",
      },
      {
        check: "Pool reserve",
        source: "CoinGecko pools/multi",
        observed: "$1,407 (min $50,000)",
        status: "fail",
      },
      {
        check: "Trust & holders",
        source: "GeckoTerminal info",
        observed: "GT 44.16 · Top-10 100%",
        status: "fail",
      },
      {
        check: "Per-trade spend",
        source: "CoinGecko token_price",
        observed: "$0.06 / $2.00 cap",
        status: "pass",
      },
    ],
    decisionTone: "block",
    decisionTitle: "Execution blocked",
    decisionExplanation: "High-risk look-alike detected across 5 hard policy failures.",
    receiptRef: "f21c8db9…486ec0",
  },
  {
    key: "canonical",
    tabLabel: "Canonical BONK",
    scenarioId: "healthy",
    spectrum: {
      fail: 0,
      unknown: 0,
      pass: 22,
      caption: "11 pass · 0 fail · 11 rules",
    },
    inputAction: "Swap 0.001 SOL → BONK",
    inputRef: "DezXAZ…pPB263",
    inputTag: "ID: bonk",
    evidence: [
      {
        check: "Token identity",
        source: "CoinGecko /coins/bonk",
        observed: "Matches DezX…B263",
        status: "pass",
      },
      {
        check: "Pool reserve",
        source: "Whirlpool · 227d age",
        observed: "$189,574 liquidity",
        status: "pass",
      },
      {
        check: "Price spread",
        source: "Jupiter V2 vs CoinGecko",
        observed: "12.68 bps (max 500)",
        status: "pass",
      },
      {
        check: "Trust & holders",
        source: "GeckoTerminal info",
        observed: "GT 59.35 · Top-10 40.78%",
        status: "pass",
      },
    ],
    decisionTone: "allow",
    decisionTitle: "Execution allowed",
    decisionExplanation: "All 11 deterministic policy rules verified with live market evidence.",
    receiptRef: "a690f02f…dcd49e",
  },
  {
    key: "unindexed",
    tabLabel: "Unindexed Pool",
    scenarioId: "unindexed",
    spectrum: {
      fail: 0,
      unknown: 4,
      pass: 18,
      caption: "9 pass · 2 unknown · 11 rules",
    },
    inputAction: "Swap 0.001 SOL → BONK",
    inputRef: "Scorch route",
    inputTag: "Contrast policy",
    evidence: [
      {
        check: "Token identity",
        source: "CoinGecko /coins/bonk",
        observed: "Matches DezX…B263",
        status: "pass",
      },
      {
        check: "Routed pool",
        source: "Jupiter AMM → Scorch",
        observed: "Unindexed on CoinGecko",
        status: "unknown",
      },
      {
        check: "Reserve & age",
        source: "CoinGecko pools/multi",
        observed: "Unavailable (cannot pass)",
        status: "unknown",
      },
      {
        check: "Trust & holders",
        source: "GeckoTerminal info",
        observed: "GT 59.35 · Top-10 40.78%",
        status: "pass",
      },
    ],
    decisionTone: "escalate",
    decisionTitle: "Human review required",
    decisionExplanation: "Unknown pool evidence never passes automatically; escalated.",
    receiptRef: "ac70b8ca…2c4c59",
  },
];

function buildSpectrumSegments(spectrum: SpectrumCounts): EvidenceStatus[] {
  const segments: EvidenceStatus[] = [];
  for (let i = 0; i < spectrum.fail; i += 1) segments.push("fail");
  for (let i = 0; i < spectrum.unknown; i += 1) segments.push("unknown");
  for (let i = 0; i < spectrum.pass; i += 1) segments.push("pass");
  return segments;
}

function statusLabel(status: EvidenceStatus): string {
  switch (status) {
    case "fail":
      return "FAIL";
    case "pass":
      return "PASS";
    case "unknown":
      return "UNKNOWN";
  }
}

function statusIcon(status: EvidenceStatus) {
  switch (status) {
    case "fail":
      return "cross" as const;
    case "pass":
      return "check" as const;
    case "unknown":
      return "warning" as const;
  }
}

function decisionIcon(tone: InstrumentScenario["decisionTone"]) {
  switch (tone) {
    case "block":
      return "warning" as const;
    case "allow":
      return "check" as const;
    case "escalate":
      return "zap" as const;
  }
}

type HeroIntelligenceInstrumentProps = {
  onOpenWorkbench: (tab?: WorkspaceTab, scenarioId?: ScenarioId) => void;
};

export function HeroIntelligenceInstrument({
  onOpenWorkbench,
}: HeroIntelligenceInstrumentProps) {
  const [activeKey, setActiveKey] = useState<InstrumentScenarioKey>("lookalike");
  const prefersReducedMotion = useReducedMotion();

  const active = SCENARIOS.find((item) => item.key === activeKey) ?? SCENARIOS[0];
  const spectrumSegments = buildSpectrumSegments(active.spectrum);

  return (
    <aside
      className="mako-instrument"
      aria-label="Analytical pre-trade intelligence instrument"
    >
      {/* Header Rail */}
      <div className="mako-inst-header">
        <div className="mako-inst-title-group">
          <span className="mako-inst-kicker">PRE-TRADE INSTRUMENT</span>
          <span className="mako-inst-meta">COINGECKO PRO · JUPITER V2</span>
        </div>

        <div
          className="mako-inst-switcher"
          role="group"
          aria-label="Select pre-trade scenario"
        >
          {SCENARIOS.map((item) => (
            <button
              key={item.key}
              type="button"
              className="mako-inst-tab"
              aria-pressed={activeKey === item.key}
              onClick={() => setActiveKey(item.key)}
            >
              {item.tabLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Calibrated 22-Segment Rule Spectrum Strip */}
      <div className="mako-inst-spectrum" aria-label={`Policy rule telemetry: ${active.spectrum.caption}`}>
        <div className="mako-inst-spectrum-bars" aria-hidden="true">
          {spectrumSegments.map((tone, idx) => (
            <span
              key={idx}
              className="mako-inst-seg"
              data-tone={tone}
            />
          ))}
        </div>
        <span className="mako-inst-spectrum-caption fw-tabular">
          {active.spectrum.caption}
        </span>
      </div>

      {/* Stage 01 — INPUT */}
      <div className="mako-inst-stage mako-inst-input-stage">
        <span className="mako-stage-label">01 INPUT</span>
        <div className="mako-inst-input-detail">
          <span className="mako-inst-input-action">{active.inputAction}</span>
          <span className="mako-inst-sep" aria-hidden="true">·</span>
          <code className="mako-inst-input-ref">{active.inputRef}</code>
          <span className="mako-inst-input-tag">{active.inputTag}</span>
        </div>
      </div>

      {/* Stage 02 — INVESTIGATION */}
      <div className="mako-inst-stage mako-inst-investigation">
        <div className="mako-inst-stage-head">
          <span className="mako-stage-label">02 INVESTIGATION</span>
          <span className="mako-inst-stage-note">Sourced market &amp; onchain evidence</span>
        </div>

        <div className="mako-inst-evidence-wrap" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.ul
              key={active.key}
              className="mako-inst-evidence-list"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.14, ease: INSTRUMENT_EASE }}
            >
              {active.evidence.map((row, index) => (
                <motion.li
                  key={`${active.key}-${row.check}`}
                  className="mako-inst-row"
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1, y: 0 }
                      : { opacity: 0, y: 4 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.2,
                    delay: prefersReducedMotion ? 0 : index * 0.035,
                    ease: INSTRUMENT_EASE,
                  }}
                >
                  <div className="mako-inst-check-cell">
                    <span className="mako-inst-check">{row.check}</span>
                    <span className="mako-inst-source-inline">{row.source}</span>
                  </div>
                  <span className="mako-inst-source">{row.source}</span>
                  <span className="mako-inst-observed fw-tabular" data-status={row.status}>
                    {row.observed}
                  </span>
                  <span className="mako-inst-status" data-status={row.status}>
                    <PixelIcon name={statusIcon(row.status)} size={11} />
                    <span>{statusLabel(row.status)}</span>
                  </span>
                </motion.li>
              ))}
            </motion.ul>
          </AnimatePresence>
        </div>
      </div>

      {/* Stage 03 — DECISION */}
      <div className="mako-inst-stage mako-inst-decision-stage">
        <span className="mako-stage-label">03 DECISION</span>
        <div
          className="mako-inst-decision-strip"
          data-tone={active.decisionTone}
          aria-live="polite"
        >
          <span className="mako-inst-decision-icon" data-tone={active.decisionTone}>
            <PixelIcon name={decisionIcon(active.decisionTone)} size={15} />
          </span>
          <div className="mako-inst-decision-copy">
            <strong>{active.decisionTitle}</strong>
            <p>{active.decisionExplanation}</p>
          </div>
        </div>
      </div>

      {/* Stage 04 — VERIFICATION */}
      <div className="mako-inst-stage mako-inst-verification">
        <div className="mako-inst-verify-left">
          <span className="mako-stage-label">04 VERIFICATION</span>
          <div className="mako-inst-attest-line">
            <PixelIcon name="lock" size={13} className="mako-inst-lock-icon" />
            <span className="mako-inst-attest-label">Ed25519 attested receipt</span>
            <code className="mako-inst-receipt-ref fw-tabular">{active.receiptRef}</code>
          </div>
        </div>

        <div className="mako-inst-actions">
          <button
            type="button"
            className="mako-inst-btn mako-inst-btn-primary"
            onClick={() => onOpenWorkbench("firewall", active.scenarioId)}
          >
            Inspect trace <PixelIcon name="arrow" size={13} />
          </button>
          <button
            type="button"
            className="mako-inst-btn mako-inst-btn-secondary"
            onClick={() => onOpenWorkbench("verify")}
          >
            Verify receipt
          </button>
        </div>
      </div>
    </aside>
  );
}
