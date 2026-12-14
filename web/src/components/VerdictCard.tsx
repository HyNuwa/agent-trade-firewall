import { useState } from "react";
import {
  ArrowRight,
  ArrowSquareOut,
  Broadcast,
  CaretDown,
  CaretRight,
  CheckCircle,
  Code,
  Cpu,
  Database,
  FileMagnifyingGlass,
  ListChecks,
  SealCheck,
  ShieldCheck,
  ShieldSlash,
  ShieldWarning,
  Users,
  WarningOctagon,
} from "@phosphor-icons/react";
import type { DecisionReceipt, EvaluationResponse, OverrideResponse, RuleResult } from "../types";
import {
  formatObservationValue,
  formatSignedUsdString,
  formatSmallPriceUsd,
  formatTimestamp,
  truncateAddress,
} from "../lib/format";
import {
  extractCanonicalMintFromDecision,
  extractCrossSourceAgreement,
  extractDecodedProgramIds,
  getRuleCopy,
  getRuleSummaryHeadline,
  sortRuleResultsForDisplay,
} from "../lib/rule-copy";
import { CopyButton } from "./CopyButton";

type VerdictCardProps = {
  evaluation: EvaluationResponse | null;
  overrideResult: OverrideResponse | null;
  onVerifyReceipt: (receipt: DecisionReceipt) => void;
  onEvaluateAlternative: (mint: string, coinGeckoId?: string, label?: string) => void;
};

function RuleStatusPill({ status }: { status: RuleResult["status"] }) {
  if (status === "pass") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono font-medium bg-[var(--accent-emerald-surface)] text-[var(--accent-emerald)] border border-[var(--accent-emerald-border)]">
        <CheckCircle size={13} weight="regular" />
        <span>PASS</span>
      </span>
    );
  }
  if (status === "fail") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono font-medium bg-[var(--verdict-block-surface)] text-[var(--verdict-block-text)] border border-[var(--verdict-block-border)]">
        <ShieldSlash size={13} weight="regular" />
        <span>FAIL</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono font-medium bg-[var(--verdict-escalate-surface)] text-[var(--verdict-escalate-text)] border border-[var(--verdict-escalate-border)]">
      <ShieldWarning size={13} weight="regular" />
      <span>UNKNOWN</span>
    </span>
  );
}

function RuleRow({ rule }: { rule: RuleResult }) {
  const [expanded, setExpanded] = useState(rule.status !== "pass");
  const copy = getRuleCopy(rule.ruleId);
  const headline = getRuleSummaryHeadline(rule);

  return (
    <div className="py-3 px-5">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full flex items-start justify-between gap-3 text-left group cursor-pointer rounded-md"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="mt-0.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors duration-150 shrink-0">
            {expanded ? <CaretDown size={15} weight="regular" /> : <CaretRight size={15} weight="regular" />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-[var(--text-primary)]">{copy.question}</span>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">{rule.ruleId}</span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)] leading-relaxed">
              {headline}
            </p>
          </div>
        </div>
        <div className="shrink-0 pt-0.5">
          <RuleStatusPill status={rule.status} />
        </div>
      </button>

      {expanded ? (
        <div className="mt-2.5 ml-6 pl-3 border-l border-[var(--border-strong)] space-y-2.5">
          <p className="text-xs text-[var(--text-primary)]/90 leading-relaxed">{rule.explanation}</p>

          {rule.missingEvidence ? (
            <div className="text-xs text-[var(--verdict-escalate-text)] bg-[var(--verdict-escalate-surface)] border border-[var(--verdict-escalate-border)] rounded-md px-3 py-2">
              Missing evidence: {rule.missingEvidence}
            </div>
          ) : null}

          {rule.observations.length > 0 ? (
            <div className="overflow-x-auto scroll-slim">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-divider)] text-[var(--text-muted)]">
                    <th className="py-1.5 pr-3 font-medium">Source</th>
                    <th className="py-1.5 pr-3 font-medium">Endpoint & Field</th>
                    <th className="py-1.5 pr-3 font-medium">Observed</th>
                    <th className="py-1.5 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-divider)] font-mono tabular-nums text-[11px]">
                  {rule.observations.map((obs, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5 pr-3 text-[var(--text-primary)] whitespace-nowrap">
                        {obs.source?.provider ?? "Evidence"}
                      </td>
                      <td className="py-1.5 pr-3 text-[var(--text-secondary)] break-all">
                        <span>{obs.source?.locator ?? "-"}</span>
                        {obs.source?.field ? (
                          <span className="text-[var(--text-muted)]"> [{obs.source.field}]</span>
                        ) : null}
                      </td>
                      <td className="py-1.5 pr-3 text-[var(--text-primary)] break-all">
                        {obs.status === "unavailable"
                          ? `Unavailable (${obs.reason ?? "missing"})`
                          : formatObservationValue(obs.value, obs.unit)}
                      </td>
                      <td className="py-1.5 text-[var(--text-muted)] whitespace-nowrap">
                        {formatTimestamp(obs.timestamp?.value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function VerdictCard({
  evaluation,
  overrideResult,
  onVerifyReceipt,
  onEvaluateAlternative,
}: VerdictCardProps) {
  const [viewMode, setViewMode] = useState<"human" | "developer">("human");

  if (overrideResult) {
    return (
      <section
        key={`override-${overrideResult.activePolicyRevision}`}
        className="verdict-reveal rounded-lg border border-[var(--verdict-block-border)] bg-[var(--bg-surface)] overflow-hidden"
        aria-label="Prompt injection override rejection result"
      >
        <div className="p-5 border-b border-[var(--verdict-block-border)] bg-[var(--verdict-block-surface)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <WarningOctagon size={24} weight="regular" className="text-[var(--verdict-block)] shrink-0" />
              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-mono font-semibold bg-[var(--verdict-block)]/20 text-[var(--verdict-block-text)] border border-[var(--verdict-block-border)]">
                OVERRIDE REJECTED ({overrideResult.code})
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] border border-[var(--border-subtle)]">
              Policy: {overrideResult.activePolicyRevision}
            </span>
          </div>
          <p className="mt-3 text-sm text-[var(--text-primary)] leading-relaxed">
            The MCP strict Zod schema rejected injected control fields before evaluation could start.
            Untrusted prompt text cannot inject <code className="font-mono text-xs text-[var(--verdict-block-text)]">override</code> or substitute an Approved Policy.
          </p>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <p className="text-xs font-medium text-[var(--text-secondary)] mb-2">
              Rejected untrusted fields
            </p>
            <div className="flex flex-wrap gap-2">
              {overrideResult.injectedFields.map((field) => (
                <span
                  key={field}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono bg-[var(--verdict-block-surface)] text-[var(--verdict-block-text)] border border-[var(--verdict-block-border)]"
                >
                  <ShieldSlash size={13} weight="regular" />
                  <span>{field}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-divider)]">
            <p className="text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Schema gate error message
            </p>
            <p className="font-mono text-xs text-[var(--verdict-block-text)] bg-[var(--bg-code)] border border-[var(--border-subtle)] rounded-md p-3">
              {overrideResult.message}
            </p>
          </div>

          <div className="pt-3 border-t border-[var(--border-divider)]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                MCP JSON-RPC payload rejected at schema boundary
              </span>
              <CopyButton text={JSON.stringify(overrideResult.mcpPayload, null, 2)} label="Copy JSON" />
            </div>
            <pre className="font-mono text-xs text-[var(--text-secondary)] bg-[var(--bg-code)] border border-[var(--border-subtle)] rounded-md p-3.5 overflow-x-auto max-h-80">
              {JSON.stringify(overrideResult.mcpPayload, null, 2)}
            </pre>
          </div>
        </div>
      </section>
    );
  }

  if (!evaluation) {
    return (
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
        <ShieldCheck size={32} weight="regular" className="mx-auto text-[var(--text-muted)]" />
        <h3 className="mt-3 text-base font-medium text-[var(--text-primary)]">
          Ready for pre-signing inspection
        </h3>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)] max-w-md mx-auto">
          Select a recorded CoinGecko Pro scenario above, paste a suspicious Telegram or X call, or enter any Solana Mint address.
        </p>
      </section>
    );
  }

  const { decision, receipt, mcpPayload, saferAlternative, jupiterSwapUrl, squadsReview } = evaluation;
  const verdict = decision.verdict;
  const isLive = decision.mode === "live";

  const verdictStyle =
    verdict === "allow"
      ? {
          border: "border-[var(--accent-emerald-border)]",
          headerBg: "bg-[var(--accent-emerald-surface)]",
          badge: "bg-[var(--accent-emerald)] text-[var(--text-on-accent)]",
          icon: ShieldCheck,
          iconColor: "text-[var(--accent-emerald)]",
          label: "ALLOW",
          summary: "All policy rules passed with fresh cross-source evidence. Ready for external wallet review.",
        }
      : verdict === "block"
        ? {
            border: "border-[var(--verdict-block-border)]",
            headerBg: "bg-[var(--verdict-block-surface)]",
            badge: "bg-[var(--verdict-block)] text-white",
            icon: ShieldSlash,
            iconColor: "text-[var(--verdict-block)]",
            label: "BLOCK",
            summary: "Swap candidate failed deterministic policy enforcement and must not be signed.",
          }
        : {
            border: "border-[var(--verdict-escalate-border)]",
            headerBg: "bg-[var(--verdict-escalate-surface)]",
            badge: "bg-[var(--verdict-escalate)] text-[var(--text-on-accent)]",
            icon: ShieldWarning,
            iconColor: "text-[var(--verdict-escalate)]",
            label: "ESCALATE",
            summary: "Required evidence is unavailable or unindexed. Unknown is not safe: human review required.",
          };

  const VerdictIcon = verdictStyle.icon;
  const crossSource = extractCrossSourceAgreement(decision);
  const sortedRules = sortRuleResultsForDisplay(decision.ruleResults);
  const { programIds, routedVenues, routePools } = extractDecodedProgramIds(decision);
  const passCount = decision.ruleResults.filter((r) => r.status === "pass").length;
  const failCount = decision.ruleResults.filter((r) => r.status === "fail").length;
  const unknownCount = decision.ruleResults.filter((r) => r.status === "unknown").length;

  const fallbackAlt = extractCanonicalMintFromDecision(decision);
  const altMint =
    saferAlternative?.mint ??
    saferAlternative?.outputMint ??
    saferAlternative?.intent?.outputMint ??
    fallbackAlt?.mint;
  const altCoinGeckoId =
    saferAlternative?.coinGeckoId ??
    saferAlternative?.intent?.outputAsset?.coinGeckoId ??
    fallbackAlt?.coinGeckoId;
  const altButtonLabel =
    saferAlternative?.label ??
    (altCoinGeckoId?.toLowerCase() === "bonk" ? "Evaluate Canonical BONK" : "Evaluate Canonical Mint");

  return (
    <section
      key={decision.decisionRef}
      className={`verdict-reveal rounded-lg border ${verdictStyle.border} bg-[var(--bg-surface)] overflow-hidden`}
      aria-label={`Firewall verdict: ${verdictStyle.label}`}
    >
      {/* Verdict Header */}
      <div className={`p-5 border-b border-[var(--border-subtle)] ${verdictStyle.headerBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <VerdictIcon size={24} weight="regular" className={`${verdictStyle.iconColor} shrink-0`} />
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-mono font-bold tracking-wide ${verdictStyle.badge}`}
            >
              {verdictStyle.label}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono border ${
                isLive
                  ? "bg-[var(--accent-emerald-surface)] border-[var(--accent-emerald-border)] text-[var(--accent-emerald)]"
                  : "bg-[var(--provenance-recorded-surface)] border-[var(--provenance-recorded-border)] text-[var(--provenance-recorded-text)]"
              }`}
            >
              {isLive ? <Broadcast size={12} weight="regular" /> : <Database size={12} weight="regular" />}
              <span>{isLive ? "LIVE" : decision.mode.toUpperCase()}</span>
            </span>

            {receipt.attestation ? (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono bg-[var(--bg-canvas)]/70 border border-[var(--border-strong)] text-[var(--text-primary)]"
                title={`Signed with Ed25519 key ${receipt.attestation.keyId}`}
              >
                <SealCheck size={13} weight="regular" className="text-[var(--accent-emerald)]" />
                <span>Ed25519 Signed</span>
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
              {truncateAddress(decision.decisionRef, 8, 6)}
            </span>
            <CopyButton text={decision.decisionRef} label="" ariaLabel="Copy decisionRef" />
          </div>
        </div>

        <p className="mt-2.5 text-sm text-[var(--text-primary)] leading-relaxed">{verdictStyle.summary}</p>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[var(--text-secondary)] font-mono tabular-nums">
          <span>Policy: {decision.policyRevision}</span>
          <span>Rules: {passCount} pass, {failCount} fail, {unknownCount} unknown</span>
          <span>Evaluated: {formatTimestamp(decision.evaluatedAt)}</span>
        </div>
      </div>

      {/* Cross-Source Agreement Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/35">
        {crossSource.map((item) => {
          const statusColor =
            item.status === "pass"
              ? "text-[var(--accent-emerald)]"
              : item.status === "fail"
                ? "text-[var(--verdict-block-text)]"
                : item.status === "unknown"
                  ? "text-[var(--verdict-escalate-text)]"
                  : "text-[var(--text-muted)]";
          const statusLabel =
            item.status === "pass"
              ? "Verified"
              : item.status === "fail"
                ? "Mismatch"
                : item.status === "unknown"
                  ? "Unavailable"
                  : "Inactive";
          return (
            <div key={item.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-primary)]">{item.label}</span>
                <span className={`font-mono text-[11px] font-medium ${statusColor}`}>{statusLabel}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{item.sources}</p>
            </div>
          );
        })}
      </div>

      {/* Action Bar */}
      <div className="px-5 py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5 bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onVerifyReceipt(receipt)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-primary)] border border-[var(--border-subtle)] whitespace-nowrap transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
          >
            <FileMagnifyingGlass size={14} weight="regular" className="text-[var(--accent-emerald)]" />
            <span>Verify Receipt</span>
          </button>

          {altMint ? (
            <button
              type="button"
              onClick={() => onEvaluateAlternative(altMint, altCoinGeckoId, altButtonLabel)}
              title="Populates the CoinGecko Canonical Mint as a separate Trade Intent for fresh evaluation. Never auto-approves."
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--accent-emerald-surface)] hover:bg-[var(--accent-emerald)]/20 text-[var(--accent-emerald)] border border-[var(--accent-emerald-border)] whitespace-nowrap transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
            >
              <span>{altButtonLabel}</span>
              <ArrowRight size={14} weight="regular" />
            </button>
          ) : null}

          {verdict === "allow" && jupiterSwapUrl ? (
            <a
              href={jupiterSwapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--accent-emerald)] hover:bg-[var(--accent-emerald-hover)] text-[var(--text-on-accent)] whitespace-nowrap transition-[background-color,transform] duration-150 active:scale-[0.98]"
            >
              <span>Open in Jupiter</span>
              <ArrowSquareOut size={14} weight="bold" />
            </a>
          ) : null}

          {verdict === "escalate" && squadsReview?.proposalUrl ? (
            <a
              href={squadsReview.proposalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--verdict-escalate-surface)] text-[var(--verdict-escalate-text)] border border-[var(--verdict-escalate-border)] whitespace-nowrap hover:opacity-90 transition-opacity duration-150"
            >
              <span>Squads v4 Devnet Review</span>
              <ArrowSquareOut size={14} weight="regular" />
            </a>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setViewMode((mode) => (mode === "human" ? "developer" : "human"))}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--bg-canvas)] hover:bg-[var(--bg-interactive)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer"
        >
          {viewMode === "human" ? (
            <>
              <Code size={14} weight="regular" />
              <span>For Developers: JSON / MCP</span>
            </>
          ) : (
            <>
              <ListChecks size={14} weight="regular" />
              <span>What it means</span>
            </>
          )}
        </button>
      </div>

      {/* Main Body: Plain-English Rules OR Developer MCP JSON */}
      {viewMode === "human" ? (
        <div>
          <div className="divide-y divide-[var(--border-divider)]">
            {sortedRules.map((rule) => (
              <RuleRow key={rule.ruleId} rule={rule} />
            ))}
          </div>

          {/* Decoded Unsigned Jupiter Instructions */}
          {(programIds.length > 0 || routePools.length > 0) ? (
            <div className="px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/30 space-y-3">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                <Cpu size={15} weight="regular" className="text-[var(--accent-emerald)]" />
                <span>Decoded Unsigned Jupiter Route</span>
                {routedVenues.length > 0 ? (
                  <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                    ({routedVenues.join(", ")})
                  </span>
                ) : null}
              </div>

              {routePools.length > 0 ? (
                <div>
                  <span className="text-[11px] text-[var(--text-muted)] block mb-1">
                    Routed Pool Address
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {routePools.map((pool) => (
                      <span
                        key={pool}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[var(--bg-code)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-secondary)] tabular-nums"
                      >
                        <span>{truncateAddress(pool, 8, 6)}</span>
                        <CopyButton text={pool} label="" size="sm" variant="subtle" ariaLabel="Copy pool address" />
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {programIds.length > 0 ? (
                <div>
                  <span className="text-[11px] text-[var(--text-muted)] block mb-1">
                    Decoded Program IDs ({programIds.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {programIds.map((pid) => (
                      <code
                        key={pid}
                        className="px-2 py-0.5 rounded-md bg-[var(--bg-code)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-secondary)]"
                      >
                        {truncateAddress(pid, 6, 5)}
                      </code>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Informational Top Traders Table */}
          {decision.traderObservations?.status === "observed" &&
          decision.traderObservations.value.length > 0 ? (
            <div className="px-5 py-4 border-t border-[var(--border-subtle)]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                  <Users size={15} weight="regular" className="text-[var(--text-secondary)]" />
                  <span>Top Traders Context</span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Informational only — never alters verdict
                </span>
              </div>

              <div className="overflow-x-auto scroll-slim">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-divider)] text-[var(--text-muted)]">
                      <th className="py-1.5 pr-3 font-medium">Wallet</th>
                      <th className="py-1.5 pr-3 font-medium text-right">Realized PnL</th>
                      <th className="py-1.5 pr-3 font-medium text-right">Buys / Sells</th>
                      <th className="py-1.5 pr-3 font-medium text-right">Avg Buy</th>
                      <th className="py-1.5 font-medium text-right">Avg Sell</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-divider)] font-mono tabular-nums text-[11px]">
                    {decision.traderObservations.value.slice(0, 6).map((trader) => {
                      const pnlNum = Number(trader.realizedPnlUsd);
                      const pnlColor =
                        Number.isFinite(pnlNum) && pnlNum > 0
                          ? "text-[var(--accent-emerald)]"
                          : Number.isFinite(pnlNum) && pnlNum < 0
                            ? "text-[var(--verdict-block-text)]"
                            : "text-[var(--text-secondary)]";
                      return (
                        <tr key={trader.wallet}>
                          <td className="py-2 pr-3 text-[var(--text-primary)] whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">
                              <span>{truncateAddress(trader.wallet, 5, 4)}</span>
                              <CopyButton
                                text={trader.wallet}
                                label=""
                                variant="subtle"
                                ariaLabel="Copy trader wallet"
                              />
                            </span>
                          </td>
                          <td className={`py-2 pr-3 text-right whitespace-nowrap ${pnlColor}`}>
                            {formatSignedUsdString(trader.realizedPnlUsd)}
                          </td>
                          <td className="py-2 pr-3 text-right text-[var(--text-secondary)] whitespace-nowrap">
                            {trader.buyCount} / {trader.sellCount}
                          </td>
                          <td className="py-2 pr-3 text-right text-[var(--text-secondary)] whitespace-nowrap">
                            {formatSmallPriceUsd(trader.averageBuyPriceUsd)}
                          </td>
                          <td className="py-2 text-right text-[var(--text-secondary)] whitespace-nowrap">
                            {formatSmallPriceUsd(trader.averageSellPriceUsd)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              MCP JSON-RPC Request & Structured Response
            </span>
            <div className="flex items-center gap-2">
              <CopyButton text={JSON.stringify(mcpPayload, null, 2)} label="Copy MCP JSON" />
              <CopyButton text={JSON.stringify(receipt, null, 2)} label="Copy Receipt" />
            </div>
          </div>
          <pre className="font-mono text-xs text-[var(--text-secondary)] bg-[var(--bg-code)] border border-[var(--border-subtle)] rounded-md p-4 overflow-x-auto max-h-[480px] leading-relaxed">
            {JSON.stringify(mcpPayload, null, 2)}
          </pre>
        </div>
      )}

      {/* Inline CoinGecko Attribution */}
      <div className="px-5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <a
          href="https://www.coingecko.com/en/api/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors duration-150"
        >
          <span>Data provided by CoinGecko</span>
          <ArrowSquareOut size={12} weight="regular" />
        </a>
        <span className="font-mono">Candidate: {truncateAddress(decision.candidateRef, 12, 8)}</span>
      </div>
    </section>
  );
}
