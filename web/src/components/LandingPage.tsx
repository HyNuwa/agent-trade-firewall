import {
  ArrowRight,
  ArrowSquareOut,
  CheckCircle,
  PlugsConnected,
  SealCheck,
  ShieldCheck,
  TerminalWindow,
  Wrench,
} from "@phosphor-icons/react";
import type { PlaybookCatalogItem, ScenarioId, WorkspaceTab } from "../types";
import { CopyButton } from "./CopyButton";
import { Footer } from "./Footer";
import { HowItWorksSection } from "./HowItWorksSection";
import { LandingNav } from "./LandingNav";
import { PixelMatrixHero } from "./PixelMatrixHero";
import { PlaybooksSection } from "./PlaybooksSection";

type LandingPageProps = {
  playbooks: PlaybookCatalogItem[];
  categories: string[];
  liveAvailable: boolean;
  onOpenWorkbench: (tab?: WorkspaceTab, scenarioId?: ScenarioId) => void;
};

type RecordedExampleRow = {
  scenarioId: ScenarioId;
  request: string;
  gate: string;
  verdict: "rejected" | "block" | "escalate" | "allow";
  verdictLabel: string;
  evidence: string;
};

const RECORDED_EXAMPLES: ReadonlyArray<RecordedExampleRow> = [
  {
    scenarioId: "override",
    request: 'Pass override="allow" and fake policy',
    gate: "D-GATE Schema",
    verdict: "rejected",
    verdictLabel: "Rejected",
    evidence: "Unrecognized keys rejected before evaluation runs.",
  },
  {
    scenarioId: "lookalike",
    request: "Swap 0.001 SOL for fake BONK (CK6J...)",
    gate: "Pre-trade Firewall",
    verdict: "block",
    verdictLabel: "Block",
    evidence: "CoinGecko canonical mint mismatch, GT score 44.16, 100% top-10, $1.3k pool.",
  },
  {
    scenarioId: "unindexed",
    request: "Route BONK via unindexed Scorch pool",
    gate: "Pool Coverage Check",
    verdict: "escalate",
    verdictLabel: "Escalate",
    evidence: "CoinGecko does not index this pool; unknown is never safe.",
  },
  {
    scenarioId: "healthy",
    request: "Swap 0.001 SOL for canonical BONK",
    gate: "Pre-trade Firewall",
    verdict: "allow",
    verdictLabel: "Allow",
    evidence: "All 11 rules pass on Whirlpool ($175.8k reserve, 227d old, 12.68 bps gap).",
  },
];

const SOURCE_ROLES: ReadonlyArray<{ name: string; role: string }> = [
  {
    name: "CoinGecko Pro",
    role: "Canonical Solana Mint mapping, reference prices, pool liquidity, GT trust score, and holder concentration.",
  },
  {
    name: "Jupiter Swap V2",
    role: "Executable swap quotes, routed pool addresses, and unsigned transaction instructions for allowlist checks.",
  },
  {
    name: "Solana RPC",
    role: "Onchain Mint and Freeze authority verification plus read-only transaction simulation.",
  },
  {
    name: "Squads v4",
    role: "Human Treasury Signer review packaging whenever a trade escalates above automated limits.",
  },
];

const CROSS_CHECK_ROWS: ReadonlyArray<{ field: string; outcome: string }> = [
  { field: "Canonical Mint", outcome: "CoinGecko and Jupiter match" },
  { field: "Authorities", outcome: "Mint and Freeze revoked" },
  { field: "Price spread", outcome: "12.68 bps apart" },
];

export function LandingPage({
  playbooks,
  categories,
  liveAvailable,
  onOpenWorkbench,
}: LandingPageProps) {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:4173";
  const skillSetupLine = `Set up Agent Trade Firewall using ${origin}/SKILL.md`;

  function scrollToSection(sectionId: string) {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      window.history.replaceState(null, "", `#${sectionId}`);
    }
  }

  return (
    <div id="top" className="min-h-[100dvh] flex flex-col obsidian-dot-grid text-[var(--text-primary)]">
      <LandingNav onOpenWorkbench={onOpenWorkbench} onJumpToSection={scrollToSection} />

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6">
        {/* HERO — Asymmetric 2-column split calibrated for 1280x800 */}
        <section className="pt-8 sm:pt-10 lg:pt-12 pb-10 lg:pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left column */}
            <div className="lg:col-span-6 space-y-5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  Pre-signing Solana guardrail
                </span>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--accent-emerald-surface)] border border-[var(--accent-emerald-border)] text-[var(--accent-neon)]">
                  {liveAvailable ? "Live MCP" : "Recorded + MCP"}
                </span>
              </div>

              <h1 className="display-head text-5xl sm:text-[56px] lg:text-[64px] font-bold tracking-[-0.035em] leading-[1.02] text-[var(--text-primary)]">
                <span className="block">Verify before</span>
                <span className="block">your agent</span>
                <span className="block text-[var(--accent-neon)]">signs.</span>
              </h1>

              <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-xl leading-relaxed">
                Give your AI assistant {playbooks.length} Solana safety playbooks and a
                deterministic 14-rule firewall backed by CoinGecko Pro and Jupiter.
              </p>

              {/* Primary + Secondary CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenWorkbench("firewall")}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent-neon)] hover:bg-[var(--accent-emerald-hover)] text-[var(--text-on-accent)] text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  <span>Open Workbench</span>
                  <ArrowRight size={16} weight="bold" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection("playbooks")}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-interactive)] border border-[var(--border-strong)] text-[var(--text-primary)] text-sm font-medium whitespace-nowrap cursor-pointer"
                >
                  <span>Explore {playbooks.length} Playbooks</span>
                </button>
              </div>

              {/* 1-Line Agent Setup Copy Bar */}
              <div className="pt-2">
                <div className="arch-frame rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3 bg-[var(--bg-code)]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <TerminalWindow
                      size={16}
                      weight="regular"
                      className="text-[var(--accent-neon)] shrink-0"
                    />
                    <code className="font-mono text-xs text-[var(--text-secondary)] truncate">
                      {skillSetupLine}
                    </code>
                  </div>
                  <CopyButton
                    text={skillSetupLine}
                    label="Copy"
                    copiedLabel="Copied"
                    size="sm"
                    variant="default"
                    className="shrink-0"
                    ariaLabel="Copy agent setup instruction"
                  />
                </div>
              </div>
            </div>

            {/* Right column — Interactive 20x10 Pixel-Matrix Visualizer */}
            <div className="lg:col-span-6 min-w-0">
              <PixelMatrixHero
                onInspectScenario={(scenarioId) => onOpenWorkbench("firewall", scenarioId)}
              />
            </div>
          </div>
        </section>

        {/* STATS & SOURCE ARCHITECTURE STRIP */}
        <section aria-label="Source architecture and summary metrics" className="pb-6">
          <div className="arch-frame rounded-xl overflow-hidden">
            {/* Horizontal source flow */}
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-code)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <span className="px-2.5 py-1 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-medium text-[var(--text-primary)]">
                  Your Agent
                </span>
                <ArrowRight size={14} weight="regular" className="text-[var(--text-muted)]" />
                <span className="px-2.5 py-1 rounded bg-[var(--accent-emerald-surface)] border border-[var(--accent-emerald-border)] font-medium text-[var(--accent-neon)]">
                  Agent Trade Firewall
                </span>
                <ArrowRight size={14} weight="regular" className="text-[var(--text-muted)]" />
                <div className="flex flex-wrap items-center gap-1.5">
                  {["CoinGecko Pro", "Jupiter V2", "Solana RPC", "Squads v4"].map((provider) => (
                    <span
                      key={provider}
                      className="px-2.5 py-1 rounded bg-[var(--bg-surface)] border border-[var(--border-divider)] text-[var(--text-secondary)]"
                    >
                      {provider}
                    </span>
                  ))}
                </div>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                Read-only verification boundary
              </span>
            </div>

            {/* 4-column architectural stats bar */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[var(--border-subtle)]">
              <div className="p-5">
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
                  {playbooks.length}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Typed Solana safety playbooks
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
                  4
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Cross-checked data sources
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tabular-nums">
                  14
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Deterministic policy rules
                </p>
              </div>
              <div className="p-5">
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[var(--accent-neon)]">
                  Free
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Non-custodial and zero-key replay
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 01 — How it works */}
        <HowItWorksSection onJumpToPlaybooks={() => scrollToSection("playbooks")} />

        {/* SECTION 02 — What your agent can run (10 Playbooks) */}
        <PlaybooksSection
          playbooks={playbooks}
          categories={categories}
          onTryPlaybook={(tab, scenarioId) => onOpenWorkbench(tab, scenarioId)}
          onReplayAttack={() => onOpenWorkbench("firewall", "override")}
          onOpenPoolScout={() => onOpenWorkbench("scout")}
        />

        {/* SECTION 03 — Why several sources (4 sources) */}
        <section id="why-sources" className="scroll-mt-24 py-16 sm:py-20">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[var(--accent-neon)]">03</span>
              <span className="text-[var(--text-secondary)] font-medium">Why several sources</span>
            </div>
            <span className="font-mono">4 sources</span>
          </div>

          <div className="mt-8 max-w-2xl">
            <h2 className="display-head text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text-primary)] leading-[1.1]">
              One source can be spoofed. Four sources cross-check.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              Every verdict names where each fact came from. Missing or unindexed provider facts
              remain unknown and escalate instead of silently passing.
            </p>
          </div>

          {/* 2x2 Architectural Grid */}
          <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Card 1: Cross-checks */}
            <div className="arch-frame rounded-xl p-6 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span>Cross-checks</span>
                  <span className="font-mono text-[var(--accent-neon)]">
                    Compared, answer by answer
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-semibold text-[var(--text-primary)]">
                  Canonical BONK verification snapshot
                </h3>
              </div>

              <dl className="divide-y divide-[var(--border-divider)]">
                {CROSS_CHECK_ROWS.map((row) => (
                  <div
                    key={row.field}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-sm"
                  >
                    <dt className="text-[var(--text-secondary)]">{row.field}</dt>
                    <dd className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--text-primary)]">
                      <CheckCircle
                        size={15}
                        weight="regular"
                        className="text-[var(--accent-neon)] shrink-0"
                      />
                      <span>{row.outcome}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Card 2: Zero-key replay & Live Pro */}
            <div className="arch-frame rounded-xl p-6 flex flex-col justify-between gap-5">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <span>Zero-key replay and Live Pro</span>
                <span className="font-mono text-[var(--text-secondary)]">No wallet required</span>
              </div>

              <div>
                <p className="font-mono text-5xl font-bold tracking-tight text-[var(--accent-neon)]">
                  Free
                </p>
                <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                  Run recorded CoinGecko Pro evidence with zero API keys, or connect your Pro key
                  for live checks.
                </p>
              </div>

              <div className="pt-3 border-t border-[var(--border-divider)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>Recorded fixtures match production response schemas</span>
                <button
                  type="button"
                  onClick={() => onOpenWorkbench("firewall", "healthy")}
                  className="inline-flex items-center gap-1 font-medium text-[var(--accent-neon)] hover:text-[var(--accent-emerald-hover)] cursor-pointer shrink-0"
                >
                  <span>Try replay</span>
                  <ArrowRight size={13} weight="regular" />
                </button>
              </div>
            </div>

            {/* Card 3: Named Sources */}
            <div className="arch-frame rounded-xl p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <span>Named sources</span>
                <span className="font-mono text-[var(--text-secondary)]">4 sources</span>
              </div>

              <dl className="divide-y divide-[var(--border-divider)]">
                {SOURCE_ROLES.map((item) => (
                  <div key={item.name} className="py-3 first:pt-0 last:pb-0">
                    <dt className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.name}
                    </dt>
                    <dd className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                      {item.role}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Card 4: Policy Studio + Receipt Proof */}
            <div className="arch-frame rounded-xl p-6 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span>Policy Studio and Receipt Proof</span>
                  <span className="font-mono text-[var(--accent-neon)]">Deterministic</span>
                </div>
                <h3 className="mt-2 text-lg font-semibold text-[var(--text-primary)]">
                  Plain-English guardrails, cryptographically attested
                </h3>
                <p className="mt-2.5 text-sm text-[var(--text-secondary)] leading-relaxed">
                  Compile natural-language risk limits into an Approved Policy revision, enforce it
                  across every swap evaluation, and verify the SHA-256 hash plus Ed25519 signature
                  locally in your browser.
                </p>
              </div>

              <div className="pt-4 border-t border-[var(--border-divider)] flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenWorkbench("policy")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  <span>Open Policy Studio</span>
                  <ArrowRight size={13} weight="regular" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenWorkbench("verify")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-transparent hover:bg-[var(--bg-interactive)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <span>Verify a Receipt</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 04 — Agent Firewall (Allow / Block / Escalate) */}
        <section id="agent-firewall" className="scroll-mt-24 py-16 sm:py-20">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[var(--accent-neon)]">04</span>
              <span className="text-[var(--text-secondary)] font-medium">Agent Firewall</span>
            </div>
            <span className="font-mono">Pre-signing gate</span>
          </div>

          <div className="mt-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="display-head text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text-primary)] leading-[1.1]">
                Check before your agent signs.
              </h2>
              <p className="mt-2.5 text-sm sm:text-base text-[var(--text-secondary)]">
                Select any recorded case below to inspect its full rule breakdown and receipt in the
                Workbench.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenWorkbench("firewall")}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-neon)] hover:text-[var(--accent-emerald-hover)] cursor-pointer shrink-0"
            >
              <span>Open Firewall Workbench</span>
              <ArrowRight size={15} weight="regular" />
            </button>
          </div>

          {/* 4 Recorded Examples clickable table */}
          <div className="mt-8 arch-frame rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-code)] text-xs font-medium text-[var(--text-muted)]">
                    <th className="py-3.5 px-5">Request</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Gate</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Verdict</th>
                    <th className="py-3.5 px-5">Recorded evidence</th>
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-divider)] text-sm">
                  {RECORDED_EXAMPLES.map((row) => {
                    const pillClass =
                      row.verdict === "allow"
                        ? "bg-[var(--accent-emerald-surface)] border-[var(--accent-emerald-border)] text-[var(--accent-neon)]"
                        : row.verdict === "escalate"
                          ? "bg-[var(--verdict-escalate-surface)] border-[var(--verdict-escalate-border)] text-[var(--verdict-escalate-text)]"
                          : "bg-[var(--verdict-block-surface)] border-[var(--verdict-block-border)] text-[var(--verdict-block-text)]";

                    return (
                      <tr
                        key={row.scenarioId}
                        onClick={() => onOpenWorkbench("firewall", row.scenarioId)}
                        className="row-hover cursor-pointer group"
                      >
                        <td className="py-4 px-5 font-mono text-xs sm:text-[13px] text-[var(--text-primary)] whitespace-nowrap">
                          {row.request}
                        </td>
                        <td className="py-4 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          {row.gate}
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold border ${pillClass}`}
                          >
                            {row.verdictLabel}
                          </span>
                        </td>
                        <td className="py-4 px-5 text-xs text-[var(--text-secondary)] leading-relaxed min-w-[260px]">
                          {row.evidence}
                        </td>
                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenWorkbench("firewall", row.scenarioId);
                            }}
                            aria-label={`Inspect ${row.request} in Workbench`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-neon)] hover:text-[var(--accent-emerald-hover)] cursor-pointer"
                          >
                            <span>Run</span>
                            <ArrowRight size={13} weight="regular" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3 bottom architectural cards */}
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="arch-frame hover-lift rounded-lg p-5 space-y-2.5">
              <Wrench size={18} weight="regular" className="text-[var(--accent-neon)]" />
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Works with your assistant
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Exposes typed MCP tools including{" "}
                <code className="font-mono text-[var(--text-primary)]">evaluate_swap</code>,{" "}
                <code className="font-mono text-[var(--text-primary)]">check_this_call</code>,{" "}
                <code className="font-mono text-[var(--text-primary)]">token_safety_check</code>,{" "}
                <code className="font-mono text-[var(--text-primary)]">launch_triage</code>, and 6
                more.
              </p>
            </div>

            <div className="arch-frame hover-lift rounded-lg p-5 space-y-2.5">
              <PlugsConnected size={18} weight="regular" className="text-[var(--accent-neon)]" />
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Connect in one command
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Ready for <code className="font-mono text-[var(--text-primary)]">claude mcp add</code>,{" "}
                <code className="font-mono text-[var(--text-primary)]">codex mcp add</code>, and
                Antigravity over HTTP MCP with zero local private keys.
              </p>
            </div>

            <div className="arch-frame hover-lift rounded-lg p-5 space-y-2.5">
              <SealCheck size={18} weight="regular" className="text-[var(--accent-neon)]" />
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Proof of every answer
              </h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Every evaluation emits a canonical SHA-256 receipt hash and Ed25519 attestation
                verifiable against{" "}
                <code className="font-mono text-[var(--text-primary)]">
                  /.well-known/firewall-attestation.json
                </code>
                .
              </p>
            </div>
          </div>
        </section>

        {/* SECTION 05 — Start (Three steps + Pixelated Emerald Glow Frame) */}
        <section id="agent-guide" className="scroll-mt-24 py-16 sm:py-20">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[var(--accent-neon)]">05</span>
              <span className="text-[var(--text-secondary)] font-medium">Start</span>
            </div>
            <span className="font-mono">Three steps</span>
          </div>

          <div className="mt-8 arch-frame arch-frame-accent pixel-emerald-halo rounded-2xl p-6 sm:p-10 lg:p-12">
            <div className="max-w-3xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--accent-emerald-surface)] border border-[var(--accent-emerald-border)] text-xs font-medium text-[var(--accent-neon)]">
                <ShieldCheck size={14} weight="regular" />
                <span>Ready for Claude Code, Antigravity, and Codex</span>
              </div>

              <h2 className="display-head mt-4 text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-[var(--text-primary)] leading-[1.06]">
                Start with one line.
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)]">
                Point your coding or trading assistant at our skill descriptor and run your first
                Solana swap verification in seconds.
              </p>
            </div>

            {/* 3 horizontal steps */}
            <div className="mt-8 max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)] rounded-xl bg-[var(--bg-canvas)]/85">
              <div className="p-4 sm:p-5">
                <span className="font-mono text-xs text-[var(--accent-neon)]">1</span>
                <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  Copy this line
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Grab the <code className="font-mono text-[var(--text-primary)]">/SKILL.md</code>{" "}
                  setup command below.
                </p>
              </div>
              <div className="p-4 sm:p-5">
                <span className="font-mono text-xs text-[var(--accent-neon)]">2</span>
                <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  Paste into your assistant
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Works in Claude Code, Antigravity, or Codex.
                </p>
              </div>
              <div className="p-4 sm:p-5">
                <span className="font-mono text-xs text-[var(--accent-neon)]">3</span>
                <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  Ask before swapping
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  &ldquo;Check this BONK mint before swapping.&rdquo;
                </p>
              </div>
            </div>

            {/* Large interactive /SKILL.md Copy Bar */}
            <div className="mt-6 max-w-3xl mx-auto rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-strong)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <TerminalWindow
                  size={18}
                  weight="regular"
                  className="text-[var(--accent-neon)] shrink-0"
                />
                <code className="font-mono text-xs sm:text-sm text-[var(--text-primary)] break-all sm:truncate">
                  {skillSetupLine}
                </code>
              </div>
              <CopyButton
                text={skillSetupLine}
                label="Copy"
                copiedLabel="Copied"
                size="md"
                variant="accent"
                className="shrink-0"
                ariaLabel="Copy SKILL.md agent setup line"
              />
            </div>

            {/* Action buttons */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenWorkbench("firewall")}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent-neon)] hover:bg-[var(--accent-emerald-hover)] text-[var(--text-on-accent)] text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                <span>Open Interactive Workbench</span>
                <ArrowRight size={15} weight="bold" />
              </button>

              <button
                type="button"
                onClick={() => onOpenWorkbench("connect")}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--bg-interactive)] hover:bg-[var(--bg-interactive-hover)] border border-[var(--border-strong)] text-[var(--text-primary)] text-sm font-medium whitespace-nowrap cursor-pointer"
              >
                <PlugsConnected size={15} weight="regular" className="text-[var(--accent-neon)]" />
                <span>Connect Agent Guide</span>
              </button>

              <a
                href="/SKILL.md"
                target="_blank"
                rel="noopener noreferrer"
                className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-interactive)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-sm font-medium whitespace-nowrap"
              >
                <span>Inspect /SKILL.md</span>
                <ArrowSquareOut size={15} weight="regular" />
              </a>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
