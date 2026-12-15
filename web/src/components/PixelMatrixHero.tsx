import { useMemo, useState } from "react";
import { ArrowRight, ShieldCheck, ShieldSlash, ShieldWarning } from "@phosphor-icons/react";
import type { ScenarioId } from "../types";
import { CANONICAL_BONK_MINT, LOOKALIKE_BONK_MINT, truncateAddress } from "../lib/format";

type HeroCaseId = "lookalike" | "healthy" | "unindexed";

type HeroRuleSlot = {
  ruleId: string;
  label: string;
  status: "pass" | "fail" | "unknown";
  fact: string;
};

type HeroCaseConfig = {
  id: HeroCaseId;
  tabLabel: string;
  targetTitle: string;
  mint: string;
  verdict: "block" | "allow" | "escalate";
  verdictLabel: string;
  verdictDetail: string;
  ruleSummary: string;
  metrics: ReadonlyArray<{ label: string; value: string }>;
  rules: ReadonlyArray<HeroRuleSlot>;
};

const HERO_CASES: Record<HeroCaseId, HeroCaseConfig> = {
  lookalike: {
    id: "lookalike",
    tabLabel: "BONK Spoof",
    targetTitle: "BONK look-alike spoof",
    mint: LOOKALIKE_BONK_MINT,
    verdict: "block",
    verdictLabel: "Block",
    verdictDetail: "5 hard failures",
    ruleSummary: "5 fail, 6 pass across 11 rules",
    metrics: [
      { label: "Pool liquidity", value: "$1,358" },
      { label: "GT Score", value: "44.16" },
      { label: "Top-10 holders", value: "100%" },
    ],
    rules: [
      { ruleId: "R-IDENTITY", label: "Canonical mint", status: "fail", fact: "Does not match CoinGecko bonk mint" },
      { ruleId: "R-LIQUIDITY", label: "Pool liquidity", status: "fail", fact: "$1,358 reserve below $50k floor" },
      { ruleId: "R-TRUST", label: "GT trust score", status: "fail", fact: "44.16 below 60 minimum" },
      { ruleId: "R-HOLDERS", label: "Top-10 holders", status: "fail", fact: "100% concentration exceeds 50% cap" },
      { ruleId: "R-AGE", label: "Pool age", status: "fail", fact: "Fresh pool fails maturity threshold" },
      { ruleId: "R-PRICE", label: "Price deviation", status: "pass", fact: "Within quote reference band" },
      { ruleId: "R-MINT-AUTHORITY", label: "Mint authority", status: "pass", fact: "Revoked onchain" },
      { ruleId: "R-FREEZE-AUTHORITY", label: "Freeze authority", status: "pass", fact: "Revoked onchain" },
      { ruleId: "R-SIZE", label: "Order reserve share", status: "pass", fact: "0.001 SOL trade within cap" },
      { ruleId: "R-PROGRAMS", label: "Program allowlist", status: "pass", fact: "Jupiter route programs allowlisted" },
      { ruleId: "R-SIMULATION", label: "Tx simulation", status: "pass", fact: "Unsigned swap simulates cleanly" },
    ],
  },
  healthy: {
    id: "healthy",
    tabLabel: "Canonical BONK",
    targetTitle: "Canonical BONK on Whirlpool",
    mint: CANONICAL_BONK_MINT,
    verdict: "allow",
    verdictLabel: "Allow",
    verdictDetail: "11 of 11 rules pass",
    ruleSummary: "11 pass, 0 fail across 11 rules",
    metrics: [
      { label: "Whirlpool reserve", value: "$175.8k" },
      { label: "Pool age", value: "227d" },
      { label: "Price spread", value: "12.68 bps" },
    ],
    rules: [
      { ruleId: "R-IDENTITY", label: "Canonical mint", status: "pass", fact: "Matches CoinGecko bonk mint" },
      { ruleId: "R-LIQUIDITY", label: "Pool liquidity", status: "pass", fact: "$175.8k Whirlpool reserve" },
      { ruleId: "R-TRUST", label: "GT trust score", status: "pass", fact: "High GeckoTerminal trust score" },
      { ruleId: "R-HOLDERS", label: "Top-10 holders", status: "pass", fact: "Distribution within limit" },
      { ruleId: "R-AGE", label: "Pool age", status: "pass", fact: "227 days established pool" },
      { ruleId: "R-PRICE", label: "Price deviation", status: "pass", fact: "12.68 bps vs CoinGecko reference" },
      { ruleId: "R-MINT-AUTHORITY", label: "Mint authority", status: "pass", fact: "Revoked onchain" },
      { ruleId: "R-FREEZE-AUTHORITY", label: "Freeze authority", status: "pass", fact: "Revoked onchain" },
      { ruleId: "R-SIZE", label: "Order reserve share", status: "pass", fact: "0.001 SOL minimal pool impact" },
      { ruleId: "R-PROGRAMS", label: "Program allowlist", status: "pass", fact: "Allowlisted Whirlpool instructions" },
      { ruleId: "R-SIMULATION", label: "Tx simulation", status: "pass", fact: "Unsigned swap simulates cleanly" },
    ],
  },
  unindexed: {
    id: "unindexed",
    tabLabel: "Unindexed Pool",
    targetTitle: "BONK via unindexed Scorch pool",
    mint: CANONICAL_BONK_MINT,
    verdict: "escalate",
    verdictLabel: "Escalate",
    verdictDetail: "2 unknown rules",
    ruleSummary: "2 unknown, 9 pass across 11 rules",
    metrics: [
      { label: "Pool coverage", value: "Unindexed" },
      { label: "Policy rule", value: "Unknown != safe" },
      { label: "Review", value: "Human gate" },
    ],
    rules: [
      { ruleId: "R-LIQUIDITY", label: "Pool liquidity", status: "unknown", fact: "Routed Scorch pool absent from CoinGecko" },
      { ruleId: "R-AGE", label: "Pool age", status: "unknown", fact: "Creation timestamp unavailable" },
      { ruleId: "R-IDENTITY", label: "Canonical mint", status: "pass", fact: "Canonical BONK mint verified" },
      { ruleId: "R-TRUST", label: "GT trust score", status: "pass", fact: "Token score meets floor" },
      { ruleId: "R-HOLDERS", label: "Top-10 holders", status: "pass", fact: "Holder share within limit" },
      { ruleId: "R-PRICE", label: "Price deviation", status: "pass", fact: "Quote near CoinGecko reference" },
      { ruleId: "R-MINT-AUTHORITY", label: "Mint authority", status: "pass", fact: "Revoked onchain" },
      { ruleId: "R-FREEZE-AUTHORITY", label: "Freeze authority", status: "pass", fact: "Revoked onchain" },
      { ruleId: "R-SIZE", label: "Order reserve share", status: "pass", fact: "Spend within USD cap" },
      { ruleId: "R-PROGRAMS", label: "Program allowlist", status: "pass", fact: "Jupiter instruction allowlisted" },
      { ruleId: "R-SIMULATION", label: "Tx simulation", status: "pass", fact: "Unsigned swap simulates cleanly" },
    ],
  },
};

const CASE_ORDER: ReadonlyArray<HeroCaseId> = ["lookalike", "healthy", "unindexed"];
const COLS = 20;
const ROWS = 10;

type PixelTone =
  | "idle"
  | "dim"
  | "emerald-1"
  | "emerald-2"
  | "emerald-3"
  | "crimson-1"
  | "crimson-2"
  | "crimson-3"
  | "amber-1"
  | "amber-2"
  | "amber-3";

const TONE_BG: Record<PixelTone, string> = {
  idle: "var(--pixel-idle)",
  dim: "var(--pixel-dim)",
  "emerald-1": "var(--pixel-emerald-1)",
  "emerald-2": "var(--pixel-emerald-2)",
  "emerald-3": "var(--pixel-emerald-3)",
  "crimson-1": "var(--pixel-crimson-1)",
  "crimson-2": "var(--pixel-crimson-2)",
  "crimson-3": "var(--pixel-crimson-3)",
  "amber-1": "var(--pixel-amber-1)",
  "amber-2": "var(--pixel-amber-2)",
  "amber-3": "var(--pixel-amber-3)",
};

function deterministicHash(row: number, col: number): number {
  const n = Math.sin(row * 12.9898 + col * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

function computeCellTone(caseId: HeroCaseId, row: number, col: number): PixelTone {
  const x = col / (COLS - 1);
  const y = row / (ROWS - 1);
  const grain = deterministicHash(row, col);

  if (caseId === "lookalike") {
    // Bold crimson dithered wave (5 hard failures) sweeping down-left, emerald pass cells on right-bottom
    const crimsonWave = Math.sin(x * 3.8 + 0.5) * 0.22 + (1 - x) * 0.72 + (1 - y) * 0.35;
    if (col < 11) {
      if (crimsonWave + grain * 0.26 > 1.02) return "crimson-3";
      if (crimsonWave + grain * 0.28 > 0.76) return "crimson-2";
      if (crimsonWave + grain * 0.25 > 0.52) return "crimson-1";
      return grain > 0.65 ? "dim" : "idle";
    }
    const emeraldSide = x * 0.62 + (1 - y) * 0.34;
    if (emeraldSide + grain * 0.28 > 0.96) return "emerald-2";
    if (emeraldSide + grain * 0.25 > 0.7) return "emerald-1";
    return grain > 0.72 ? "dim" : "idle";
  }

  if (caseId === "healthy") {
    // Luminous acid-mint / emerald dithered wave (11/11 pass)
    const wave =
      0.55 * Math.exp(-Math.pow((y - (0.35 + 0.22 * Math.sin(x * 4.4))) / 0.34, 2)) +
      0.42 * (1 - Math.abs(x - 0.58)) +
      (1 - y) * 0.22;
    if (wave + grain * 0.22 > 0.96) return "emerald-3";
    if (wave + grain * 0.24 > 0.72) return "emerald-2";
    if (wave + grain * 0.24 > 0.48) return "emerald-1";
    return grain > 0.7 ? "dim" : "idle";
  }

  // Unindexed Pool: emerald pass field + crisp amber uncertainty cluster (2 unknown / 9 pass)
  const inAmberBand = col >= 6 && col <= 13 && row >= 2 && row <= 7;
  const distCenter = Math.hypot((col - 9.5) / 5.5, (row - 4.5) / 3.6);
  if (inAmberBand && distCenter < 0.95) {
    if (distCenter + grain * 0.35 < 0.62) return "amber-3";
    if (distCenter + grain * 0.3 < 0.88) return "amber-2";
    return "amber-1";
  }
  const emeraldField = (1 - y) * 0.42 + Math.abs(x - 0.5) * 0.65;
  if (emeraldField + grain * 0.25 > 0.86) return "emerald-2";
  if (emeraldField + grain * 0.25 > 0.6) return "emerald-1";
  return grain > 0.68 ? "dim" : "idle";
}

type PixelMatrixHeroProps = {
  onInspectScenario: (scenarioId: ScenarioId) => void;
};

export function PixelMatrixHero({ onInspectScenario }: PixelMatrixHeroProps) {
  const [activeCaseId, setActiveCaseId] = useState<HeroCaseId>("lookalike");
  const [hoveredRuleIndex, setHoveredRuleIndex] = useState<number | null>(null);

  const activeCase = HERO_CASES[activeCaseId];

  const cells = useMemo(() => {
    const list: Array<{
      index: number;
      row: number;
      col: number;
      tone: PixelTone;
      delayMs: number;
      ruleIndex: number;
    }> = [];

    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const index = row * COLS + col;
        const ruleIndex = Math.min(
          activeCase.rules.length - 1,
          Math.floor((col / COLS) * activeCase.rules.length),
        );
        list.push({
          index,
          row,
          col,
          tone: computeCellTone(activeCaseId, row, col),
          delayMs: ((col * 7 + row * 11) % 135),
          ruleIndex,
        });
      }
    }
    return list;
  }, [activeCaseId, activeCase.rules.length]);

  const inspectedRule =
    hoveredRuleIndex !== null ? activeCase.rules[hoveredRuleIndex] : activeCase.rules[0];

  const verdictStyle =
    activeCase.verdict === "allow"
      ? {
          bg: "bg-[var(--accent-emerald-surface)]",
          border: "border-[var(--accent-emerald-border)]",
          text: "text-[var(--accent-neon)]",
          Icon: ShieldCheck,
        }
      : activeCase.verdict === "escalate"
        ? {
            bg: "bg-[var(--verdict-escalate-surface)]",
            border: "border-[var(--verdict-escalate-border)]",
            text: "text-[var(--verdict-escalate-text)]",
            Icon: ShieldWarning,
          }
        : {
            bg: "bg-[var(--verdict-block-surface)]",
            border: "border-[var(--verdict-block-border)]",
            text: "text-[var(--verdict-block-text)]",
            Icon: ShieldSlash,
          };

  const VerdictIcon = verdictStyle.Icon;

  return (
    <div className="arch-frame rounded-xl overflow-hidden bg-[var(--bg-surface)]">
      {/* Top scenario selector strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-code)]">
        <div
          role="tablist"
          aria-label="Firewall scenario telemetry"
          className="inline-flex items-center gap-1"
        >
          {CASE_ORDER.map((caseId) => {
            const item = HERO_CASES[caseId];
            const selected = activeCaseId === caseId;
            return (
              <button
                key={caseId}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setActiveCaseId(caseId);
                  setHoveredRuleIndex(null);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                  selected
                    ? "bg-[var(--bg-interactive)] text-[var(--text-primary)] border border-[var(--border-strong)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent"
                }`}
              >
                {item.tabLabel}
              </button>
            );
          })}
        </div>

        <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
          {activeCase.ruleSummary}
        </span>
      </div>

      {/* 20x10 Pixel-Matrix Visualizer */}
      <div className="px-4 pt-4 pb-3 bg-[var(--bg-canvas)]/70">
        <div
          className="grid gap-[5px] sm:gap-[6px]"
          style={{ gridTemplateColumns: "repeat(20, minmax(0, 1fr))" }}
          role="img"
          aria-label={`Rule check matrix for ${activeCase.targetTitle}: ${activeCase.ruleSummary}`}
          onMouseLeave={() => setHoveredRuleIndex(null)}
        >
          {cells.map((cell) => (
            <div
              key={cell.index}
              onMouseEnter={() => setHoveredRuleIndex(cell.ruleIndex)}
              className="pixel-cell aspect-square rounded-[3px]"
              style={{
                backgroundColor: TONE_BG[cell.tone],
                transitionDelay: `${cell.delayMs}ms`,
              }}
            />
          ))}
        </div>

        {/* Live hovered rule telemetry strip */}
        <div className="mt-3 pt-2.5 border-t border-[var(--border-divider)] flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-interactive)] text-[var(--text-primary)] shrink-0">
              {inspectedRule.ruleId}
            </span>
            <span className="text-[var(--text-secondary)] truncate">{inspectedRule.fact}</span>
          </div>
          <span
            className={`font-mono text-[11px] shrink-0 ${
              inspectedRule.status === "pass"
                ? "text-[var(--accent-neon)]"
                : inspectedRule.status === "fail"
                  ? "text-[var(--verdict-block-text)]"
                  : "text-[var(--verdict-escalate-text)]"
            }`}
          >
            {inspectedRule.status === "pass"
              ? "Pass"
              : inspectedRule.status === "fail"
                ? "Fail"
                : "Unknown"}
          </span>
        </div>
      </div>

      {/* Live Decision Target Readout */}
      <div
        key={activeCase.id}
        className="panel-reveal border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 space-y-3.5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
              {activeCase.targetTitle}
            </p>
            <p className="font-mono text-xs text-[var(--text-muted)] mt-0.5">
              {truncateAddress(activeCase.mint, 8, 6)}
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold shrink-0 ${verdictStyle.bg} ${verdictStyle.border} ${verdictStyle.text}`}
          >
            <VerdictIcon size={14} weight="regular" />
            <span>{activeCase.verdictLabel}</span>
          </span>
        </div>

        <div className="grid grid-cols-3 divide-x divide-[var(--border-divider)] rounded-md bg-[var(--bg-code)]">
          {activeCase.metrics.map((metric) => (
            <div key={metric.label} className="px-3 py-2">
              <p className="text-[11px] text-[var(--text-muted)]">{metric.label}</p>
              <p className="text-xs font-mono font-medium text-[var(--text-primary)] mt-0.5 tabular-nums">
                {metric.value}
              </p>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-xs text-[var(--text-secondary)]">
            {activeCase.verdictDetail} under CoinGecko Pro evidence
          </span>
          <button
            type="button"
            onClick={() => onInspectScenario(activeCase.id)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-neon)] hover:text-[var(--accent-emerald-hover)] cursor-pointer shrink-0"
          >
            <span>Inspect in Workbench</span>
            <ArrowRight size={14} weight="regular" />
          </button>
        </div>
      </div>
    </div>
  );
}
