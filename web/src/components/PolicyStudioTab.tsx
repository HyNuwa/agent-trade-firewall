import { useEffect, useRef, useState } from "react";
import {
  CheckCircle,
  Info,
  MagicWand,
  SealCheck,
  ShieldCheck,
  SlidersHorizontal,
  Warning,
  WarningCircle,
} from "@phosphor-icons/react";
import type {
  PolicyCompileResponse,
  PolicyDocument,
  PolicyPreset,
  VisualPolicyControls,
} from "../types";
import { ApiError, approvePolicyDraft, compilePolicy } from "../lib/api";
import { formatDurationThreshold, formatUsd } from "../lib/format";
import { CopyButton } from "./CopyButton";

const VENUE_OPTIONS = ["Whirlpool", "Pump.fun", "Raydium", "Meteora", "Orca"] as const;

const EXAMPLE_PROMPTS = [
  {
    label: "Balanced trader limits",
    text: "Max $50 per trade, max 5% price deviation, min $50k liquidity, pool at least 24h old, block mint and freeze authority, min GT score 55, max 50% top 10 holders, max 5% dev holding, allow Whirlpool, Raydium, Meteora, and Pump.fun.",
  },
  {
    label: "Test unsupported clause",
    text: "Max $25 per trade, min $100k liquidity, max 5% in memecoins, stop loss 10%, block mint and freeze authority.",
  },
  {
    label: "Include Solana honeypot advisory",
    text: "Max $20 per trade, min $50k liquidity, pool older than 24h, block mint authority, block freeze authority, block honeypot.",
  },
];

function extractControlsFromDraft(draft: PolicyDocument): VisualPolicyControls {
  const controls: VisualPolicyControls = {
    revision: draft.revision,
    walletRef: draft.scope.walletRef,
    maxSpendUsd: null,
    maxDeviationBps: null,
    minLiquidityUsd: null,
    minPoolAgeMs: null,
    minTrustScore: null,
    maxTop10HolderPercentage: null,
    maxDeveloperHoldingPercentage: null,
    blockMintAuthority: false,
    blockFreezeAuthority: false,
    blockHoneypot: false,
    allowedVenues: [],
  };

  for (const rule of draft.rules) {
    switch (rule.id) {
      case "R-TRADE-CAP":
        controls.maxSpendUsd = Math.round((rule.maxSpendMicroUsd / 1_000_000) * 100) / 100;
        break;
      case "R-PRICE":
        controls.maxDeviationBps = rule.maxDeviationBps;
        break;
      case "R-LIQUIDITY":
        controls.minLiquidityUsd = Math.round(rule.minReserveMicroUsd / 1_000_000);
        break;
      case "R-AGE":
        controls.minPoolAgeMs = rule.minAgeMs;
        controls.poolAgeSubject = rule.subject;
        break;
      case "R-MINT-AUTHORITY":
        controls.blockMintAuthority = true;
        break;
      case "R-FREEZE-AUTHORITY":
        controls.blockFreezeAuthority = true;
        break;
      case "R-HONEYPOT":
        controls.blockHoneypot = true;
        break;
      case "R-TRUST":
        controls.minTrustScore = rule.minTrustScore;
        break;
      case "R-HOLDERS":
        controls.maxTop10HolderPercentage = rule.maxTop10HolderPercentage;
        break;
      case "R-DEVELOPER":
        controls.maxDeveloperHoldingPercentage = rule.maxDeveloperHoldingPercentage;
        break;
      case "R-PROGRAMS":
        controls.allowedVenues = rule.allowedVenues ? [...rule.allowedVenues] : [];
        break;
      default:
        break;
    }
  }
  return controls;
}

type PolicyStudioTabProps = {
  presets: PolicyPreset[];
  activePolicy: PolicyDocument | null;
  onPolicyApproved: (policy: PolicyDocument, revisionHash: string) => void;
};

export function PolicyStudioTab({
  presets,
  activePolicy,
  onPolicyApproved,
}: PolicyStudioTabProps) {
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [revisionInput, setRevisionInput] = useState("custom-operator-v1");
  const [nlText, setNlText] = useState(EXAMPLE_PROMPTS[0].text);
  const [controls, setControls] = useState<VisualPolicyControls>(() =>
    activePolicy
      ? extractControlsFromDraft(activePolicy)
      : {
          revision: "custom-operator-v1",
          walletRef: "read-only-solana-demo",
          maxSpendUsd: 50,
          maxDeviationBps: 500,
          minLiquidityUsd: 50_000,
          minPoolAgeMs: 86_400_000,
          blockMintAuthority: true,
          blockFreezeAuthority: true,
          blockHoneypot: false,
          minTrustScore: 55,
          maxTop10HolderPercentage: 50,
          maxDeveloperHoldingPercentage: 5,
          allowedVenues: ["Whirlpool", "Pump.fun", "Raydium", "Meteora"],
        },
  );

  const [compileResult, setCompileResult] = useState<PolicyCompileResponse | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [approving, setApproving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [approvedBanner, setApprovedBanner] = useState<{ revision: string; hash: string } | null>(null);

  const initializedRef = useRef(false);
  const controlSyncTimerRef = useRef<number | null>(null);

  async function runCompileFromText(textToCompile: string, rev: string) {
    setCompiling(true);
    setErrorText(null);
    setApprovedBanner(null);
    try {
      const res = await compilePolicy({
        text: textToCompile,
        revision: rev.trim() || "custom-operator-v1",
      });
      setCompileResult(res);
      setControls(extractControlsFromDraft(res.draft));
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : "Failed to compile plain-English policy.");
    } finally {
      setCompiling(false);
    }
  }

  async function runCompileFromControls(nextControls: VisualPolicyControls) {
    setCompiling(true);
    setErrorText(null);
    setApprovedBanner(null);
    try {
      const res = await compilePolicy({
        controls: {
          ...nextControls,
          revision: nextControls.revision?.trim() || "custom-operator-v1",
          walletRef: activePolicy?.scope.walletRef ?? "read-only-solana-demo",
        },
      });
      setCompileResult(res);
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : "Failed to compile visual policy controls.");
    } finally {
      setCompiling(false);
    }
  }

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    void runCompileFromControls({
      ...controls,
      revision: activePolicy?.revision ?? "custom-operator-v1",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function scheduleControlCompile(next: VisualPolicyControls) {
    setControls(next);
    setSelectedPresetId(null);
    if (controlSyncTimerRef.current !== null) {
      window.clearTimeout(controlSyncTimerRef.current);
    }
    controlSyncTimerRef.current = window.setTimeout(() => {
      void runCompileFromControls(next);
    }, 180);
  }

  function handleSelectPreset(preset: PolicyPreset) {
    setSelectedPresetId(preset.id);
    setRevisionInput(preset.id);
    setNlText(preset.naturalLanguageSummary);
    const nextControls: VisualPolicyControls = {
      ...preset.controls,
      revision: preset.id,
      walletRef: activePolicy?.scope.walletRef ?? preset.controls.walletRef ?? "read-only-solana-demo",
    };
    setControls(nextControls);
    void runCompileFromControls(nextControls);
  }

  function toggleVenue(venue: string) {
    const current = controls.allowedVenues ?? [];
    const exists = current.includes(venue);
    const updated = exists ? current.filter((v) => v !== venue) : [...current, venue];
    scheduleControlCompile({ ...controls, allowedVenues: updated.length > 0 ? updated : null });
  }

  async function handleApprove() {
    if (!compileResult?.draft || !compileResult.valid) return;
    setApproving(true);
    setErrorText(null);
    try {
      const res = await approvePolicyDraft(compileResult.draft);
      onPolicyApproved(res.approvedPolicy, res.revisionHash);
      setApprovedBanner({
        revision: res.approvedPolicy.revision,
        hash: res.revisionHash,
      });
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : "Policy approval failed.");
    } finally {
      setApproving(false);
    }
  }

  const ageHours = controls.minPoolAgeMs ? Math.round(controls.minPoolAgeMs / 3_600_000) : 0;
  const draftJson = compileResult?.draft ? JSON.stringify(compileResult.draft, null, 2) : "";
  const isAlreadyActive =
    compileResult?.draft && activePolicy && compileResult.draft.revision === activePolicy.revision && approvedBanner !== null;

  return (
    <div className="space-y-6">
      {/* Header & Presets Bar */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              Policy Studio
            </h1>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              Compile plain English or tune visual guardrails into a reviewed Draft Policy, then explicitly approve a revision to govern the firewall.
            </p>
          </div>
          {activePolicy ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono bg-[var(--accent-emerald-surface)] border border-[var(--accent-emerald-border)] text-[var(--accent-emerald)] shrink-0 w-fit">
              <ShieldCheck size={14} weight="regular" />
              <span>Active: {activePolicy.revision}</span>
            </span>
          ) : null}
        </div>

        {/* 4 Presets */}
        {presets.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
            {presets.map((preset) => {
              const selected = selectedPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`text-left p-3.5 rounded-lg border transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] cursor-pointer ${
                    selected
                      ? "bg-[var(--bg-interactive)] border-[var(--accent-emerald-border)]"
                      : "bg-[var(--bg-canvas)]/60 border-[var(--border-subtle)] hover:bg-[var(--bg-interactive)]/70 hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">{preset.name}</span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">{preset.id}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* Main 2-Column Policy Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Plain-English Compiler + Visual Sliders */}
        <section className="lg:col-span-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-divider)]">
          {/* Plain-English Policy Compiler */}
          <div className="p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <MagicWand size={16} weight="regular" className="text-[var(--accent-emerald)]" />
                <span>Plain-English policy compiler</span>
              </h2>
              <span className="text-[11px] font-mono text-[var(--text-muted)]">Deterministic parser</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {EXAMPLE_PROMPTS.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => {
                    setNlText(ex.text);
                    void runCompileFromText(ex.text, revisionInput);
                  }}
                  className="px-2.5 py-1 rounded-md text-[11px] bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] transition-[background-color,color] duration-150 cursor-pointer"
                >
                  {ex.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="policy-nl-input" className="text-xs font-medium text-[var(--text-primary)] block">
                Operator rules in plain English
              </label>
              <textarea
                id="policy-nl-input"
                rows={4}
                value={nlText}
                onChange={(e) => setNlText(e.target.value)}
                placeholder="Example: max $25 per trade, min $100k liquidity, pool at least 48h old, block mint and freeze authority..."
                className="w-full rounded-md bg-[var(--bg-code)] border border-[var(--border-subtle)] focus:border-[var(--accent-emerald)] px-3 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] leading-relaxed"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
              <div className="flex-1 space-y-1">
                <label htmlFor="policy-revision-name" className="text-xs font-medium text-[var(--text-primary)] block">
                  Draft revision label
                </label>
                <input
                  id="policy-revision-name"
                  type="text"
                  value={revisionInput}
                  onChange={(e) => {
                    const nextRev = e.target.value;
                    setRevisionInput(nextRev);
                    scheduleControlCompile({ ...controls, revision: nextRev });
                  }}
                  className="w-full rounded-md bg-[var(--bg-code)] border border-[var(--border-subtle)] focus:border-[var(--accent-emerald)] px-3 py-1.5 text-xs font-mono text-[var(--text-primary)]"
                />
              </div>

              <button
                type="button"
                disabled={compiling || !nlText.trim()}
                onClick={() => void runCompileFromText(nlText, revisionInput)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-[var(--accent-emerald)] hover:bg-[var(--accent-emerald-hover)] disabled:opacity-45 text-[var(--text-on-accent)] whitespace-nowrap transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
              >
                <MagicWand size={14} weight="bold" />
                <span>{compiling ? "Compiling..." : "Compile to Draft"}</span>
              </button>
            </div>
          </div>

          {/* Visual Rule Sliders & Toggles */}
          <div className="p-5 space-y-5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <SlidersHorizontal size={16} weight="regular" className="text-[var(--accent-emerald)]" />
              <span>Visual rule thresholds</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Max Trade USD */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="slider-spend" className="text-[var(--text-secondary)]">
                    Max Trade Cap
                  </label>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {controls.maxSpendUsd ? formatUsd(controls.maxSpendUsd) : "Disabled"}
                  </span>
                </div>
                <input
                  id="slider-spend"
                  type="range"
                  min={1}
                  max={500}
                  step={1}
                  value={controls.maxSpendUsd ?? 50}
                  onChange={(e) =>
                    scheduleControlCompile({ ...controls, maxSpendUsd: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              {/* Max Price Deviation bps */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="slider-price" className="text-[var(--text-secondary)]">
                    Max Price Gap
                  </label>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {controls.maxDeviationBps ?? 500} bps ({((controls.maxDeviationBps ?? 500) / 100).toFixed(1)}%)
                  </span>
                </div>
                <input
                  id="slider-price"
                  type="range"
                  min={50}
                  max={1500}
                  step={25}
                  value={controls.maxDeviationBps ?? 500}
                  onChange={(e) =>
                    scheduleControlCompile({ ...controls, maxDeviationBps: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              {/* Min Pool Liquidity USD */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="slider-liq" className="text-[var(--text-secondary)]">
                    Min Pool Liquidity
                  </label>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {formatUsd(controls.minLiquidityUsd ?? 50_000, true)}
                  </span>
                </div>
                <input
                  id="slider-liq"
                  type="range"
                  min={5_000}
                  max={500_000}
                  step={5_000}
                  value={controls.minLiquidityUsd ?? 50_000}
                  onChange={(e) =>
                    scheduleControlCompile({ ...controls, minLiquidityUsd: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              {/* Min Pool Age (hours) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="slider-age" className="text-[var(--text-secondary)]">
                    Min Pool Age
                  </label>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {formatDurationThreshold(ageHours * 3_600_000)}
                  </span>
                </div>
                <input
                  id="slider-age"
                  type="range"
                  min={1}
                  max={336}
                  step={1}
                  value={ageHours || 24}
                  onChange={(e) =>
                    scheduleControlCompile({
                      ...controls,
                      minPoolAgeMs: Number(e.target.value) * 3_600_000,
                      poolAgeSubject: "pool",
                    })
                  }
                  className="w-full"
                />
              </div>

              {/* Min GT Score */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="slider-trust" className="text-[var(--text-secondary)]">
                    Min GT Trust Score
                  </label>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {controls.minTrustScore ?? 50} / 100
                  </span>
                </div>
                <input
                  id="slider-trust"
                  type="range"
                  min={10}
                  max={95}
                  step={5}
                  value={controls.minTrustScore ?? 50}
                  onChange={(e) =>
                    scheduleControlCompile({ ...controls, minTrustScore: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              {/* Max Top 10 Holders % */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="slider-holders" className="text-[var(--text-secondary)]">
                    Max Top-10 Holders
                  </label>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {controls.maxTop10HolderPercentage ?? 50}%
                  </span>
                </div>
                <input
                  id="slider-holders"
                  type="range"
                  min={10}
                  max={90}
                  step={5}
                  value={controls.maxTop10HolderPercentage ?? 50}
                  onChange={(e) =>
                    scheduleControlCompile({
                      ...controls,
                      maxTop10HolderPercentage: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>

              {/* Max Dev Holding % */}
              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="slider-dev" className="text-[var(--text-secondary)]">
                    Max Developer Wallet Share
                  </label>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {controls.maxDeveloperHoldingPercentage ?? 5}%
                  </span>
                </div>
                <input
                  id="slider-dev"
                  type="range"
                  min={1}
                  max={25}
                  step={1}
                  value={controls.maxDeveloperHoldingPercentage ?? 5}
                  onChange={(e) =>
                    scheduleControlCompile({
                      ...controls,
                      maxDeveloperHoldingPercentage: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </div>
            </div>

            {/* Authority & Security Toggles */}
            <div className="pt-3 border-t border-[var(--border-divider)] space-y-2.5">
              <span className="text-xs font-medium text-[var(--text-primary)] block">
                Token security guardrails
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(controls.blockMintAuthority)}
                    onChange={(e) =>
                      scheduleControlCompile({ ...controls, blockMintAuthority: e.target.checked })
                    }
                    className="rounded"
                  />
                  <span>Block Mint Authority</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(controls.blockFreezeAuthority)}
                    onChange={(e) =>
                      scheduleControlCompile({ ...controls, blockFreezeAuthority: e.target.checked })
                    }
                    className="rounded"
                  />
                  <span>Block Freeze Authority</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(controls.blockHoneypot)}
                    onChange={(e) =>
                      scheduleControlCompile({ ...controls, blockHoneypot: e.target.checked })
                    }
                    className="rounded"
                  />
                  <span>Block Honeypot</span>
                </label>
              </div>
            </div>

            {/* Allowed Venues */}
            <div className="pt-3 border-t border-[var(--border-divider)] space-y-2.5">
              <span className="text-xs font-medium text-[var(--text-primary)] block">
                Allowed Jupiter routing venues
              </span>
              <div className="flex flex-wrap gap-3">
                {VENUE_OPTIONS.map((venue) => {
                  const checked = (controls.allowedVenues ?? []).includes(venue);
                  return (
                    <label
                      key={venue}
                      className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleVenue(venue)}
                        className="rounded"
                      />
                      <span>{venue}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Right: Draft Review & Explicit Approval Gate */}
        <section className="lg:col-span-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-divider)]">
          <div className="p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Draft review and approval gate
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Draft changes remain inactive until you explicitly approve this policy revision.
              </p>
            </div>
            {compileResult ? (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono border ${
                  compileResult.valid
                    ? "bg-[var(--accent-emerald-surface)] border-[var(--accent-emerald-border)] text-[var(--accent-emerald)]"
                    : "bg-[var(--verdict-block-surface)] border-[var(--verdict-block-border)] text-[var(--verdict-block-text)]"
                }`}
              >
                {compileResult.valid ? "VALID DRAFT" : "INVALID DRAFT"}
              </span>
            ) : null}
          </div>

          <div className="p-5 space-y-4">
            {errorText ? (
              <div
                role="alert"
                className="rounded-md border border-[var(--verdict-block-border)] bg-[var(--verdict-block-surface)] px-3.5 py-2.5 text-xs text-[var(--verdict-block-text)] flex items-start gap-2"
              >
                <WarningCircle size={15} weight="regular" className="shrink-0 mt-0.5" />
                <span>{errorText}</span>
              </div>
            ) : null}

            {approvedBanner ? (
              <div className="rounded-md border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-surface)] px-3.5 py-3 text-xs text-[var(--text-primary)] space-y-1">
                <div className="flex items-center gap-2 font-semibold text-[var(--accent-emerald)]">
                  <SealCheck size={16} weight="regular" />
                  <span>Approved Policy revision "{approvedBanner.revision}" is now active</span>
                </div>
                <p className="text-[var(--text-secondary)]">
                  All subsequent evaluations in Firewall and Pool Scout now enforce this exact revision.
                </p>
                <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  Revision hash: {approvedBanner.hash}
                </p>
              </div>
            ) : null}

            {/* Unsupported Clauses Warning */}
            {compileResult && compileResult.unsupportedClauses.length > 0 ? (
              <div className="rounded-md border border-[var(--verdict-escalate-border)] bg-[var(--verdict-escalate-surface)] p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--verdict-escalate-text)]">
                  <Warning size={15} weight="regular" />
                  <span>
                    Unsupported clauses detected ({compileResult.unsupportedClauses.length}) — never silently dropped
                  </span>
                </div>
                <ul className="space-y-1.5 text-xs">
                  {compileResult.unsupportedClauses.map((item, idx) => (
                    <li key={idx} className="text-[var(--text-primary)]">
                      <span className="font-mono text-[var(--verdict-escalate-text)]">"{item.clause}"</span>
                      <span className="text-[var(--text-secondary)]"> — {item.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Advisories */}
            {compileResult && compileResult.advisories.length > 0 ? (
              <div className="rounded-md border border-[var(--verdict-escalate-border)] bg-[var(--verdict-escalate-surface)]/70 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--verdict-escalate-text)]">
                  <Info size={15} weight="regular" />
                  <span>Operator advisories</span>
                </div>
                {compileResult.advisories.map((adv, idx) => (
                  <p key={idx} className="text-xs text-[var(--text-primary)] leading-relaxed">
                    {adv}
                  </p>
                ))}
              </div>
            ) : null}

            {/* Validation Errors */}
            {compileResult && compileResult.validationErrors.length > 0 ? (
              <div className="rounded-md border border-[var(--verdict-block-border)] bg-[var(--verdict-block-surface)] p-3.5 space-y-1.5">
                <span className="text-xs font-semibold text-[var(--verdict-block-text)] block">
                  Schema validation errors
                </span>
                {compileResult.validationErrors.map((err, idx) => (
                  <p key={idx} className="text-xs font-mono text-[var(--verdict-block-text)]">
                    {err}
                  </p>
                ))}
              </div>
            ) : null}

            {/* Matched Clauses */}
            {compileResult && compileResult.matchedClauses.length > 0 ? (
              <div className="space-y-2">
                <span className="text-xs font-medium text-[var(--text-primary)] block">
                  Matched plain-English clauses ({compileResult.matchedClauses.length})
                </span>
                <ul className="divide-y divide-[var(--border-divider)] border-t border-b border-[var(--border-divider)]">
                  {compileResult.matchedClauses.map((match, idx) => (
                    <li key={idx} className="py-2 flex items-start justify-between gap-3 text-xs">
                      <div className="flex items-start gap-2 min-w-0">
                        <CheckCircle
                          size={14}
                          weight="regular"
                          className="text-[var(--accent-emerald)] shrink-0 mt-0.5"
                        />
                        <span className="text-[var(--text-primary)]">{match.summary}</span>
                      </div>
                      <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                        {match.ruleId}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!compileResult?.valid || approving}
                onClick={() => void handleApprove()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md text-xs font-semibold bg-[var(--accent-emerald)] hover:bg-[var(--accent-emerald-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-[var(--text-on-accent)] whitespace-nowrap transition-[background-color,transform] duration-150 active:scale-[0.98] cursor-pointer"
              >
                <ShieldCheck size={16} weight="bold" />
                <span>
                  {approving
                    ? "Approving..."
                    : isAlreadyActive
                      ? "Revision Approved & Active"
                      : "Approve Policy Revision"}
                </span>
              </button>

              <CopyButton
                text={draftJson}
                label="Copy Policy JSON"
                size="md"
                variant="default"
              />
            </div>

            {/* Draft Policy JSON Preview */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Validated DraftPolicy JSON ({compileResult?.draft.rules.length ?? 0} rules)</span>
                <span className="font-mono text-[11px]">CLI: --policy policy.json</span>
              </div>
              <pre className="font-mono text-[11px] text-[var(--text-secondary)] bg-[var(--bg-code)] border border-[var(--border-subtle)] rounded-md p-3.5 overflow-x-auto max-h-96 leading-relaxed">
                {draftJson || "Compiling draft..."}
              </pre>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
