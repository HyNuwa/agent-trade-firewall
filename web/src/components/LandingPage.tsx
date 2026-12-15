import { useMemo, useState } from "react";
import { MotionConfig } from "motion/react";
import type { PlaybookCatalogItem, ScenarioId, WorkspaceTab } from "../types";
import { CopyButton } from "./CopyButton";
import { EditorialInvestigation } from "./EditorialInvestigation";
import { LandingNav } from "./LandingNav";
import {
  DeskBellVerifiedIcon,
  InlineBarcode,
  PixelChevrons,
  Section03HalftoneL,
} from "./MakoIcons";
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
  sticker: string;
  stickerAlt: string;
  stickerClass: string;
  filterCategory: string;
};

const EDITORIAL_PRINTS: ReadonlyArray<EditorialPrint> = [
  {
    number: "01",
    title: "Pre-trade control",
    copy: "Check a proposed swap against your approved rules before signing.",
    image: "/mako/editorial/pillar-pretrade.jpg",
    alt: "Architectural engraving of three aligned isometric stone slabs with a cobalt verification thread passing cleanly through each aperture.",
    sticker: "/mako/stickers/control-pretrade.webp",
    stickerAlt: "#5276 Control Pre-Trade blue starburst sticker",
    stickerClass: "cl-print-sticker-01",
    filterCategory: "Before Signing",
  },
  {
    number: "02",
    title: "Token forensics",
    copy: "Examine mint identity, authorities, and holder concentration.",
    image: "/mako/editorial/pillar-forensics.jpg",
    alt: "Scientific engraving of two overlapping concentric plates inspected under an antique optical lens revealing a discontinuity in cobalt ink.",
    sticker: "/mako/stickers/forensics-token-mint.webp",
    stickerAlt: "#1221 Forensics Token Mint red-gold sticker",
    stickerClass: "cl-print-sticker-02",
    filterCategory: "Token & Call Checks",
  },
  {
    number: "03",
    title: "Liquidity & exits",
    copy: "Compare quotes and investigate how much of a position can exit.",
    image: "/mako/editorial/pillar-liquidity.jpg",
    alt: "Architectural cutaway engraving of a stepped geometric stone reservoir holding cobalt halftone water draining into a narrow channel.",
    sticker: "/mako/stickers/liquidity-fresh-depth.webp",
    stickerAlt: "#2524 Liquidity Fresh Depth green scalloped seal",
    stickerClass: "cl-print-sticker-03",
    filterCategory: "Prices & Exits",
  },
  {
    number: "04",
    title: "Ed25519 attestation",
    copy: "Verify the integrity of a recorded decision against its expected key.",
    image: "/mako/editorial/pillar-attestation.jpg",
    alt: "Engraved archival embossing press poised above folded ivory paper stamped with a circular cobalt guilloche impression.",
    sticker: "/mako/stickers/attested-ed25519.webp",
    stickerAlt: "#1667 Attested Ed25519 gold seal",
    stickerClass: "cl-print-sticker-04",
    filterCategory: "Policy & Audit",
  },
];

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
  sticker: string;
  stickerAlt: string;
}> = [
  {
    index: "01",
    id: "lookalike",
    title: "Counterfeit token",
    detail: "Mint mismatch against CoinGecko canonical BONK and shallow $1,407 pool liquidity.",
    stageLabel: "Identity & liquidity rules",
    verdict: "Block",
    tone: "block",
    sticker: "/mako/stickers/verdict-block.webp",
    stickerAlt: "BLOCK #5276 Mako Inspection seal",
  },
  {
    index: "02",
    id: "unindexed",
    title: "Missing market evidence",
    detail: "Routed Scorch pool lacks indexed reserve and age data; unknown never passes silently.",
    stageLabel: "Unknown-is-not-safe rule",
    verdict: "Escalate",
    tone: "escalate",
    sticker: "/mako/stickers/verdict-escalate.webp",
    stickerAlt: "ESCALATE #1221 Policy Review sticker",
  },
  {
    index: "03",
    id: "healthy",
    title: "Canonical token",
    detail: "All 11 active checks clear on Whirlpool ($189.6k depth, 227d age, 12.68 bps spread).",
    stageLabel: "All 11 active checks",
    verdict: "Allow",
    tone: "allow",
    sticker: "/mako/stickers/verdict-allow.webp",
    stickerAlt: "ALLOW #2524 Certified Verified seal",
  },
  {
    index: "04",
    id: "override",
    title: "Policy override attempt",
    detail: "Untrusted payload injects an unauthorized override field and is rejected at intake.",
    stageLabel: "Intake schema gate",
    verdict: "Schema rejected",
    tone: "rejected",
    sticker: "/mako/stickers/verdict-schema-rejected.webp",
    stickerAlt: "POLICY GATE SCHEMA REJECTED #1667 stamp",
  },
];

const PROVIDER_LOGO_MAP: ReadonlyArray<{ match: RegExp; label: string; logo: string }> = [
  { match: /coingecko/i, label: "CoinGecko", logo: "/mako/logos/coingecko.webp" },
  { match: /jupiter/i, label: "Jupiter", logo: "/mako/logos/jupiter.webp" },
  { match: /solana/i, label: "Solana", logo: "/mako/logos/solana.webp" },
];

function formatSourceLabel(raw: string): { label: string; logo?: string } {
  const hit = PROVIDER_LOGO_MAP.find((entry) => entry.match.test(raw));
  if (hit) {
    return { label: hit.label, logo: hit.logo };
  }
  return { label: raw };
}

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
              00 — THE CONTROL LAYER HERO (MOCKUP 1: 40/60 ARCHITECTURAL SPLIT)
             =============================================================== */}
          <section className="cl-hero" aria-label="Mako overview">
            <div className="cl-hero-grid">
              {/* Left 40%: Vertical FIELD TESTED Rail + Editorial Typography + Stickers */}
              <div className="cl-hero-left">
                <div className="cl-hero-rail" aria-hidden="true">
                  <span className="cl-vertical-stamp">FIELD TESTED</span>
                </div>

                <div className="cl-hero-editorial">
                  <div className="cl-hero-meta-row">
                    <div className="cl-kv">
                      <span>STATUS:</span>
                      <span>{liveAvailable ? "LIVE ENGINE" : "RECORDED MODE"}</span>
                    </div>
                    <div className="cl-kv">
                      <span>VERSION:</span>
                      <span>V 1.3</span>
                    </div>
                  </div>

                  <div className="cl-hero-main-cell">
                    <h1 className="cl-hero-title">
                      <span className="cl-hero-line">Intelligence</span>
                      <span className="cl-hero-line cl-hero-line-mid">
                        <span>before</span>
                        <PixelChevrons count={3} pixel={6} color="#141513" className="cl-hero-chevrons" />
                        <img
                          src="/mako/stickers/control-pretrade.webp"
                          alt=""
                          aria-hidden="true"
                          className="cl-hero-sticker-blue"
                          loading="eager"
                          decoding="sync"
                        />
                      </span>
                      <span className="cl-hero-line">execution.</span>
                    </h1>

                    <p className="cl-hero-subtitle">
                      Mako checks Solana trades against market data and your rules before your AI
                      agent signs.
                    </p>
                  </div>

                  <div className="cl-hero-cta-cell">
                    <a className="cl-hero-explore" href="#playbooks-inline">
                      Explore {playbooks.length} playbooks ↓
                    </a>
                    <img
                      src="/mako/stickers/forensics-token-mint.webp"
                      alt=""
                      aria-hidden="true"
                      className="cl-hero-sticker-red"
                      loading="eager"
                      decoding="sync"
                    />
                  </div>
                </div>
              </div>

              {/* Right 60%: Halftone Courtyard + Interactive Slide-to-Verify Instrument */}
              <div className="cl-hero-right">
                <div className="cl-hero-art-wrap">
                  <img
                    src="/mako/editorial/hero-portal-halftone.webp"
                    alt="Architectural print of cantilevered stone portals framed against an electric cobalt halftone sky."
                    className="cl-hero-artwork"
                    loading="eager"
                    decoding="sync"
                    fetchPriority="high"
                  />
                </div>
                <div className="cl-hero-portal-overlay">
                  <SlideToVerify
                    activeKey={scenarioKey}
                    onSelectScenario={setScenarioKey}
                    onInspectEvidence={(key) => handleInspectFromHero(key)}
                  />
                </div>
              </div>
            </div>

            {/* Bottom Architectural Attribution Strip */}
            <aside className="cl-attribution-bar" aria-label="Market evidence sources">
              <div className="cl-attribution-left">
                <span className="cl-attr-label">Evidence sources:</span>
                <a
                  href="https://www.coingecko.com/en/api/"
                  target="_blank"
                  rel="noreferrer"
                  className="cl-attr-source cl-provider-inline"
                >
                  <img
                    src="/mako/logos/coingecko.webp"
                    alt=""
                    aria-hidden="true"
                    className="cl-provider-logo"
                    loading="eager"
                    decoding="sync"
                  />
                  <span>CoinGecko</span>
                </a>
                <span className="cl-attr-dot" aria-hidden="true">
                  ·
                </span>
                <span className="cl-attr-source cl-provider-inline">
                  <img
                    src="/mako/logos/jupiter.webp"
                    alt=""
                    aria-hidden="true"
                    className="cl-provider-logo"
                    loading="eager"
                    decoding="sync"
                  />
                  <span>Jupiter</span>
                </span>
                <span className="cl-attr-dot" aria-hidden="true">
                  ·
                </span>
                <span className="cl-attr-source cl-provider-inline">
                  <img
                    src="/mako/logos/solana.webp"
                    alt=""
                    aria-hidden="true"
                    className="cl-provider-logo"
                    loading="eager"
                    decoding="sync"
                  />
                  <span>Solana</span>
                </span>
              </div>

              <div className="cl-attribution-right">
                <span>
                  {liveAvailable ? "Live API ready · Recorded replay" : "Recorded replay · Zero keys"}
                </span>
                <PixelChevrons count={3} pixel={2} color="#141513" className="cl-attr-chevrons" />
                <span>© 2026</span>
              </div>
            </aside>
          </section>

          {/* ===============================================================
              01 — HOW IT WORKS (MOCKUP 2: COBALT BANNER + INVESTIGATION SHEET)
             =============================================================== */}
          <EditorialInvestigation
            activeKey={scenarioKey}
            onSelectScenario={setScenarioKey}
            onOpenWorkbench={onOpenWorkbench}
          />

          {/* ===============================================================
              02 — PLAYBOOKS (MOCKUP 3: ARCHITECTURAL 4-COL PRINTS + STICKERS + INDEX)
             =============================================================== */}
          <section className="cl-s02-section" id="playbooks-inline">
            <div className="cl-s02-frame-bar">
              <div className="cl-s02-bar-cell">
                <span className="ed-mono-meta">02 / Playbooks</span>
                <span className="cl-active-badge">
                  <span className="cl-cobalt-dot" aria-hidden="true" />
                  ACTIVE
                </span>
              </div>
              <div className="cl-s02-bar-cell cl-s02-bar-mid">
                <span className="ed-mono-meta">STATUS: FIELD TESTED · VERSION V1.3 · 2149821-883</span>
              </div>
              <div className="cl-s02-bar-cell cl-s02-bar-right">
                <span className="ed-mono-meta ed-tabular">
                  {playbooks.length} playbooks · MCP + REST · 5 workflows
                </span>
              </div>
            </div>

            <div className="cl-s02-body-shell">
              <div className="cl-s02-header">
                <h2 className="ed-h2">
                  <span>Ten ways to investigate</span>
                  <span className="cl-h2-line">
                    <span>before acting.</span>
                    <span className="cl-s02-chevrons-wrap" aria-hidden="true">
                      <PixelChevrons count={3} pixel={4} color="#141513" />
                      <PixelChevrons count={3} pixel={4} color="#141513" />
                    </span>
                    <span className="cl-inline-stamp">FIELD TESTED</span>
                  </span>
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

              {/* 02A — Four Architectural Framed Print Columns with Real Stickers */}
              <div className="cl-prints-grid" aria-label="Core capability prints">
                {EDITORIAL_PRINTS.map((print) => (
                  <button
                    key={print.number}
                    type="button"
                    className="cl-print-cell"
                    onClick={() => handleSelectPillar(print.filterCategory)}
                  >
                    <div className="cl-print-art-box">
                      <div className="cl-print-frame">
                        <img
                          src={print.image}
                          alt={print.alt}
                          loading="eager"
                          decoding="sync"
                          className="cl-print-img"
                        />
                      </div>
                      <img
                        src={print.sticker}
                        alt={print.stickerAlt}
                        loading="eager"
                        decoding="sync"
                        className={`cl-print-sticker ${print.stickerClass}`}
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
            </div>

            {/* 02B — Full Searchable & Filterable Playbook Index */}
            <div className="ed-container cl-index-wrap" id="playbook-index">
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
                                <dd className="cl-source-list">
                                  {item.sources.map((src, sIdx) => {
                                    const info = formatSourceLabel(src);
                                    return (
                                      <span key={`${src}-${sIdx}`} className="cl-provider-inline">
                                        {info.logo && (
                                          <img
                                            src={info.logo}
                                            alt=""
                                            aria-hidden="true"
                                            className="cl-provider-logo cl-provider-logo-sm"
                                            loading="eager"
                                            decoding="sync"
                                          />
                                        )}
                                        <span>{info.label}</span>
                                      </span>
                                    );
                                  })}
                                </dd>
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
          </section>

          {/* ===============================================================
              03 — RECORDED EVIDENCE (MOCKUP 4: VERDICT STICKER LEDGER + EPISTEMIC GRID)
             =============================================================== */}
          <section className="cl-s03-section" id="agent-firewall">
            <div className="cl-s03-topbar">
              <div className="ed-container cl-s03-topbar-inner">
                <div className="cl-s03-topbar-left">
                  <span className="ed-mono-meta">03 / Recorded evidence · agent-demo-v1</span>
                  <PixelChevrons count={3} pixel={2} color="#153BF2" />
                  <span className="ed-mono-meta cl-s03-status">STATUS: ACTIVE · VERSION V1.3</span>
                </div>
                <a className="ed-mono-link" href="#playbooks">
                  View Replay Lab ↗
                </a>
              </div>
            </div>

            <div className="ed-container cl-s03-body">
              <div className="cl-s03-header">
                <div className="cl-s03-title-wrap">
                  <h2 className="ed-h2">
                    <span className="cl-s03-line-1">
                      <span>See what the decision</span>
                      <Section03HalftoneL />
                    </span>
                    <span className="cl-h2-line">
                      <span>was based on.</span>
                      <span className="cl-s03-faint-chevrons" aria-hidden="true">
                        <PixelChevrons count={3} pixel={3} color="#A6A39B" />
                        <PixelChevrons count={3} pixel={3} color="#A6A39B" />
                      </span>
                    </span>
                  </h2>
                </div>

                <div className="cl-s03-lead-box">
                  <PixelChevrons count={1} pixel={3} color="#153BF2" className="cl-lead-arrow" />
                  <p className="ed-lead">
                    Inspect the recorded observations, the rules they triggered, and the receipt
                    issued for each decision.
                  </p>
                </div>
              </div>

              <div className="cl-ledger" role="list" aria-label="Recorded verification scenarios">
                {EVIDENCE_LEDGER.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    role="listitem"
                    className="cl-ledger-row"
                    onClick={() => onOpenWorkbench("firewall", row.id)}
                  >
                    <span className="ed-ledger-num ed-tabular">{row.index}</span>
                    <div className="ed-ledger-main">
                      <span className="cl-ledger-title">{row.title}</span>
                      <span className="ed-mono-meta">{row.stageLabel}</span>
                    </div>
                    <span className="ed-ledger-detail">{row.detail}</span>
                    <div className="cl-ledger-sticker-cell">
                      <img
                        src={row.sticker}
                        alt={row.stickerAlt}
                        loading="eager"
                        decoding="sync"
                        className="cl-ledger-sticker"
                        data-tone={row.tone}
                      />
                      <span className="ed-sr-only">{row.verdict}</span>
                    </div>
                    <span className="ed-ledger-arrow" aria-hidden="true">
                      ↗
                    </span>
                  </button>
                ))}
              </div>

              {/* Epistemic Boundaries 3-Column Boxed Grid */}
              <div className="cl-epistemic" role="note" aria-label="What a verdict means">
                <div className="cl-epistemic-heading">
                  <h3 className="ed-epistemic-title">What a verdict means</h3>
                  <PixelChevrons count={3} pixel={2} color="#153BF2" />
                </div>

                <div className="cl-epistemic-grid">
                  <div className="cl-epistemic-cell">
                    <p className="cl-epistemic-head">
                      <span>Recorded evidence</span>
                      <span className="cl-cobalt-square" aria-hidden="true" />
                    </p>
                    <p className="ed-epistemic-body">
                      A recording reflects observations at capture time. It is not a current market
                      quote. Live mode evaluates fresh provider data inside the Workbench.
                    </p>
                  </div>
                  <div className="cl-epistemic-cell">
                    <p className="cl-epistemic-head">
                      <span>Policy decisions</span>
                      <span className="cl-cobalt-square" aria-hidden="true" />
                    </p>
                    <p className="ed-epistemic-body">
                      Allow means the configured checks passed at evaluation time. It does not
                      guarantee a profitable or safe trade. Schema rejections occur before policy
                      evaluation.
                    </p>
                  </div>
                  <div className="cl-epistemic-cell">
                    <p className="cl-epistemic-head">
                      <span>Receipt integrity</span>
                      <span className="cl-cobalt-square" aria-hidden="true" />
                    </p>
                    <p className="ed-epistemic-body">
                      A valid Ed25519 receipt establishes integrity against the expected attestation
                      key. It does not independently prove that external market data was correct.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="cl-s03-bottom-strip">
              <div className="ed-container cl-s03-bottom-inner">
                <span className="ed-mono-meta">© 2026 MAKO LABS · CONTROL LAYER</span>
              </div>
            </div>
          </section>

          {/* ===============================================================
              04 — READY TO VERIFY CTA + MCP CONNECT + BLUEPRINT PLATE (MOCKUP 5)
             =============================================================== */}
          <section className="cl-s04-section" id="agent-guide">
            <div className="ed-container cl-s04-grid">
              <div className="cl-s04-left">
                <p className="ed-mono-meta cl-s04-kicker">
                  STATUS: PRODUCTION // VERSION: V 1.3 // ENGINE: ACTIVE
                </p>

                <h2 className="cl-s04-title">
                  <span>Ready to verify</span>
                  <span className="cl-h2-line">
                    <span>before signing?</span>
                    <span className="cl-s04-chevrons" aria-hidden="true">
                      <PixelChevrons count={3} pixel={5} color="#153BF2" />
                      <PixelChevrons count={3} pixel={5} color="#153BF2" />
                    </span>
                  </span>
                </h2>

                <p className="ed-lead cl-s04-lead">
                  Mako checks Solana trades against market data, policy rules, and cryptographic
                  receipts before your AI agent signs.
                </p>

                <div className="cl-s04-actions">
                  <button type="button" className="ed-btn-primary" onClick={openWorkbenchDefault}>
                    <span>Open Workbench</span>
                    <span className="ed-arrow-glyph" aria-hidden="true">
                      ↗
                    </span>
                  </button>
                  <button
                    type="button"
                    className="cl-guide-pill"
                    onClick={() => onOpenWorkbench("connect")}
                  >
                    <span>Read Agent Guide</span>
                    <span className="cl-version-chip">V 1.3</span>
                  </button>
                </div>

                {/* Compact Interactive MCP Quick-Connect Strip (100% real copy + client tabs) */}
                <div className="cl-mcp-bar" aria-label="Connect AI assistant via MCP">
                  <div className="cl-mcp-head">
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

                    {copyState === "copied" ? (
                      <span className="ed-desk-bell-confirm" role="status" aria-live="polite">
                        <DeskBellVerifiedIcon active size={30} />
                      </span>
                    ) : (
                      <a className="ed-mono-link" href="/SKILL.md">
                        SKILL.md ↗
                      </a>
                    )}
                  </div>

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

                  <p className="cl-mcp-trust">
                    Mako signs decision receipts, not transactions. Read-only MCP · zero wallet
                    custody.
                  </p>
                </div>
              </div>

              {/* Right Blueprint Courtyard Plate with Dashed Architectural Crosshairs */}
              <div className="cl-s04-right">
                <div className="cl-blueprint-stage">
                  <div className="cl-blueprint-frame">
                    <img
                      src="/mako/editorial/hero-portal-halftone.webp"
                      alt="Architectural blueprint plate of cantilevered stone halls under cobalt sky."
                      loading="eager"
                      decoding="sync"
                      className="cl-blueprint-img"
                    />
                    <span className="cl-field-pill">FIELD TESTED 2026</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* ===============================================================
            DEEP COBALT UTILITY BAND + OBSIDIAN EDITORIAL FOOTER (MOCKUP 5)
           =============================================================== */}
        <footer className="cl-footer">
          <div className="cl-footer-cobalt-band" aria-hidden="true">
            <div className="cl-footer-band-inner">
              <span>&gt;&gt;&gt;&gt;&gt;&gt;&gt;</span>
              <span className="cl-band-barcode">
                <InlineBarcode width={52} height={15} color="#FAF8F2" />
                <span>2149821-883</span>
              </span>
              <span className="cl-band-title">MAKO PRE-TRADE VERIFICATION PLATFORM</span>
              <span className="cl-band-hide-sm">&gt;&gt;&gt;&gt;&gt;&gt;&gt;</span>
              <span className="cl-band-barcode cl-band-hide-sm">
                <InlineBarcode width={52} height={15} color="#FAF8F2" />
                <span>2149821-883</span>
              </span>
            </div>
          </div>

          <div className="cl-footer-obsidian">
            <div className="ed-container cl-footer-main">
              <div className="cl-footer-brand">
                <div className="cl-footer-lockup">
                  <a href="#top" className="cl-footer-giant-wordmark" aria-label="Mako top">
                    MAKO
                  </a>
                  <img
                    src="/mako/logos/mako.webp"
                    alt=""
                    aria-hidden="true"
                    className="cl-footer-logo-mark"
                    loading="eager"
                    decoding="sync"
                  />
                </div>
                <p className="cl-footer-tag-primary">Intelligence before execution.</p>
                <p className="cl-footer-tag-sub">Solana Trade Policy Engine</p>
              </div>

              <div className="cl-footer-cols">
                <div>
                  <p className="cl-footer-col-head">
                    <span className="cl-cobalt-dot" aria-hidden="true" />
                    PRODUCT
                  </p>
                  <ul>
                    <li>
                      <a href="#how-it-works">How it works</a>
                    </li>
                    <li>
                      <a href="#playbooks-inline">Playbooks</a>
                    </li>
                    <li>
                      <a href="#playbooks">Replay Lab</a>
                    </li>
                    <li>
                      <button type="button" onClick={openWorkbenchDefault}>
                        Workbench
                      </button>
                    </li>
                  </ul>
                </div>

                <div>
                  <p className="cl-footer-col-head">
                    <span className="cl-cobalt-dot" aria-hidden="true" />
                    DEVELOPERS
                  </p>
                  <ul>
                    <li>
                      <button type="button" onClick={() => onOpenWorkbench("connect")}>
                        MCP Server
                      </button>
                    </li>
                    <li>
                      <a href="/llms.txt">REST API / llms.txt</a>
                    </li>
                    <li>
                      <button type="button" onClick={() => onOpenWorkbench("verify")}>
                        Ed25519 Receipts
                      </button>
                    </li>
                    <li>
                      <a href="/SKILL.md">Agent Guide</a>
                    </li>
                  </ul>
                </div>

                <div>
                  <p className="cl-footer-col-head">
                    <span className="cl-cobalt-dot" aria-hidden="true" />
                    EVIDENCE
                  </p>
                  <ul>
                    <li>
                      <a
                        href="https://www.coingecko.com/en/api/"
                        target="_blank"
                        rel="noreferrer"
                        className="cl-provider-inline"
                      >
                        <img
                          src="/mako/logos/coingecko.webp"
                          alt=""
                          aria-hidden="true"
                          className="cl-provider-logo"
                          loading="eager"
                          decoding="sync"
                        />
                        <span>CoinGecko</span>
                      </a>
                    </li>
                    <li>
                      <a href="#how-it-works" className="cl-provider-inline">
                        <img
                          src="/mako/logos/jupiter.webp"
                          alt=""
                          aria-hidden="true"
                          className="cl-provider-logo"
                          loading="eager"
                          decoding="sync"
                        />
                        <span>Jupiter</span>
                      </a>
                    </li>
                    <li>
                      <a href="#agent-firewall" className="cl-provider-inline">
                        <img
                          src="/mako/logos/solana.webp"
                          alt=""
                          aria-hidden="true"
                          className="cl-provider-logo"
                          loading="eager"
                          decoding="sync"
                        />
                        <span>Solana</span>
                      </a>
                    </li>
                    <li>
                      <a href="#agent-firewall">Squads v4 Devnet</a>
                    </li>
                  </ul>
                </div>
              </div>

              {/* Lush Overlapping Real Sticker Collage (Mockup 5 bottom-right) */}
              <div className="cl-footer-stickers" aria-hidden="true">
                <img
                  src="/mako/stickers/control-pretrade.webp"
                  alt=""
                  className="cl-fs-1"
                  loading="eager"
                  decoding="sync"
                />
                <img
                  src="/mako/stickers/forensics-token-mint.webp"
                  alt=""
                  className="cl-fs-2"
                  loading="eager"
                  decoding="sync"
                />
                <img
                  src="/mako/stickers/liquidity-fresh-depth.webp"
                  alt=""
                  className="cl-fs-3"
                  loading="eager"
                  decoding="sync"
                />
                <img
                  src="/mako/stickers/verdict-allow.webp"
                  alt=""
                  className="cl-fs-4"
                  loading="eager"
                  decoding="sync"
                />
                <img
                  src="/mako/stickers/verdict-block.webp"
                  alt=""
                  className="cl-fs-5"
                  loading="eager"
                  decoding="sync"
                />
              </div>
            </div>

            <div className="cl-footer-bottom">
              <div className="ed-container cl-footer-bottom-inner">
                <span className="cl-footer-op">
                  <span className="cl-cobalt-dot" aria-hidden="true" />
                  STATUS: ALL SYSTEMS OPERATIONAL
                </span>
                <span className="cl-footer-ver">VERSION: V 1.3</span>
                <span className="cl-footer-bar">
                  <InlineBarcode width={48} height={14} color="#8D909A" />
                  <span>2149821-883</span>
                </span>
                <a
                  className="cl-footer-cg"
                  href="https://www.coingecko.com/en/api/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Data provided by CoinGecko
                </a>
                <span className="cl-footer-copy">© 2026 MAKO</span>
                <a className="cl-footer-top" href="#top">
                  Back to top ↑
                </a>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
