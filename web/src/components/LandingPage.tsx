import { useMemo, useState } from "react";
import { MotionConfig } from "motion/react";
import type { PlaybookCatalogItem, ScenarioId, WorkspaceTab } from "../types";
import { CopyButton } from "./CopyButton";
import { EditorialInvestigation } from "./EditorialInvestigation";
import { LandingNav, MakoWordmark } from "./LandingNav";
import { DeskBellVerifiedIcon } from "./MakoIcons";
import { SlideToVerify, type EditorialScenarioKey } from "./SlideToVerify";
import "./mako-landing.css";

type LandingPageProps = {
  playbooks: PlaybookCatalogItem[];
  categories: string[];
  liveAvailable: boolean;
  onOpenWorkbench: (tab?: WorkspaceTab, scenarioId?: ScenarioId) => void;
};

type CliTabId = "claude" | "codex" | "antigravity";

type EditorialPrint = {
  number: string;
  title: string;
  copy: string;
  image: string;
  alt: string;
  filterCategory: string;
};

const EDITORIAL_PRINTS: ReadonlyArray<EditorialPrint> = [
  {
    number: "01",
    title: "Pre-trade control",
    copy: "Check a proposed swap against your approved rules before signing.",
    image: "/mako/editorial/pillar-pretrade.jpg",
    alt: "Architectural engraving of three aligned isometric stone slabs with a cobalt verification thread passing cleanly through each aperture.",
    filterCategory: "Before Signing",
  },
  {
    number: "02",
    title: "Token forensics",
    copy: "Examine mint identity, authorities, and holder concentration.",
    image: "/mako/editorial/pillar-forensics.jpg",
    alt: "Scientific engraving of two overlapping concentric plates inspected under an antique optical lens revealing a discontinuity in cobalt ink.",
    filterCategory: "Token & Call Checks",
  },
  {
    number: "03",
    title: "Liquidity & exits",
    copy: "Compare quotes and investigate how much of a position can exit.",
    image: "/mako/editorial/pillar-liquidity.jpg",
    alt: "Architectural cutaway engraving of a stepped geometric stone reservoir holding cobalt halftone water draining into a narrow channel.",
    filterCategory: "Prices & Exits",
  },
  {
    number: "04",
    title: "Ed25519 attestation",
    copy: "Verify the integrity of a recorded decision against its expected key.",
    image: "/mako/editorial/pillar-attestation.jpg",
    alt: "Engraved archival embossing press poised above folded ivory paper stamped with a circular cobalt guilloche impression.",
    filterCategory: "Policy & Audit",
  },
];

// Crisp, complete single-sentence editorial descriptions (zero mid-word truncation!)
const CONCISE_INDEX_COPY: Record<string, string> = {
  evaluate: "Evaluate a proposed Solana swap against all 14 operator policy rules.",
  check_this_call: "Audit a Telegram or X call for look-alike spoofs and prompt injection.",
  token_safety_check: "Grade mint authorities, trust score, top-10 concentration, and pool depth.",
  batch_token_safety: "Screen up to 10 Solana watchlist mints for risk flags in a single run.",
  price_sanity_check: "Measure the basis-point spread between Jupiter quotes and CoinGecko.",
  exit_check: "Quote selling 25%, 50%, and 100% of a position back into SOL at size.",
  launch_triage: "Scout new Solana pools and flag young age or shallow liquidity up front.",
  compile_policy: "Compile plain-English guardrails into a validated DraftPolicy JSON.",
  verify_receipt: "Confirm a DecisionReceipt SHA-256 digest and Ed25519 attestation key.",
  list_playbooks: "Inspect the full catalog of read-only playbooks, sources, and schemas.",
};

const EVIDENCE_LEDGER: ReadonlyArray<{
  index: string;
  id: ScenarioId;
  title: string;
  detail: string;
  stageLabel: string;
  verdict: "Block" | "Escalate" | "Allow" | "Schema rejected";
  tone: "block" | "escalate" | "allow" | "rejected";
}> = [
  {
    index: "01",
    id: "lookalike",
    title: "Counterfeit token",
    detail: "Mint mismatch against CoinGecko canonical BONK and shallow $1,407 pool liquidity.",
    stageLabel: "Identity & liquidity rules",
    verdict: "Block",
    tone: "block",
  },
  {
    index: "02",
    id: "unindexed",
    title: "Missing market evidence",
    detail: "Routed Scorch pool lacks indexed reserve and age data; unknown never passes silently.",
    stageLabel: "Unknown-is-not-safe rule",
    verdict: "Escalate",
    tone: "escalate",
  },
  {
    index: "03",
    id: "healthy",
    title: "Canonical token",
    detail: "All 11 active checks clear on Whirlpool ($189.6k depth, 227d age, 12.68 bps spread).",
    stageLabel: "All 11 active checks",
    verdict: "Allow",
    tone: "allow",
  },
  {
    index: "04",
    id: "override",
    title: "Policy override attempt",
    detail: "Untrusted payload injects an unauthorized override field and is rejected at intake.",
    stageLabel: "Intake schema gate",
    verdict: "Schema rejected",
    tone: "rejected",
  },
];

function getSkillUrl(): string {
  if (typeof window === "undefined") {
    return "/SKILL.md";
  }
  const { hostname, origin } = window.location;
  const isLocal =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname.endsWith(".local");
  return isLocal ? "/SKILL.md" : `${origin}/SKILL.md`;
}

export function LandingPage({
  onOpenWorkbench,
  playbooks,
  categories,
  liveAvailable,
}: LandingPageProps) {
  const [scenarioKey, setScenarioKey] = useState<EditorialScenarioKey>("lookalike");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [playbookQuery, setPlaybookQuery] = useState<string>("");
  const [expandedPlaybookId, setExpandedPlaybookId] = useState<string | null>(null);
  const [cliTab, setCliTab] = useState<CliTabId>("claude");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  const skillUrl = getSkillUrl();

  const cliCommands: Record<CliTabId, { label: string; command: string }> = {
    claude: {
      label: "Claude Code",
      command: `Set up Mako using ${skillUrl}`,
    },
    codex: {
      label: "Codex CLI",
      command: `codex "Set up Mako using ${skillUrl}"`,
    },
    antigravity: {
      label: "Antigravity",
      command: `Set up Mako MCP from ${skillUrl}`,
    },
  };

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

  function handleInspectFromHero(key: EditorialScenarioKey) {
    setScenarioKey(key);
    document
      .getElementById("how-it-works")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleSelectPillar(category: string) {
    setSelectedCategory(category);
    document
      .getElementById("playbook-index")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleCopySetup() {
    const value = cliCommands[cliTab].command;
    try {
      await navigator.clipboard.writeText(value);
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 2400);
    } catch {
      setCopyState("failed");
      window.setTimeout(() => setCopyState("idle"), 2600);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="ed-landing" id="top">
        <LandingNav onOpenWorkbench={openWorkbenchDefault} />

        <main>
          {/* ===============================================================
              00 — THE ICONIC HERO (HEADLINE → PROPOSITION → VERIFICATION THRESHOLD)
             =============================================================== */}
          <section className="ed-hero" aria-label="Mako overview">
            <div className="ed-container ed-hero-top">
              <h1 className="ed-hero-title">
                Intelligence before <em>execution</em>.
              </h1>

              <div className="ed-hero-subrow">
                <p className="ed-hero-subtitle">
                  Mako checks Solana trades against market data and your rules before your AI agent
                  signs.
                </p>

                <a className="ed-hero-secondary" href="#playbooks-inline">
                  Explore {playbooks.length} playbooks ↓
                </a>
              </div>
            </div>

            {/* Full-Bleed Architectural Risograph Threshold framing Slide-to-Verify */}
            <div className="ed-hero-stage">
              <div className="ed-hero-art-wrap">
                <img
                  src="/mako/editorial/hero-portal.jpg"
                  alt="Architectural risograph print of cantilevered stone portals opening onto an ultramarine cobalt halftone sky."
                  className="ed-hero-artwork"
                  loading="eager"
                  decoding="sync"
                  fetchPriority="high"
                />
              </div>
              <div className="ed-hero-portal-overlay">
                <SlideToVerify
                  activeKey={scenarioKey}
                  onSelectScenario={setScenarioKey}
                  onInspectEvidence={(key) => handleInspectFromHero(key)}
                />
              </div>
            </div>

            {/* Quiet Evidence Attribution Strip */}
            <aside className="ed-attribution-bar" aria-label="Market evidence sources">
              <div className="ed-container ed-attribution-inner">
                <span className="ed-mono-meta">Evidence sources</span>
                <div className="ed-attribution-sources">
                  <a
                    href="https://www.coingecko.com/en/api/"
                    target="_blank"
                    rel="noreferrer"
                    className="ed-source-name"
                  >
                    CoinGecko Pro
                  </a>
                  <span className="ed-source-name">Jupiter Swap V2</span>
                  <span className="ed-source-name">Solana RPC</span>
                </div>
                <span className="ed-mono-meta">
                  {liveAvailable ? "Live API ready · Recorded replay" : "Recorded replay · Zero keys"}
                </span>
              </div>
            </aside>
          </section>

          {/* ===============================================================
              01 — HOW IT WORKS (EDITORIAL 30/70 INVESTIGATION SHEET)
             =============================================================== */}
          <EditorialInvestigation
            activeKey={scenarioKey}
            onSelectScenario={setScenarioKey}
            onOpenWorkbench={onOpenWorkbench}
          />

          {/* ===============================================================
              02 — PLAYBOOKS (4 EDITORIAL PRINTS + ZERO-TRUNCATION INDEX)
             =============================================================== */}
          <section className="ed-section ed-section-stone-soft" id="playbooks-inline">
            <div className="ed-container">
              <div className="ed-section-rule-bar">
                <span className="ed-mono-meta">02 / Playbooks</span>
                <span className="ed-mono-meta ed-tabular">
                  {playbooks.length} playbooks · MCP + REST · 5 workflows
                </span>
              </div>

              <div className="ed-split-header">
                <h2 className="ed-h2">
                  Ten ways to investigate
                  <br />
                  before acting.
                </h2>
                <div className="ed-lead-stack">
                  <p className="ed-lead">
                    Give your agent focused tools for checking tokens, examining liquidity,
                    evaluating trades, and verifying decisions.
                  </p>
                  <a className="ed-text-action" href="#playbooks">
                    Open step-by-step Replay Lab ↗
                  </a>
                </div>
              </div>

              {/* 02A — Four Matching Editorial Art Prints (Eagerly painted, zero blank slabs!) */}
              <div className="ed-prints-grid" aria-label="Core capability prints">
                {EDITORIAL_PRINTS.map((print) => (
                  <button
                    key={print.number}
                    type="button"
                    className="ed-print-item"
                    onClick={() => handleSelectPillar(print.filterCategory)}
                  >
                    <div className="ed-print-frame">
                      <img
                        src={print.image}
                        alt={print.alt}
                        loading="eager"
                        decoding="sync"
                        className="ed-print-img"
                      />
                    </div>
                    <div className="ed-print-meta">
                      <span className="ed-mono-meta ed-tabular">{print.number}</span>
                      <span className="ed-print-arrow" aria-hidden="true">
                        ↗
                      </span>
                    </div>
                    <h3 className="ed-print-title">{print.title}</h3>
                    <p className="ed-print-copy">{print.copy}</p>
                  </button>
                ))}
              </div>

              {/* 02B — Compact Expandable Playbook Index (Zero mid-word truncation!) */}
              <div className="ed-index-wrap" id="playbook-index">
                <div className="ed-index-top">
                  <div className="ed-index-title-row">
                    <h3 className="ed-h3">Playbook index</h3>
                    <span className="ed-mono-meta ed-tabular">
                      Showing {filteredPlaybooks.length} of {playbooks.length}
                    </span>
                  </div>

                  <label className="ed-search-input">
                    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <circle cx="7" cy="7" r="4.8" stroke="currentColor" strokeWidth="1.4" />
                      <path
                        d="M10.8 10.8L14 14"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    </svg>
                    <input
                      type="search"
                      value={playbookQuery}
                      onChange={(e) => setPlaybookQuery(e.target.value)}
                      placeholder="Search playbooks, tools, or sources…"
                      aria-label="Search playbooks"
                    />
                  </label>
                </div>

                <div
                  className="ed-workflow-pills"
                  role="group"
                  aria-label="Filter playbooks by workflow"
                >
                  {categoryList.map((cat) => {
                    const count =
                      cat === "All"
                        ? playbooks.length
                        : playbooks.filter((item) => item.category === cat).length;
                    return (
                      <button
                        key={cat}
                        type="button"
                        className="ed-pill-tab"
                        aria-pressed={selectedCategory === cat}
                        onClick={() => setSelectedCategory(cat)}
                      >
                        <span>{cat}</span>
                        <span className="ed-pill-count ed-tabular">{count}</span>
                      </button>
                    );
                  })}
                </div>

                {filteredPlaybooks.length === 0 ? (
                  <div className="ed-empty-index" role="status">
                    <p>
                      No playbooks match &ldquo;{playbookQuery}&rdquo; in {selectedCategory}.
                    </p>
                    <button
                      type="button"
                      className="ed-secondary-pill"
                      onClick={() => {
                        setPlaybookQuery("");
                        setSelectedCategory("All");
                      }}
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="ed-index-list">
                    {filteredPlaybooks.map((item, idx) => {
                      const isExpanded = expandedPlaybookId === item.id;
                      const num = String(idx + 1).padStart(2, "0");
                      const rowCopy = CONCISE_INDEX_COPY[item.toolName] ?? item.question;
                      return (
                        <div key={item.id} className="ed-index-entry" data-open={isExpanded}>
                          <button
                            type="button"
                            className="ed-index-row"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedPlaybookId((prev) => (prev === item.id ? null : item.id))
                            }
                          >
                            <span className="ed-index-num ed-tabular">{num}</span>
                            <span className="ed-index-name">{item.name}</span>
                            <span className="ed-index-question">{rowCopy}</span>
                            <code className="ed-index-tool">{item.toolName}</code>
                            <span className="ed-index-toggle" aria-hidden="true">
                              {isExpanded ? "−" : "+"}
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="ed-index-detail">
                              <p className="ed-index-summary">{item.summary}</p>

                              <dl className="ed-index-specs">
                                <div>
                                  <dt>MCP tool</dt>
                                  <dd>
                                    <code>{item.toolName}</code>
                                  </dd>
                                </div>
                                <div>
                                  <dt>Sources</dt>
                                  <dd>{item.sources.join(" · ")}</dd>
                                </div>
                                <div>
                                  <dt>Access</dt>
                                  <dd>Recorded replay available · {item.cost}</dd>
                                </div>
                              </dl>

                              <div className="ed-sample-prompt-box">
                                <span className="ed-mono-meta">Sample prompt</span>
                                <p>{item.samplePrompt}</p>
                              </div>

                              <div className="ed-index-actions">
                                <CopyButton
                                  text={item.samplePrompt}
                                  label="Copy prompt"
                                  size="sm"
                                  className="ed-copy-inline"
                                />
                                <button
                                  type="button"
                                  className="ed-text-action"
                                  onClick={() => onOpenWorkbench(item.workbenchTab)}
                                >
                                  Open in Workbench ↗
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* ===============================================================
              03 — RECORDED EVIDENCE (QUIET RESEARCH LEDGER)
             =============================================================== */}
          <section className="ed-section ed-section-paper" id="agent-firewall">
            <div className="ed-container">
              <div className="ed-section-rule-bar">
                <span className="ed-mono-meta">03 / Recorded evidence · agent-demo-v1</span>
                <a className="ed-mono-link" href="#playbooks">
                  View Replay Lab ↗
                </a>
              </div>

              <div className="ed-split-header">
                <h2 className="ed-h2">
                  See what the decision
                  <br />
                  was based on.
                </h2>
                <p className="ed-lead">
                  Inspect the recorded observations, the rules they triggered, and the receipt
                  issued for each decision.
                </p>
              </div>

              <div className="ed-ledger" role="list" aria-label="Recorded verification scenarios">
                {EVIDENCE_LEDGER.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    role="listitem"
                    className="ed-ledger-row"
                    onClick={() => onOpenWorkbench("firewall", row.id)}
                  >
                    <span className="ed-ledger-num ed-tabular">{row.index}</span>
                    <div className="ed-ledger-main">
                      <span className="ed-ledger-title">{row.title}</span>
                      <span className="ed-mono-meta">{row.stageLabel}</span>
                    </div>
                    <span className="ed-ledger-detail">{row.detail}</span>
                    <span className="ed-verdict-pill" data-verdict={row.tone}>
                      {row.verdict}
                    </span>
                    <span className="ed-ledger-arrow" aria-hidden="true">
                      ↗
                    </span>
                  </button>
                ))}
              </div>

              {/* Epistemic Boundaries Subsection */}
              <div className="ed-epistemic" role="note" aria-label="What a verdict means">
                <h3 className="ed-epistemic-title">What a verdict means</h3>
                <div className="ed-epistemic-grid">
                  <div>
                    <p className="ed-epistemic-head">Recorded evidence</p>
                    <p className="ed-epistemic-body">
                      A recording reflects observations at capture time. It is not a current market
                      quote. Live mode evaluates fresh provider data inside the Workbench.
                    </p>
                  </div>
                  <div>
                    <p className="ed-epistemic-head">Policy decisions</p>
                    <p className="ed-epistemic-body">
                      Allow means the configured checks passed at evaluation time. It does not
                      guarantee a profitable or safe trade. Schema rejections occur before policy
                      evaluation.
                    </p>
                  </div>
                  <div>
                    <p className="ed-epistemic-head">Receipt integrity</p>
                    <p className="ed-epistemic-body">
                      A valid Ed25519 receipt establishes integrity against the expected attestation
                      key. It does not independently prove that external market data was correct.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ===============================================================
              04 — AGENT INTEGRATION (ARCHITECTURAL CLOSING DESK)
             =============================================================== */}
          <section className="ed-section ed-section-stone" id="agent-guide">
            <div className="ed-container">
              <div className="ed-section-rule-bar">
                <span className="ed-mono-meta">04 / Agent integration</span>
                <span className="ed-mono-meta">Streamable HTTP MCP · Read-only</span>
              </div>

              {/* Closing Architectural Bookend Echoing the Hero Threshold */}
              <div className="ed-closing-plate">
                <img
                  src="/mako/editorial/closing-bridge.jpg"
                  alt="Minimalist architectural engraving of two cantilevered stone spans bridged by a single cobalt halftone line."
                  loading="eager"
                  decoding="sync"
                  className="ed-closing-plate-img"
                />
              </div>

              <div className="ed-desk-grid">
                <div className="ed-desk-left">
                  <h2 className="ed-h2">
                    Give your agent
                    <br />a second opinion.
                  </h2>
                  <p className="ed-lead">
                    Connect Mako through MCP to investigate Solana trades, inspect market evidence,
                    and verify decision receipts.
                  </p>
                  <p className="ed-trust-note">
                    Mako signs decision receipts, not transactions. It never takes custody of your
                    wallet keys or broadcasts swaps.
                  </p>
                </div>

                <div className="ed-desk-card">
                  <div className="ed-desk-head">
                    <div className="ed-desk-tabs" role="tablist" aria-label="Supported AI clients">
                      {(Object.keys(cliCommands) as CliTabId[]).map((tabId) => (
                        <button
                          key={tabId}
                          type="button"
                          role="tab"
                          aria-selected={cliTab === tabId}
                          className="ed-desk-tab"
                          onClick={() => {
                            setCliTab(tabId);
                            setCopyState("idle");
                          }}
                        >
                          {cliCommands[tabId].label}
                        </button>
                      ))}
                    </div>

                    {copyState === "copied" && (
                      <span className="ed-desk-bell-confirm" role="status" aria-live="polite">
                        <DeskBellVerifiedIcon active size={32} />
                      </span>
                    )}
                  </div>

                  {/* Integrated Specimen Command + Inline Copy Control */}
                  <div className="ed-desk-specimen">
                    <code>{cliCommands[cliTab].command}</code>
                    <button
                      type="button"
                      className="ed-specimen-copy-btn"
                      onClick={() => void handleCopySetup()}
                    >
                      {copyState === "copied"
                        ? "Copied"
                        : copyState === "failed"
                          ? "Unavailable"
                          : "Copy"}
                    </button>
                  </div>

                  <div className="ed-desk-links">
                    <button
                      type="button"
                      className="ed-secondary-pill ed-desk-wb-btn"
                      onClick={() => onOpenWorkbench("connect")}
                    >
                      <span>Open connection guide</span>
                      <span className="ed-arrow-glyph" aria-hidden="true">
                        ↗
                      </span>
                    </button>
                    <div className="ed-desk-resources">
                      <a className="ed-text-action" href="/SKILL.md">
                        Read SKILL.md ↗
                      </a>
                      <a className="ed-text-action" href="#playbooks-inline">
                        Browse playbooks
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* ===============================================================
            PUBLICATION COLOPHON FOOTER
           =============================================================== */}
        <footer className="ed-footer">
          <div className="ed-container">
            <div className="ed-footer-grid">
              <div className="ed-footer-brand">
                <MakoWordmark />
                <p>Solana intelligence for AI agents.</p>
              </div>

              <div>
                <p className="ed-footer-col-head">Product</p>
                <ul>
                  <li>
                    <button type="button" onClick={openWorkbenchDefault}>
                      Workbench
                    </button>
                  </li>
                  <li>
                    <a href="#playbooks-inline">Playbooks</a>
                  </li>
                  <li>
                    <a href="#playbooks">Replay Lab</a>
                  </li>
                </ul>
              </div>

              <div>
                <p className="ed-footer-col-head">Resources</p>
                <ul>
                  <li>
                    <a href="#agent-guide">Agent guide</a>
                  </li>
                  <li>
                    <a href="/SKILL.md">SKILL.md</a>
                  </li>
                  <li>
                    <a href="/llms.txt">llms.txt</a>
                  </li>
                </ul>
              </div>

              <div>
                <p className="ed-footer-col-head">Evidence</p>
                <ul>
                  <li>
                    <a
                      href="https://www.coingecko.com/en/api/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      CoinGecko
                    </a>
                  </li>
                  <li>
                    <a href="#how-it-works">Jupiter Swap V2</a>
                  </li>
                  <li>
                    <a href="#agent-firewall">Solana RPC</a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="ed-footer-bottom">
              <span className="ed-footer-copy">© 2026 Mako</span>
              <a
                className="ed-footer-cg"
                href="https://www.coingecko.com/en/api/"
                target="_blank"
                rel="noreferrer"
              >
                Data provided by CoinGecko
              </a>
              <a className="ed-footer-top" href="#top">
                Back to top ↑
              </a>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
