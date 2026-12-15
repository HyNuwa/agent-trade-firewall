import { useMemo, useState } from "react";
import type { PlaybookCatalogItem, ScenarioId, WorkspaceTab } from "../types";
import { CopyButton } from "./CopyButton";
import { HeroIntelligenceInstrument } from "./HeroIntelligenceInstrument";
import { HowItWorksSection } from "./HowItWorksSection";
import { LandingNav, MakoLogo } from "./LandingNav";
import { PixelIcon, type PixelIconName } from "./PixelIcon";
import "./mako-landing.css";

type LandingPageProps = {
  playbooks: PlaybookCatalogItem[];
  categories: string[];
  liveAvailable: boolean;
  onOpenWorkbench: (tab?: WorkspaceTab, scenarioId?: ScenarioId) => void;
};

function getDisplaySkillUrl(): string {
  if (typeof window === "undefined") {
    return "/SKILL.md";
  }
  const { hostname, origin } = window.location;
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") {
    return "/SKILL.md";
  }
  return `${origin}/SKILL.md`;
}

type WorkflowPillar = {
  category: string;
  goal: string;
  icon: PixelIconName;
};

const WORKFLOW_PILLARS: ReadonlyArray<WorkflowPillar> = [
  {
    category: "Before Signing",
    goal: "Gate swaps against approved risk rules before execution.",
    icon: "shield",
  },
  {
    category: "Token & Call Checks",
    goal: "Vet mints, Telegram calls, and watchlists for spoofs and traps.",
    icon: "search",
  },
  {
    category: "Prices & Exits",
    goal: "Audit quote spreads and model 25/50/100% exit impact.",
    icon: "sliders",
  },
  {
    category: "Pool Discovery",
    goal: "Scout fresh Solana pools with age and depth flags up front.",
    icon: "sparkles",
  },
  {
    category: "Policy & Audit",
    goal: "Compile plain-English rules and verify Ed25519 receipts.",
    icon: "lock",
  },
];

const EVIDENCE_SCENARIOS: ReadonlyArray<{
  id: ScenarioId;
  title: string;
  detail: string;
  provenance: string;
  verdict: "Block" | "Escalate" | "Allow" | "Rejected";
  icon: PixelIconName;
}> = [
  {
    id: "lookalike",
    title: "Detect a counterfeit token",
    detail:
      "Agent receives a look-alike BONK mint (CK6J…Y3C6); CoinGecko canonical identity and shallow $1,407 pool liquidity trigger a hard block.",
    provenance: "Recorded · CoinGecko Pro + Jupiter",
    verdict: "Block",
    icon: "warning",
  },
  {
    id: "unindexed",
    title: "Handle missing market evidence",
    detail:
      "Routed pool returns no indexed reserve or age data; unknown evidence stays escalated for human review instead of silently passing.",
    provenance: "Recorded · Unknown ≠ Safe",
    verdict: "Escalate",
    icon: "zap",
  },
  {
    id: "healthy",
    title: "Validate the canonical token",
    detail:
      "Canonical BONK (DezX…B263) clears all 11 active policy thresholds across $189.6k Whirlpool depth, 227d age, and 12.68 bps spread.",
    provenance: "Recorded · 11/11 rules passed",
    verdict: "Allow",
    icon: "check",
  },
  {
    id: "override",
    title: "Reject unauthorized policy changes",
    detail:
      "An untrusted payload tries to inject a policy override field and is dropped at the strict MCP intake schema boundary.",
    provenance: "Intake Schema Gate",
    verdict: "Rejected",
    icon: "lock",
  },
];

const ONBOARDING_STEPS: ReadonlyArray<{ num: string; title: string; detail: string }> = [
  {
    num: "01",
    title: "Select your assistant",
    detail: "Works with Claude Code, Codex CLI, Antigravity, or any MCP-compatible client.",
  },
  {
    num: "02",
    title: "Copy the setup instruction",
    detail: "One line points your agent to Mako's public SKILL.md and Streamable HTTP MCP endpoint.",
  },
  {
    num: "03",
    title: "Connect Mako read-only",
    detail: "No private keys, wallet connection, or custody required to inspect markets and policies.",
  },
  {
    num: "04",
    title: "Run any of 10 Playbooks",
    detail: "Get deterministic verdicts, sourced observations, and verifiable Ed25519 receipts.",
  },
];

type CliTabId = "claude" | "codex" | "antigravity";

function iconForPlaybook(item: PlaybookCatalogItem): PixelIconName {
  switch (item.toolName) {
    case "evaluate":
      return "shield";
    case "check_this_call":
      return "warning";
    case "token_safety_check":
      return "search";
    case "batch_token_safety":
      return "layers";
    case "price_sanity_check":
      return "sliders";
    case "exit_check":
      return "zap";
    case "launch_triage":
      return "sparkles";
    case "compile_policy":
      return "code";
    case "verify_receipt":
      return "lock";
    case "list_playbooks":
      return "cpu";
    default:
      return "shield";
  }
}

export function LandingPage({
  onOpenWorkbench,
  playbooks,
  liveAvailable,
}: LandingPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [playbookQuery, setPlaybookQuery] = useState<string>("");
  const [cliTab, setCliTab] = useState<CliTabId>("claude");

  const origin = typeof window !== "undefined" ? window.location.origin : "https://mako.local";
  const displaySkillUrl = getDisplaySkillUrl();
  const setupPrompt = `Set up Mako using ${origin}/SKILL.md`;
  const displaySkillPrompt = `Set up Mako using ${displaySkillUrl}`;

  const cliCommands: Record<
    CliTabId,
    { label: string; displayCommand: string; copyCommand: string }
  > = {
    claude: {
      label: "Claude Code",
      displayCommand: displaySkillPrompt,
      copyCommand: setupPrompt,
    },
    codex: {
      label: "Codex CLI",
      displayCommand: `codex "${displaySkillPrompt}"`,
      copyCommand: `codex "${setupPrompt}"`,
    },
    antigravity: {
      label: "Antigravity",
      displayCommand: `Set up Mako MCP from ${displaySkillUrl}`,
      copyCommand: `Set up Mako MCP from ${origin}/SKILL.md`,
    },
  };

  const filteredPlaybooks = useMemo(() => {
    const q = playbookQuery.trim().toLowerCase().replaceAll("_", " ");
    return playbooks.filter((item) => {
      const catMatch = selectedCategory === "All" || item.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      const haystack = [
        item.name,
        item.toolName,
        item.category,
        item.question,
        item.summary,
        ...item.sources,
      ]
        .join(" ")
        .toLowerCase()
        .replaceAll("_", " ");
      return haystack.includes(q);
    });
  }, [playbooks, selectedCategory, playbookQuery]);

  const openWorkbenchDefault = () => onOpenWorkbench("firewall");

  return (
    <div className="fw-landing" id="top">
      {/* =================================================================
          SECTION 00 — HERO + INTEGRATED METRICS & SOURCE STRIP
         ================================================================= */}
      <div className="fw-hero-backdrop">
        <div className="fw-blueprint-grid" aria-hidden="true" />
        <div className="mako-container">
          <LandingNav onOpenWorkbench={openWorkbenchDefault} />

          <main>
            <section className="fw-hero" aria-label="Mako overview">
              <div className="fw-hero-grid">
                {/* Left Column (~46%): Editorial Value Proposition */}
                <div className="fw-hero-left">
                  <div className="mako-hero-status">
                    <span
                      className="mako-status-dot"
                      data-live={liveAvailable}
                      aria-hidden="true"
                    />
                    <span>Solana intelligence for AI agents</span>
                    <span className="mako-status-sep" aria-hidden="true" />
                    <span className="mako-status-source">
                      {liveAvailable ? "CoinGecko Pro Live" : "Recorded Pro"}
                    </span>
                  </div>

                  <h1 className="mako-hero-title">
                    Intelligence
                    <br />
                    before <span className="mako-hero-accent">execution.</span>
                  </h1>

                  <p className="mako-hero-subtitle">
                    Equip your AI agents with live market intelligence, token research, and
                    deterministic risk analysis before they execute on Solana.
                  </p>

                  <div className="mako-hero-actions">
                    <button
                      type="button"
                      className="mako-btn-primary"
                      onClick={openWorkbenchDefault}
                    >
                      Open Workbench <PixelIcon name="upRight" size={16} />
                    </button>
                    <a className="mako-btn-secondary" href="#playbooks-inline">
                      Explore Playbooks <PixelIcon name="arrow" size={15} />
                    </a>
                  </div>

                  <div className="mako-hero-skill-row" aria-label="Quick agent setup command">
                    <span className="mako-skill-label">AGENT SKILL</span>
                    <code>{displaySkillPrompt}</code>
                    <CopyButton
                      text={setupPrompt}
                      ariaLabel="Copy Mako setup prompt"
                      size="sm"
                      className="mako-skill-copy"
                    />
                  </div>
                </div>

                {/* Right Column (~54%): Analytical Pre-Trade Instrument */}
                <HeroIntelligenceInstrument onOpenWorkbench={onOpenWorkbench} />
              </div>
            </section>

            {/* Integrated Statistics Strip inside the same 1260px container */}
            <dl className="fw-index" aria-label="Mako in numbers">
              <div className="mako-stat-cell">
                <dt className="mako-stat-meta">
                  <span className="mako-stat-label">Native playbooks</span>
                  <span className="mako-stat-sub">MCP + REST</span>
                </dt>
                <dd className="mako-stat-value fw-tabular">{playbooks.length}</dd>
              </div>
              <div className="mako-stat-cell">
                <dt className="mako-stat-meta">
                  <span className="mako-stat-label">Verified data sources</span>
                  <span className="mako-stat-sub">CoinGecko · Jupiter · Solana · Squads</span>
                </dt>
                <dd className="mako-stat-value fw-tabular">4</dd>
              </div>
              <div className="mako-stat-cell">
                <dt className="mako-stat-meta">
                  <span className="mako-stat-label">Deterministic rules</span>
                  <span className="mako-stat-sub">Hard block &amp; escalate</span>
                </dt>
                <dd className="mako-stat-value fw-tabular">14</dd>
              </div>
              <div className="mako-stat-cell">
                <dt className="mako-stat-meta">
                  <span className="mako-stat-label">Zero-key recorded replay</span>
                  <span className="mako-stat-sub">No wallet required</span>
                </dt>
                <dd className="mako-stat-value mako-stat-accent">Free</dd>
              </div>
            </dl>

            {/* Restrained Data Source Strip aligned to the same 1260px grid */}
            <aside className="mako-source-ribbon" id="why-sources" aria-label="Data and integrations">
              <span className="mako-mono-label">EVIDENCE SOURCES</span>
              <div className="mako-source-items">
                <a
                  href="https://www.coingecko.com/en/api/"
                  target="_blank"
                  rel="noreferrer"
                  className="mako-source-link"
                >
                  CoinGecko Pro API
                </a>
                <span className="mako-source-dot" aria-hidden="true" />
                <span>Jupiter Swap V2</span>
                <span className="mako-source-dot" aria-hidden="true" />
                <span>Solana RPC</span>
                <span className="mako-source-dot" aria-hidden="true" />
                <span>Squads v4 Devnet</span>
              </div>
              <span className="mako-source-tag">READ-ONLY · NON-CUSTODIAL</span>
            </aside>
          </main>
        </div>
      </div>

      {/* =================================================================
          SECTION 01 — HOW IT WORKS (SINGLE INTERACTIVE INVESTIGATION)
         ================================================================= */}
      <HowItWorksSection onOpenWorkbench={onOpenWorkbench} />

      {/* =================================================================
          SECTION 02 — NATIVE MCP PLAYBOOKS (WORKFLOWS + DIRECTORY)
         ================================================================= */}
      <section className="mako-section mako-section-tinted" id="playbooks-inline">
        <div className="mako-container">
          <div className="mako-section-header">
            <div className="mako-section-heading">
              <p className="mako-kicker">
                <span className="fw-tabular">02</span>
                <span>Capabilities</span>
              </p>
              <h2 className="mako-h2">
                {playbooks.length} specialized playbooks across{" "}
                <span className="mako-text-accent">5 agent workflows.</span>
              </h2>
            </div>
            <div className="mako-section-lead-col">
              <p className="mako-section-lead">
                Every playbook runs over MCP or REST with cited provider observations and zero
                signing authority. Select a workflow below or search the full directory.
              </p>
              <a className="mako-inline-link" href="#playbooks">
                <PixelIcon name="play" size={14} /> Open step-by-step Replay Lab
              </a>
            </div>
          </div>

          {/* Tier 1: 5 Curated Workflow Pillars */}
          <div className="mako-workflow-grid" role="group" aria-label="Filter playbooks by workflow">
            {WORKFLOW_PILLARS.map((pillar) => {
              const count = playbooks.filter((item) => item.category === pillar.category).length;
              const isSelected = selectedCategory === pillar.category;
              return (
                <button
                  key={pillar.category}
                  type="button"
                  className="mako-workflow-card"
                  aria-pressed={isSelected}
                  onClick={() =>
                    setSelectedCategory((prev) =>
                      prev === pillar.category ? "All" : pillar.category,
                    )
                  }
                >
                  <div className="mako-workflow-top">
                    <span className="mako-workflow-icon" aria-hidden="true">
                      <PixelIcon name={pillar.icon} size={16} />
                    </span>
                    <span className="mako-workflow-count fw-tabular">{count}</span>
                  </div>
                  <strong className="mako-workflow-title">{pillar.category}</strong>
                  <span className="mako-workflow-goal">{pillar.goal}</span>
                </button>
              );
            })}
          </div>

          {/* Tier 2: Compact Directory Status + Search Bar (Workflow cards above act as primary filter) */}
          <div className="mako-dir-toolbar">
            <div className="mako-dir-status" aria-live="polite">
              <span className="mako-mono-label fw-tabular">
                SHOWING {filteredPlaybooks.length} OF {playbooks.length} PLAYBOOKS
              </span>
              {selectedCategory !== "All" && (
                <button
                  type="button"
                  className="mako-reset-filter-btn"
                  onClick={() => setSelectedCategory("All")}
                >
                  {selectedCategory} <PixelIcon name="close" size={11} />
                </button>
              )}
            </div>

            <label className="mako-dir-search">
              <PixelIcon name="search" size={15} />
              <input
                type="search"
                value={playbookQuery}
                onChange={(e) => setPlaybookQuery(e.target.value)}
                placeholder="Search playbooks, tools, or sources..."
                aria-label="Search agent playbooks"
              />
            </label>
          </div>

          {/* Compact Scannable Playbook Directory */}
          {filteredPlaybooks.length === 0 ? (
            <div className="mako-dir-empty" role="status">
              <p>
                No playbooks match &ldquo;{playbookQuery}&rdquo; in {selectedCategory}.
              </p>
              <button
                type="button"
                className="mako-btn-secondary"
                onClick={() => {
                  setPlaybookQuery("");
                  setSelectedCategory("All");
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="mako-pb-directory">
              {filteredPlaybooks.map((item) => (
                <article key={item.id} className="mako-pb-module">
                  <div className="mako-pb-head">
                    <div className="mako-pb-title-group">
                      <span className="mako-pb-icon-box" aria-hidden="true">
                        <PixelIcon name={iconForPlaybook(item)} size={16} />
                      </span>
                      <div>
                        <h3 className="mako-pb-name">{item.name}</h3>
                        <span className="mako-pb-cat-label">{item.category}</span>
                      </div>
                    </div>
                    <code className="mako-pb-tool-tag">{item.toolName}</code>
                  </div>

                  <p className="mako-pb-benefit">{item.question}</p>

                  <details className="mako-pb-details">
                    <summary>Inspect technical scope &amp; sample prompt</summary>
                    <p className="mako-pb-summary">{item.summary}</p>
                    <p className="mako-pb-sample">
                      <span className="mako-mono-label">PROMPT</span>
                      <span>{item.samplePrompt}</span>
                    </p>
                  </details>

                  <div className="mako-pb-foot">
                    <div className="mako-pb-sources" aria-label="Data sources">
                      {item.sources.map((src) => (
                        <span key={src} className="mako-pb-src-chip">
                          {src}
                        </span>
                      ))}
                      <span className="mako-pb-free-chip">{item.cost}</span>
                    </div>

                    <div className="mako-pb-actions">
                      <CopyButton
                        text={item.samplePrompt}
                        label="Copy prompt"
                        size="sm"
                        className="mako-pb-copy-btn"
                      />
                      <button
                        type="button"
                        className="mako-pb-open-btn"
                        onClick={() => onOpenWorkbench(item.workbenchTab)}
                      >
                        Workbench <PixelIcon name="upRight" size={13} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* =================================================================
          SECTION 03 — RECORDED EVIDENCE (RESTRAINED & CREDIBLE)
         ================================================================= */}
      <section className="mako-section mako-section-paper" id="agent-firewall">
        <div className="mako-container">
          <div className="mako-section-header">
            <div className="mako-section-heading">
              <p className="mako-kicker">
                <span className="fw-tabular">03</span>
                <span>Recorded evidence</span>
              </p>
              <h2 className="mako-h2">
                Verify every verdict against{" "}
                <span className="mako-text-accent">real provider data.</span>
              </h2>
            </div>
            <p className="mako-section-lead">
              Open any recorded scenario in the Workbench to inspect the raw CoinGecko Pro and
              Jupiter observations, evaluated rule trace, and Ed25519 receipt.
            </p>
          </div>

          <div className="mako-ev-table" role="list" aria-label="Recorded verification scenarios">
            {EVIDENCE_SCENARIOS.map((example) => (
              <button
                key={example.id}
                type="button"
                role="listitem"
                className="mako-ev-row"
                onClick={() => onOpenWorkbench("firewall", example.id)}
              >
                <div className="mako-ev-main">
                  <strong className="mako-ev-title">{example.title}</strong>
                  <span className="mako-ev-prov">{example.provenance}</span>
                </div>
                <span className="mako-ev-detail">{example.detail}</span>
                <span className="mako-verdict-pill" data-verdict={example.verdict}>
                  <PixelIcon name={example.icon} size={12} />
                  {example.verdict}
                </span>
                <span className="mako-ev-arrow" aria-hidden="true">
                  <PixelIcon name="upRight" size={17} />
                </span>
              </button>
            ))}
          </div>

          {/* Epistemic Boundary & Honesty Note */}
          <div className="mako-epistemic-bar" role="note" aria-label="Verification scope and boundaries">
            <div className="mako-epistemic-item">
              <span className="mako-mono-label">RECORDED VS LIVE</span>
              <p>
                Scenarios above replay committed CoinGecko Pro and Jupiter captures with zero API
                keys; live evaluations query current market state inside the Workbench.
              </p>
            </div>
            <div className="mako-epistemic-item">
              <span className="mako-mono-label">POLICY PASS ≠ GUARANTEE</span>
              <p>
                An <strong>Allow</strong> verdict confirms configured risk thresholds were met at
                evaluation time — not financial advice or a guarantee that a token cannot lose
                value.
              </p>
            </div>
            <div className="mako-epistemic-item">
              <span className="mako-mono-label">ATTESTATION SCOPE</span>
              <p>
                Ed25519 receipts prove Mako&apos;s recorded decision payload and SHA-256 digest were
                not altered after issuance — not independent proof of external market truth.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          SECTION 04 — AGENT INTEGRATION (COBALT + SIGNAL YELLOW)
         ================================================================= */}
      <section className="mako-guide-band" id="agent-guide">
        <div className="mako-guide-grid-bg" aria-hidden="true" />
        <div className="mako-container mako-guide-inner">
          <div className="mako-guide-layout">
            {/* Left Column: Narrative + 4-Step Integration + Non-Custodial Distinction */}
            <div className="mako-guide-left">
              <p className="mako-kicker mako-kicker-on-cobalt">
                <span className="fw-tabular">04</span>
                <span>Agent integration</span>
              </p>

              <h2 className="mako-guide-title">
                Connect your agent
                <br />
                <span className="mako-guide-yellow">in one line.</span>
              </h2>

              <p className="mako-guide-lead">
                Add {playbooks.length} read-only Solana intelligence playbooks over Streamable HTTP
                MCP. Your assistant decides what to do; Mako supplies deterministic evidence before
                execution.
              </p>

              <ol className="mako-steps-list">
                {ONBOARDING_STEPS.map((step) => (
                  <li key={step.num} className="mako-step-item">
                    <span className="mako-step-num fw-tabular">{step.num}</span>
                    <div>
                      <strong>{step.title}</strong>
                      <span>{step.detail}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Right Column: Interactive Setup Panel */}
            <div className="mako-guide-panel">
              <div className="mako-guide-panel-head">
                <span className="mako-mono-label mako-label-on-cobalt">MCP QUICK SETUP</span>
                <div className="mako-cli-tabs" role="tablist" aria-label="Supported AI assistants">
                  {(Object.keys(cliCommands) as CliTabId[]).map((tabId) => (
                    <button
                      key={tabId}
                      type="button"
                      role="tab"
                      className="mako-cli-tab"
                      aria-selected={cliTab === tabId}
                      onClick={() => setCliTab(tabId)}
                    >
                      {cliCommands[tabId].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mako-cli-box">
                <PixelIcon name="terminal" size={18} className="mako-cli-icon" />
                <code>{cliCommands[cliTab].displayCommand}</code>
                <CopyButton
                  text={cliCommands[cliTab].copyCommand}
                  ariaLabel={`Copy ${cliCommands[cliTab].label} setup command`}
                  size="md"
                  className="mako-cli-copy"
                />
              </div>

              <div className="mako-guide-cta-row">
                <button
                  type="button"
                  className="mako-btn-yellow"
                  onClick={() => onOpenWorkbench("connect")}
                >
                  Connect in Workbench <PixelIcon name="arrow" size={15} />
                </button>
                <a className="mako-guide-secondary-link" href="/SKILL.md">
                  Read SKILL.md <PixelIcon name="upRight" size={14} />
                </a>
                <a className="mako-guide-secondary-link" href="#playbooks-inline">
                  Browse Playbooks
                </a>
              </div>

              {/* Explicit Distinction: Receipt Signing vs Transaction Signing */}
              <div className="mako-custody-note">
                <PixelIcon name="lock" size={15} className="mako-custody-icon" />
                <p>
                  <strong>Receipt signing ≠ transaction signing.</strong> Mako signs Ed25519
                  decision receipts for audit integrity, but never holds wallet keys, signs Solana
                  transactions, or broadcasts swaps.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          FOOTER (ALIGNED TO THE SAME 1260PX CONTAINER)
         ================================================================= */}
      <footer className="mako-footer-band">
        <div className="mako-container mako-footer-inner">
          <MakoLogo compact />
          <div className="mako-footer-links">
            <a
              href="https://www.coingecko.com/en/api/"
              target="_blank"
              rel="noreferrer"
            >
              Data provided by CoinGecko
            </a>
            <a href="/SKILL.md">SKILL.md</a>
            <a href="/llms.txt">llms.txt</a>
          </div>
          <a href="#top" className="mako-footer-top">
            Back to top <PixelIcon name="upRight" size={14} />
          </a>
        </div>
      </footer>
    </div>
  );
}
