import { useMemo, useState } from "react";
import type { PlaybookCatalogItem, ScenarioId, WorkspaceTab } from "../types";
import { CopyButton } from "./CopyButton";
import { CoronalPixelCanvas, type CoronalMode } from "./CoronalPixelCanvas";
import { HowItWorksSection } from "./HowItWorksSection";
import { FirewallLogo, LandingNav } from "./LandingNav";
import { PixelIcon, type PixelIconName } from "./PixelIcon";
import "./mako-landing.css";

type LandingPageProps = {
  playbooks: PlaybookCatalogItem[];
  categories: string[];
  liveAvailable: boolean;
  onOpenWorkbench: (tab?: WorkspaceTab, scenarioId?: ScenarioId) => void;
};

type HeroScenarioSpec = {
  mode: CoronalMode;
  pillLabel: string;
  scenarioId: ScenarioId;
  plateTitle: string;
  verdictBadge: "BLOCK" | "ALLOW" | "ESCALATE";
  decisionRef: string;
  spendDisplay: string;
  spendPct: number;
  metrics: ReadonlyArray<{
    label: string;
    value: string;
    tone: "pass" | "fail" | "unknown";
  }>;
};

const HERO_SCENARIOS: ReadonlyArray<HeroScenarioSpec> = [
  {
    mode: "lookalike",
    pillLabel: "Spoof",
    scenarioId: "lookalike",
    plateTitle: "BONK LOOK-ALIKE · BLOCK",
    verdictBadge: "BLOCK",
    decisionRef: "dec-bonk-lookalike",
    spendDisplay: "$0.06 / $2.00",
    spendPct: 3,
    metrics: [
      { label: "Pool Reserve", value: "$1,407", tone: "fail" },
      { label: "GT Score", value: "44.16", tone: "fail" },
      { label: "Top-10 Share", value: "100%", tone: "fail" },
    ],
  },
  {
    mode: "canonical",
    pillLabel: "Canonical",
    scenarioId: "healthy",
    plateTitle: "CANONICAL BONK · ALLOW",
    verdictBadge: "ALLOW",
    decisionRef: "dec-bonk-canonical",
    spendDisplay: "$0.06 / $2.00",
    spendPct: 3,
    metrics: [
      { label: "Pool Reserve", value: "$189.6k", tone: "pass" },
      { label: "GT Score", value: "59.35", tone: "pass" },
      { label: "Top-10 Share", value: "40.78%", tone: "pass" },
    ],
  },
  {
    mode: "unindexed",
    pillLabel: "Unindexed",
    scenarioId: "unindexed",
    plateTitle: "SCORCH POOL · ESCALATE",
    verdictBadge: "ESCALATE",
    decisionRef: "dec-scorch-unindexed",
    spendDisplay: "$0.06 / $2.00",
    spendPct: 3,
    metrics: [
      { label: "Pool Reserve", value: "Unavail.", tone: "unknown" },
      { label: "Pool Age", value: "Unavail.", tone: "unknown" },
      { label: "GT Score", value: "59.35", tone: "pass" },
    ],
  },
];

const EXAMPLES: ReadonlyArray<{
  id: ScenarioId;
  title: string;
  detail: string;
  verdict: "Block" | "Escalate" | "Allow" | "Rejected";
  icon: PixelIconName;
}> = [
  {
    id: "lookalike",
    title: "A second BONK mint",
    detail: "CoinGecko lists a different Canonical Mint for BONK; routed pool fails liquidity & trust.",
    verdict: "Block",
    icon: "warning",
  },
  {
    id: "unindexed",
    title: "An unindexed pool",
    detail: "The routed pool returns unavailable liquidity evidence — unknown stays escalated, never safe.",
    verdict: "Escalate",
    icon: "zap",
  },
  {
    id: "healthy",
    title: "The canonical BONK mint",
    detail: "All 11 applicable checks pass cleanly in this CoinGecko Pro + Jupiter recording.",
    verdict: "Allow",
    icon: "check",
  },
  {
    id: "override",
    title: "A forged policy override",
    detail: "The agent payload injects an unauthorized policy override field and is rejected at intake.",
    verdict: "Rejected",
    icon: "lock",
  },
];

type CliTabId = "claude" | "codex" | "antigravity";

function iconForPlaybook(item: PlaybookCatalogItem): PixelIconName {
  switch (item.id) {
    case "evaluate":
      return "shield";
    case "multisig_review":
      return "lock";
    case "check_this_call":
      return "warning";
    case "token_safety_check":
      return "search";
    case "launch_triage":
      return "zap";
    case "price_spread_check":
      return "sliders";
    case "exit_liquidity_check":
      return "layers";
    case "pool_scout":
      return "sparkles";
    case "policy_compile":
      return "code";
    case "verify_receipt":
      return "cpu";
    default:
      return "shield";
  }
}

export function LandingPage({
  onOpenWorkbench,
  playbooks,
  categories,
  liveAvailable,
}: LandingPageProps) {
  const [heroMode, setHeroMode] = useState<CoronalMode>("lookalike");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [playbookQuery, setPlaybookQuery] = useState<string>("");
  const [cliTab, setCliTab] = useState<CliTabId>("claude");

  const origin = typeof window !== "undefined" ? window.location.origin : "https://firewall.local";
  const setupPrompt = `Set up Agent Trade Firewall using ${origin}/SKILL.md`;

  const cliCommands: Record<CliTabId, { label: string; command: string }> = {
    claude: {
      label: "Claude Code",
      command: setupPrompt,
    },
    codex: {
      label: "Codex CLI",
      command: `codex "${setupPrompt}"`,
    },
    antigravity: {
      label: "Antigravity",
      command: `Set up Agent Trade Firewall MCP from ${origin}/SKILL.md`,
    },
  };

  const activeHero =
    HERO_SCENARIOS.find((item) => item.mode === heroMode) ?? HERO_SCENARIOS[0];

  const categoryList = useMemo(() => {
    const derived =
      categories.length > 0
        ? categories
        : Array.from(new Set(playbooks.map((item) => item.category)));
    return ["All", ...derived];
  }, [categories, playbooks]);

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
      <div className="fw-hero-backdrop">
        <CoronalPixelCanvas mode={heroMode} />
        <div className="fw-blueprint-grid" aria-hidden="true" />
        <div className="fw-shell">
          <LandingNav onOpenWorkbench={openWorkbenchDefault} />

          <main>
            <section className="fw-hero" aria-label="Agent Trade Firewall overview">
              {/* Swiss architectural registration marks & corner crosshairs */}
              <span className="fw-reg-mark fw-reg-tl" aria-hidden="true">
                <span className="fw-crosshair">+</span>
                <span className="fw-reg-circle">01</span>
              </span>
              <span className="fw-reg-mark fw-reg-tr" aria-hidden="true">
                <span className="fw-reg-circle">02</span>
                <span className="fw-crosshair">+</span>
              </span>
              <span className="fw-crosshair fw-crosshair-bl" aria-hidden="true">
                +
              </span>
              <span className="fw-crosshair fw-crosshair-br" aria-hidden="true">
                +
              </span>

              <div className="fw-hero-grid">
                {/* Left Column (60%): Monumental Typography + Primary Actions + Inline SKILL.md */}
                <div className="fw-hero-left">
                  <div className="fw-hero-status">
                    <span className="fw-status-dot" data-live={liveAvailable} aria-hidden="true" />
                    <span>
                      SOLANA PRE-SIGNING FIREWALL ·{" "}
                      {liveAvailable ? "COINGECKO PRO LIVE" : "RECORDED PROOF READY"}
                    </span>
                  </div>

                  <h1>
                    <span className="fw-hero-line-xl">INTELLIGENCE</span>
                    <span className="fw-selected">
                      BEFORE<i aria-hidden="true" />
                    </span>
                    <span className="fw-hero-line-lg">EXECUTION.</span>
                  </h1>

                  <p className="fw-hero-subtitle">
                    Deterministic pre-signing verification for Solana AI agents—backed by CoinGecko
                    Pro and Jupiter.
                  </p>

                  <div className="fw-actions">
                    <button
                      type="button"
                      className="fw-pill fw-primary"
                      onClick={openWorkbenchDefault}
                    >
                      Open Workbench <PixelIcon name="upRight" size={18} />
                    </button>
                    <a className="fw-pill fw-secondary" href="#playbooks">
                      {playbooks.length} Playbooks <PixelIcon name="arrow" size={16} />
                    </a>
                  </div>

                  <div className="fw-hero-skill-bar" aria-label="Quick agent setup command">
                    <PixelIcon name="terminal" size={16} className="fw-skill-icon" />
                    <code>{setupPrompt}</code>
                    <CopyButton
                      text={setupPrompt}
                      ariaLabel="Copy Agent Trade Firewall setup prompt"
                      size="sm"
                    />
                  </div>
                </div>

                {/* Right Column (40%): Floating Tactile Dark "Silver Gate" Live Telemetry Card */}
                <aside
                  className="fw-gate-card"
                  data-mode={activeHero.mode}
                  aria-label="Live firewall telemetry preview"
                >
                  <div className="fw-gate-plate" data-mode={activeHero.mode}>
                    <div className="fw-gate-plate-top">
                      <span className="fw-gate-rev">POLICY · provider-demo-v3</span>
                      <span className="fw-gate-badge" data-verdict={activeHero.verdictBadge}>
                        <PixelIcon
                          name={
                            activeHero.verdictBadge === "BLOCK"
                              ? "warning"
                              : activeHero.verdictBadge === "ALLOW"
                                ? "check"
                                : "zap"
                          }
                          size={12}
                        />
                        {activeHero.verdictBadge}
                      </span>
                    </div>
                    <p className="fw-gate-plate-title">{activeHero.plateTitle}</p>
                    <span className="fw-gate-plate-handle" aria-hidden="true" />
                  </div>

                  <div className="fw-gate-body">
                    <div
                      className="fw-gate-switcher"
                      role="group"
                      aria-label="Switch live telemetry scenario"
                    >
                      {HERO_SCENARIOS.map((item) => (
                        <button
                          key={item.mode}
                          type="button"
                          aria-pressed={heroMode === item.mode}
                          onClick={() => setHeroMode(item.mode)}
                        >
                          {item.pillLabel}
                        </button>
                      ))}
                    </div>

                    <div className="fw-gate-spend">
                      <div className="fw-gate-spend-head">
                        <span>Spend Cap</span>
                        <strong className="fw-tabular">{activeHero.spendDisplay}</strong>
                      </div>
                      <div className="fw-gate-track" aria-hidden="true">
                        <div
                          className="fw-gate-fill"
                          style={{ width: `${Math.max(12, activeHero.spendPct * 12)}%` }}
                        />
                      </div>
                    </div>

                    <dl className="fw-gate-metrics" aria-live="polite">
                      {activeHero.metrics.map((metric) => (
                        <div key={metric.label}>
                          <dt>{metric.label}</dt>
                          <dd className="fw-tabular" data-tone={metric.tone}>
                            {metric.value}
                          </dd>
                        </div>
                      ))}
                    </dl>

                    <div className="fw-gate-attest">
                      <span className="fw-gate-attest-pill">
                        <PixelIcon name="lock" size={13} />
                        Ed25519 Signed
                      </span>
                      <span className="fw-gate-ref">{activeHero.decisionRef}</span>
                    </div>

                    <div className="fw-gate-actions">
                      <button
                        type="button"
                        className="fw-gate-btn fw-gate-btn-primary"
                        onClick={() => onOpenWorkbench("firewall", activeHero.scenarioId)}
                      >
                        Inspect in Workbench <PixelIcon name="upRight" size={14} />
                      </button>
                      <button
                        type="button"
                        className="fw-gate-btn fw-gate-btn-ghost"
                        onClick={() => onOpenWorkbench("verify")}
                      >
                        <PixelIcon name="shield" size={14} /> Verify Receipt
                      </button>
                    </div>
                  </div>
                </aside>
              </div>
            </section>
          </main>
        </div>
      </div>

      {/* Main Swiss Editorial Body */}
      <div className="fw-shell">
        <dl className="fw-index" aria-label="Agent Trade Firewall in numbers">
          <div>
            <dt>Native Playbooks</dt>
            <dd className="fw-tabular">{playbooks.length}</dd>
          </div>
          <div>
            <dt>Live Sources</dt>
            <dd className="fw-tabular">4</dd>
          </div>
          <div>
            <dt>Policy Rules</dt>
            <dd className="fw-tabular">14</dd>
          </div>
          <div>
            <dt>Zero-Key Replay</dt>
            <dd>Free</dd>
          </div>
        </dl>

        <aside className="fw-providers" id="why-sources" aria-label="Data and integrations">
          <div className="fw-providers-list">
            <span className="fw-mono">Data &amp; integrations</span>
            <a
              href="https://www.coingecko.com/en/api/"
              target="_blank"
              rel="noreferrer"
            >
              CoinGecko
            </a>
            <span>Jupiter</span>
            <span>Solana</span>
            <span>Squads</span>
          </div>
          <div className="fw-barcode" aria-hidden="true">
            <div className="fw-barcode-bars" />
            <span className="fw-barcode-code">ATF-SOL-V3</span>
          </div>
        </aside>

        {/* Section (01): Same Ticker. Different Token. */}
        <HowItWorksSection
          playbookCount={playbooks.length}
          onJumpToPlaybooks={() => {
            document
              .getElementById("playbooks-inline")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />

        {/* Section (02): 10 Agent Playbooks (inline interactive grid) */}
        <section className="fw-section fw-playbooks-section" id="playbooks-inline">
          <div className="fw-section-head">
            <div>
              <p className="fw-kicker">(02) / Native MCP Playbooks</p>
              <h2>
                {playbooks.length} agent <em>playbooks.</em>
              </h2>
              <p className="fw-note">
                Every check runs deterministically over MCP with sourced CoinGecko Pro, Jupiter, and
                Solana RPC evidence. Filter by workflow or open the step-by-step Replay Lab.
              </p>
            </div>
            <a className="fw-pill fw-primary fw-lab-jump" href="#playbooks">
              <PixelIcon name="play" size={16} /> Open Replay Lab
            </a>
          </div>

          <div className="fw-pb-controls">
            <div className="fw-pb-cats" role="group" aria-label="Filter playbooks by category">
              {categoryList.map((category) => {
                const count =
                  category === "All"
                    ? playbooks.length
                    : playbooks.filter((item) => item.category === category).length;
                return (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={selectedCategory === category}
                    onClick={() => setSelectedCategory(category)}
                  >
                    <span>{category}</span>
                    <span className="fw-pb-count fw-tabular">{count}</span>
                  </button>
                );
              })}
            </div>

            <label className="fw-pb-search">
              <PixelIcon name="search" size={16} />
              <input
                type="search"
                value={playbookQuery}
                onChange={(e) => setPlaybookQuery(e.target.value)}
                placeholder="Search playbooks, tools, or sources..."
                aria-label="Search agent playbooks"
              />
            </label>
          </div>

          {filteredPlaybooks.length === 0 ? (
            <div className="fw-pb-empty" role="status">
              <p>No playbooks match &ldquo;{playbookQuery}&rdquo; in {selectedCategory}.</p>
              <button
                type="button"
                className="fw-pill fw-secondary"
                onClick={() => {
                  setPlaybookQuery("");
                  setSelectedCategory("All");
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="fw-pb-grid">
              {filteredPlaybooks.map((item, idx) => (
                <article key={item.id} className="fw-pb-card">
                  <div className="fw-pb-card-top">
                    <span className="fw-pb-idx fw-tabular">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="fw-pb-cat">{item.category}</span>
                    <span className="fw-pb-icon" aria-hidden="true">
                      <PixelIcon name={iconForPlaybook(item)} size={18} />
                    </span>
                  </div>

                  <h3>{item.name}</h3>
                  <code className="fw-pb-tool">{item.toolName}</code>
                  <p className="fw-pb-question">{item.question}</p>
                  <p className="fw-pb-summary">{item.summary}</p>

                  <div className="fw-pb-sources" aria-label="Data sources">
                    {item.sources.map((src) => (
                      <span key={src} className="fw-pb-source-chip">
                        {src}
                      </span>
                    ))}
                    <span className="fw-pb-cost-chip">{item.cost}</span>
                  </div>

                  <div className="fw-pb-card-actions">
                    <button
                      type="button"
                      className="fw-pb-try"
                      onClick={() => onOpenWorkbench(item.workbenchTab)}
                    >
                      Try in Workbench <PixelIcon name="upRight" size={14} />
                    </button>
                    <CopyButton
                      text={item.samplePrompt}
                      label="Copy prompt"
                      size="sm"
                      className="fw-pb-copy"
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Section (03): Explore the Evidence (4 Recorded Proof Rows) */}
        <section className="fw-section" id="agent-firewall">
          <p className="fw-kicker">(03) / Recorded examples</p>
          <h2>
            Explore the <em>evidence.</em>
          </h2>
          <p className="fw-note">
            Open any recorded scenario in the Workbench to inspect the exact policy rules,
            CoinGecko Pro observations, and cryptographic receipt behind each verdict.
          </p>
          <div className="fw-examples-list">
            {EXAMPLES.map((example) => (
              <button
                key={example.id}
                type="button"
                className="fw-example"
                onClick={() => onOpenWorkbench("firewall", example.id)}
              >
                <strong>{example.title}</strong>
                <span className="fw-example-detail">{example.detail}</span>
                <span className="fw-verdict-pill" data-verdict={example.verdict}>
                  <PixelIcon name={example.icon} size={13} />
                  {example.verdict}
                </span>
                <span className="fw-example-arrow" aria-hidden="true">
                  <PixelIcon name="upRight" size={19} />
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Pixel-Dithered Stepped Transition into Electric Cobalt Closing Band */}
      <div className="fw-dither-bridge" aria-hidden="true" />

      {/* Section (04): Connect Your Agent (Electric Cobalt #104FE2 Band + Monumental Anton Headline) */}
      <section className="fw-guide" id="agent-guide">
        <div className="fw-shell">
          <p className="fw-kicker">(04) / Agent guide</p>
          <h2>
            Connect <em>your agent.</em>
          </h2>
          <p className="fw-note">
            Paste one line into your assistant to access {playbooks.length} native verification
            tools through MCP. Agent Trade Firewall never signs or submits a swap.
          </p>

          <div className="fw-cli-tabs" role="tablist" aria-label="Agent CLI quick setup">
            {(Object.keys(cliCommands) as CliTabId[]).map((tabId) => (
              <button
                key={tabId}
                type="button"
                role="tab"
                aria-selected={cliTab === tabId}
                onClick={() => setCliTab(tabId)}
              >
                {cliCommands[tabId].label}
              </button>
            ))}
          </div>

          <div className="fw-copy">
            <PixelIcon name="terminal" size={20} />
            <code>{cliCommands[cliTab].command}</code>
            <CopyButton
              text={cliCommands[cliTab].command}
              ariaLabel={`Copy ${cliCommands[cliTab].label} setup command`}
              size="md"
            />
          </div>

          <div className="fw-actions">
            <button
              type="button"
              className="fw-pill fw-guide-cta"
              onClick={() => onOpenWorkbench("connect")}
            >
              Connect an agent <PixelIcon name="arrow" size={16} />
            </button>
            <a className="fw-guide-link" href="/SKILL.md">
              Read SKILL.md <PixelIcon name="upRight" size={16} />
            </a>
          </div>
        </div>
      </section>

      <div className="fw-shell">
        <footer className="fw-footer">
          <FirewallLogo compact />
          <a
            href="https://www.coingecko.com/en/api/"
            target="_blank"
            rel="noreferrer"
            className="fw-footer-attribution"
          >
            Data provided by CoinGecko
          </a>
          <a href="#top" className="fw-footer-top">
            Back to top <PixelIcon name="upRight" size={15} />
          </a>
        </footer>
      </div>
    </div>
  );
}
