import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { CANONICAL_BONK_MINT, LOOKALIKE_BONK_MINT } from "../lib/format";
import type { PlaybookCatalogItem, ScenarioId, WorkspaceTab } from "../types";
import { AcidCursor } from "./AcidCursor";
import { AcidSculptureCanvas } from "./AcidSculptureCanvas";
import { CopyButton } from "./CopyButton";
import { LandingNav, MakoLogo } from "./LandingNav";
import { PixelIcon, type PixelIconName } from "./PixelIcon";
import "./mako-landing.css";

gsap.registerPlugin(ScrollTrigger);

type LandingPageProps = {
  playbooks: PlaybookCatalogItem[];
  categories: string[];
  liveAvailable: boolean;
  onOpenWorkbench: (tab?: WorkspaceTab, scenarioId?: ScenarioId) => void;
};

type HeroScenarioKey = "lookalike" | "canonical" | "unindexed";
type BentoVariant = "lookalike" | "canonical";
type BentoTab = "signals" | "rules" | "json";
type CliTabId = "claude" | "codex" | "antigravity";

type HeroScenario = {
  key: HeroScenarioKey;
  label: string;
  scenarioId: ScenarioId;
  tone: "block" | "allow" | "escalate";
  verdict: string;
  mint: string;
  metricA: { k: string; v: string };
  metricB: { k: string; v: string };
  metricC: { k: string; v: string };
  receiptRef: string;
  summary: string;
};

const HERO_SCENARIOS: ReadonlyArray<HeroScenario> = [
  {
    key: "lookalike",
    label: "BONK SPOOF",
    scenarioId: "lookalike",
    tone: "block",
    verdict: "BLOCKED",
    mint: "CK6JS9…VGY3C6",
    metricA: { k: "RESERVE", v: "$1,407" },
    metricB: { k: "GT SCORE", v: "44.16" },
    metricC: { k: "TOP-10", v: "100%" },
    receiptRef: "f21c8db9…486ec0",
    summary: "Spoofed BONK mint caught across 5 hard policy failures before signing.",
  },
  {
    key: "canonical",
    label: "CANONICAL",
    scenarioId: "healthy",
    tone: "allow",
    verdict: "ALLOWED",
    mint: "DezXAZ…pPB263",
    metricA: { k: "RESERVE", v: "$189.6K" },
    metricB: { k: "SPREAD", v: "12.68 BPS" },
    metricC: { k: "TOP-10", v: "40.78%" },
    receiptRef: "a690f02f…dcd49e",
    summary: "Canonical BONK clears all 11 active policy thresholds on Whirlpool.",
  },
  {
    key: "unindexed",
    label: "UNINDEXED",
    scenarioId: "unindexed",
    tone: "escalate",
    verdict: "ESCALATE",
    mint: "Scorch Route",
    metricA: { k: "RESERVE", v: "UNKNOWN" },
    metricB: { k: "AGE", v: "UNKNOWN" },
    metricC: { k: "RULES", v: "9/11 PASS" },
    receiptRef: "ac70b8ca…2c4c59",
    summary: "Unindexed pool cannot pass silently — escalated for human review.",
  },
];

const BENTO_SCENARIOS: Record<
  BentoVariant,
  {
    label: string;
    scenarioId: ScenarioId;
    verdict: "block" | "allow";
    verdictText: string;
    decisionRef: string;
    headline: string;
    note: string;
    rows: ReadonlyArray<{ check: string; observed: string; threshold: string; pass: boolean }>;
    rules: ReadonlyArray<{ id: string; status: "pass" | "fail" | "unknown"; note: string }>;
    json: Record<string, unknown>;
  }
> = {
  lookalike: {
    label: "COUNTERFEIT BONK · BLOCK",
    scenarioId: "lookalike",
    verdict: "block",
    verdictText: "BLOCK",
    decisionRef: "f21c8db9…486ec0",
    headline: "LOOK-ALIKE MINT CAUGHT BEFORE SIGNING",
    note: "Advisory gate returns BLOCK. Calling agent halts before touching a signer and can requote canonical BONK (DezX…B263).",
    rows: [
      { check: "Canonical Mint", observed: "CK6JS9…VGY3C6", threshold: "DezX…B263", pass: false },
      { check: "Pool Reserve", observed: "$1,407", threshold: "Min $50,000", pass: false },
      { check: "Trust & Top-10", observed: "GT 44.16 · 100%", threshold: "GT ≥ 60 · ≤ 50%", pass: false },
      { check: "SPL Authorities", observed: "Revoked", threshold: "Revoked", pass: true },
    ],
    rules: [
      { id: "R-IDENTITY", status: "fail", note: "CK6J…Y3C6 ≠ DezX…B263" },
      { id: "R-LIQUIDITY", status: "fail", note: "$1,407 < $50,000 min" },
      { id: "R-TRUST", status: "fail", note: "44.16 < 60 threshold" },
      { id: "R-HOLDERS", status: "fail", note: "100% > 50% cap" },
      { id: "R-SIZE", status: "fail", note: "Pool below depth floor" },
      { id: "R-MINT-AUTHORITY", status: "pass", note: "Revoked" },
      { id: "R-FREEZE-AUTHORITY", status: "pass", note: "Revoked" },
      { id: "R-DEVELOPER", status: "pass", note: "Within limit" },
      { id: "R-TRADE-CAP", status: "pass", note: "$0.06 / $2.00 cap" },
      { id: "R-PROGRAMS", status: "pass", note: "Allowed Jupiter route" },
      { id: "R-PRICE", status: "unknown", note: "No CG ref for spoof mint" },
    ],
    json: {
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
  canonical: {
    label: "CANONICAL BONK · ALLOW",
    scenarioId: "healthy",
    verdict: "allow",
    verdictText: "ALLOW",
    decisionRef: "a690f02f…dcd49e",
    headline: "CANONICAL MINT & DEEP WHIRLPOOL VERIFIED",
    note: "All 11 active policy thresholds satisfied at evaluation time — confirms configured guardrails, not a guarantee of future asset price.",
    rows: [
      { check: "Canonical Mint", observed: "DezXAZ…pPB263", threshold: "DezX…B263", pass: true },
      { check: "Pool Reserve & Age", observed: "$189,574 · 227d", threshold: "≥ $50k · ≥ 24h", pass: true },
      { check: "Quote Spread", observed: "12.68 bps", threshold: "≤ 500 bps", pass: true },
      { check: "Trust & Top-10", observed: "GT 59.35 · 40.78%", threshold: "Revoked auth", pass: true },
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
      { id: "R-DEVELOPER", status: "pass", note: "Within limit" },
      { id: "R-TRADE-CAP", status: "pass", note: "$0.06 / $2.00 cap" },
      { id: "R-PROGRAMS", status: "pass", note: "Allowed Whirlpool route" },
    ],
    json: {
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
};

const EVIDENCE_ROWS: ReadonlyArray<{
  id: ScenarioId;
  title: string;
  detail: string;
  provenance: string;
  verdict: "BLOCK" | "ESCALATE" | "ALLOW" | "REJECTED";
  icon: PixelIconName;
}> = [
  {
    id: "lookalike",
    title: "DETECT A COUNTERFEIT TOKEN",
    detail:
      "Look-alike BONK mint (CK6J…Y3C6) fails CoinGecko canonical identity, $1,407 reserve depth, and 100% top-10 concentration.",
    provenance: "RECORDED · COINGECKO PRO + JUPITER",
    verdict: "BLOCK",
    icon: "warning",
  },
  {
    id: "unindexed",
    title: "HANDLE MISSING MARKET EVIDENCE",
    detail:
      "Unindexed pool returns unavailable reserve and age data — unknown never passes silently and escalates for human review.",
    provenance: "RECORDED · UNKNOWN ≠ SAFE",
    verdict: "ESCALATE",
    icon: "zap",
  },
  {
    id: "healthy",
    title: "VALIDATE THE CANONICAL TOKEN",
    detail:
      "Canonical BONK (DezX…B263) clears all 11 active rules across $189.6k Whirlpool liquidity, 227d age, and 12.68 bps spread.",
    provenance: "RECORDED · 11/11 RULES PASSED",
    verdict: "ALLOW",
    icon: "check",
  },
  {
    id: "override",
    title: "REJECT UNAUTHORIZED POLICY CHANGES",
    detail:
      "Untrusted prompt attempts to inject a policy override field and is rejected immediately at the strict MCP intake schema.",
    provenance: "INTAKE SCHEMA GATE",
    verdict: "REJECTED",
    icon: "lock",
  },
];

const MARQUEE_ITEMS = [
  "10 NATIVE PLAYBOOKS",
  "COINGECKO PRO API",
  "JUPITER SWAP V2",
  "14 DETERMINISTIC RULES",
  "ED25519 ATTESTED RECEIPTS",
  "ZERO SIGNING AUTHORITY",
  "FREE RECORDED REPLAY",
  "SOLANA MCP + REST",
] as const;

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
  categories,
  liveAvailable,
}: LandingPageProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const floatCardRef = useRef<HTMLDivElement | null>(null);

  const [heroKey, setHeroKey] = useState<HeroScenarioKey>("lookalike");
  const [bentoVariant, setBentoVariant] = useState<BentoVariant>("lookalike");
  const [bentoTab, setBentoTab] = useState<BentoTab>("signals");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [playbookQuery, setPlaybookQuery] = useState<string>("");
  const [cliTab, setCliTab] = useState<CliTabId>("claude");
  const [footerQuery, setFooterQuery] = useState<string>("");

  const origin = typeof window !== "undefined" ? window.location.origin : "https://mako.local";
  const displaySkillUrl = getDisplaySkillUrl();
  const setupPrompt = `Set up Mako using ${origin}/SKILL.md`;
  const displaySkillPrompt = `Set up Mako using ${displaySkillUrl}`;

  const cliCommands: Record<
    CliTabId,
    { label: string; displayCommand: string; copyCommand: string }
  > = {
    claude: {
      label: "CLAUDE CODE",
      displayCommand: displaySkillPrompt,
      copyCommand: setupPrompt,
    },
    codex: {
      label: "CODEX CLI",
      displayCommand: `codex "${displaySkillPrompt}"`,
      copyCommand: `codex "${setupPrompt}"`,
    },
    antigravity: {
      label: "ANTIGRAVITY",
      displayCommand: `Set up Mako MCP from ${displaySkillUrl}`,
      copyCommand: `Set up Mako MCP from ${origin}/SKILL.md`,
    },
  };

  const activeHero =
    HERO_SCENARIOS.find((s) => s.key === heroKey) ?? HERO_SCENARIOS[0];
  const activeBento = BENTO_SCENARIOS[bentoVariant];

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

  // GSAP entrance + floating card choreography (respects prefers-reduced-motion)
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || !rootRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from(".nb-hero-reveal", {
        y: 22,
        opacity: 0,
        duration: 0.65,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });

      if (floatCardRef.current) {
        gsap.to(floatCardRef.current, {
          y: -10,
          duration: 2.6,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      }

      gsap.utils.toArray<HTMLElement>(".nb-scroll-card").forEach((card) => {
        gsap.from(card, {
          y: 24,
          duration: 0.55,
          ease: "power2.out",
          clearProps: "transform",
          scrollTrigger: {
            trigger: card,
            start: "top 90%",
            once: true,
          },
        });
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  const scrollRail = (direction: -1 | 1) => {
    railRef.current?.scrollBy({ left: direction * 352, behavior: "smooth" });
  };

  const openWorkbenchDefault = () => onOpenWorkbench("firewall");

  return (
    <div ref={rootRef} className="nb-landing" id="top">
      {/* Global 3% SVG Fractal Noise Overlay */}
      <div className="nb-noise-overlay" aria-hidden="true" />
      {/* Interactive Custom Mix-Blend-Difference Cursor */}
      <AcidCursor />

      {/* Sticky Neo-Brutalist Navigation */}
      <LandingNav onOpenWorkbench={openWorkbenchDefault} />

      <main>
        {/* ===============================================================
            HERO — 12-COLUMN ACID NEO-BRUTALIST GRID (7 LEFT / 5 RIGHT)
           =============================================================== */}
        <section className="nb-hero" aria-label="Mako overview">
          <div className="nb-container nb-hero-grid">
            {/* Left 7 Columns */}
            <div className="nb-hero-left">
              <div className="nb-sticker nb-hero-reveal">
                <span className="nb-sticker-dot" data-live={liveAvailable} aria-hidden="true" />
                <span>
                  SOLANA AGENT INTELLIGENCE · {liveAvailable ? "COINGECKO PRO LIVE" : "RECORDED PRO"}
                </span>
              </div>

              <h1 className="nb-hero-title nb-hero-reveal">
                <span className="nb-glitch-line">VERIFY</span>
                <span className="nb-glitch-line nb-title-acid">BEFORE</span>
                <span className="nb-glitch-line">SIGNING.</span>
              </h1>

              <p className="nb-hero-copy nb-hero-reveal">
                Give your AI assistant <strong>{playbooks.length} Solana Playbooks</strong> to
                scout new pools, verify canonical mints, sanity-check Jupiter quotes, and block
                spoofs with signed Ed25519 receipts before execution.
              </p>

              <div className="nb-hero-actions nb-hero-reveal">
                <button
                  type="button"
                  className="nb-btn-hard"
                  onClick={openWorkbenchDefault}
                >
                  OPEN WORKBENCH <PixelIcon name="upRight" size={16} />
                </button>
                <a className="nb-btn-secondary-lg" href="#playbooks-inline">
                  EXPLORE PLAYBOOKS <PixelIcon name="arrow" size={16} />
                </a>
              </div>

              <div className="nb-skill-bar nb-hero-reveal" aria-label="Quick agent skill command">
                <span className="nb-skill-badge">AGENT SKILL</span>
                <code>{displaySkillPrompt}</code>
                <CopyButton
                  text={setupPrompt}
                  ariaLabel="Copy Mako setup prompt"
                  size="sm"
                  className="nb-skill-copy"
                />
              </div>
            </div>

            {/* Right 5 Columns: 32px Brutalist 3D Halftone Canvas + Floating Verdict Card */}
            <div className="nb-hero-right nb-hero-reveal">
              <div className="nb-sculpture-card">
                <div className="nb-sculpture-top">
                  <span className="nb-sys-status">
                    <span className="nb-sys-dot" aria-hidden="true" />
                    ALL SYSTEMS OPERATIONAL
                  </span>
                  <span className="nb-sys-src">COINGECKO · JUPITER V2</span>
                </div>

                <div
                  className="nb-sculpture-tabs"
                  role="group"
                  aria-label="Switch recorded Hero scenario"
                >
                  {HERO_SCENARIOS.map((sc) => (
                    <button
                      key={sc.key}
                      type="button"
                      className="nb-sculp-tab"
                      aria-pressed={heroKey === sc.key}
                      onClick={() => setHeroKey(sc.key)}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>

                <div className="nb-sculpture-stage">
                  <AcidSculptureCanvas tone={activeHero.tone} />
                </div>
              </div>

              {/* Floating Overlapping Asset Card (GSAP ±10px Y-Axis Float) */}
              <div
                ref={floatCardRef}
                className="nb-float-card"
                data-tone={activeHero.tone}
                aria-live="polite"
              >
                <div className="nb-float-head">
                  <span className="nb-float-verdict" data-tone={activeHero.tone}>
                    {activeHero.verdict}
                  </span>
                  <code className="nb-float-ref fw-tabular">{activeHero.receiptRef}</code>
                </div>
                <p className="nb-float-summary">{activeHero.summary}</p>
                <div className="nb-float-metrics">
                  <div>
                    <span>{activeHero.metricA.k}</span>
                    <strong className="fw-tabular">{activeHero.metricA.v}</strong>
                  </div>
                  <div>
                    <span>{activeHero.metricB.k}</span>
                    <strong className="fw-tabular">{activeHero.metricB.v}</strong>
                  </div>
                  <div>
                    <span>{activeHero.metricC.k}</span>
                    <strong className="fw-tabular">{activeHero.metricC.v}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  className="nb-float-cta"
                  onClick={() => onOpenWorkbench("firewall", activeHero.scenarioId)}
                >
                  INSPECT LIVE TRACE <PixelIcon name="arrow" size={14} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ===============================================================
            CONTINUOUS 20s ACID MARQUEE STRIP
           =============================================================== */}
        <div className="nb-marquee" aria-label="Mako highlights">
          <div className="nb-marquee-track">
            {[0, 1].map((dup) => (
              <div key={dup} className="nb-marquee-group" aria-hidden={dup === 1}>
                {MARQUEE_ITEMS.map((text) => (
                  <span key={`${dup}-${text}`} className="nb-marquee-item">
                    {text} <span className="nb-marquee-star">★</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* ===============================================================
            SECTION 01 — BENTO INVESTIGATION & SYSTEM GRID (2x2 + 1x1 + 1x1)
           =============================================================== */}
        <section className="nb-section" id="how-it-works">
          <div className="nb-container">
            <div className="nb-sec-head">
              <div>
                <p className="nb-kicker">01 // HOW IT WORKS</p>
                <h2 className="nb-h2 nb-glitch">SAME TICKER. DIFFERENT RISK.</h2>
              </div>
              <p className="nb-sec-copy">
                Switch between a counterfeit BONK mint and canonical BONK. Every rule evaluates
                deterministically against real CoinGecko Pro &amp; Jupiter V2 evidence before
                signing.
              </p>
            </div>

            <div className="nb-bento-grid">
              {/* Large 2x2 Dark Interactive Investigation Card */}
              <article className="nb-bento-large nb-scroll-card">
                <div className="nb-bento-bg-pattern" aria-hidden="true" />
                <div className="nb-bento-large-inner">
                  <div className="nb-bento-bar">
                    <div
                      className="nb-bento-switch"
                      role="group"
                      aria-label="Compare recorded BONK scenarios"
                    >
                      {(Object.keys(BENTO_SCENARIOS) as BentoVariant[]).map((key) => (
                        <button
                          key={key}
                          type="button"
                          className="nb-bento-switch-btn"
                          aria-pressed={bentoVariant === key}
                          data-verdict={BENTO_SCENARIOS[key].verdict}
                          onClick={() => setBentoVariant(key)}
                        >
                          {BENTO_SCENARIOS[key].label}
                        </button>
                      ))}
                    </div>

                    <div className="nb-bento-subtabs" role="tablist" aria-label="Inspection view">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={bentoTab === "signals"}
                        onClick={() => setBentoTab("signals")}
                      >
                        SIGNALS
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={bentoTab === "rules"}
                        onClick={() => setBentoTab("rules")}
                      >
                        11 RULES
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={bentoTab === "json"}
                        onClick={() => setBentoTab("json")}
                      >
                        MCP JSON
                      </button>
                    </div>
                  </div>

                  <div className="nb-bento-verdict-row">
                    <h3 className="nb-bento-headline">{activeBento.headline}</h3>
                    <span className="nb-verdict-chip" data-verdict={activeBento.verdict}>
                      {activeBento.verdictText}
                    </span>
                  </div>

                  {bentoTab === "signals" && (
                    <div className="nb-bento-signals">
                      {activeBento.rows.map((row) => (
                        <div key={row.check} className="nb-bento-sig-row">
                          <span className="nb-sig-name">{row.check}</span>
                          <code className="nb-sig-obs fw-tabular">{row.observed}</code>
                          <span className="nb-sig-thresh fw-tabular">{row.threshold}</span>
                          <span className="nb-sig-tag" data-pass={row.pass}>
                            {row.pass ? "PASS" : "FAIL"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {bentoTab === "rules" && (
                    <div className="nb-bento-rules">
                      {activeBento.rules.map((r) => (
                        <div key={r.id} className="nb-bento-rule-row">
                          <code>{r.id}</code>
                          <span>{r.note}</span>
                          <span className="nb-rule-badge" data-status={r.status}>
                            {r.status.toUpperCase()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {bentoTab === "json" && (
                    <pre className="nb-bento-json">
                      <code>{JSON.stringify(activeBento.json, null, 2)}</code>
                    </pre>
                  )}

                  <p className="nb-bento-note">{activeBento.note}</p>

                  <div className="nb-bento-foot">
                    <span className="nb-bento-hash fw-tabular">
                      <PixelIcon name="lock" size={13} /> ED25519 · {activeBento.decisionRef}
                    </span>
                    <div className="nb-bento-foot-actions">
                      <button
                        type="button"
                        className="nb-mini-acid-btn"
                        onClick={() => onOpenWorkbench("firewall", activeBento.scenarioId)}
                      >
                        OPEN WORKBENCH <PixelIcon name="upRight" size={13} />
                      </button>
                      <button
                        type="button"
                        className="nb-mini-ghost-btn"
                        onClick={() => onOpenWorkbench("verify", activeBento.scenarioId)}
                      >
                        VERIFY RECEIPT
                      </button>
                    </div>
                  </div>
                </div>
              </article>

              {/* Top-Right 1x1 Radial-Dot Hard-Shadow Card */}
              <article
                className="nb-bento-small nb-bento-acid nb-scroll-card"
                onClick={() => onOpenWorkbench("firewall", "unindexed")}
              >
                <span className="nb-bento-index">RULE ENGINE // 14 CHECKS</span>
                <strong className="nb-bento-stat fw-tabular">14</strong>
                <h3 className="nb-bento-subhead">UNKNOWN IS NEVER SAFE</h3>
                <p>
                  Missing reserves, stale prices, or unindexed pools escalate for human review
                  instead of passing silently.
                </p>
                <span className="nb-bento-link">
                  TEST UNINDEXED POOL <PixelIcon name="arrow" size={14} />
                </span>
              </article>

              {/* Bottom-Right 1x1 Radial-Dot Hard-Shadow Card */}
              <article
                className="nb-bento-small nb-bento-paper nb-scroll-card"
                onClick={() => onOpenWorkbench("verify")}
              >
                <span className="nb-bento-index">CRYPTOGRAPHIC AUDIT</span>
                <strong className="nb-bento-stat">ED25519</strong>
                <h3 className="nb-bento-subhead">ATTESTED, NON-CUSTODIAL</h3>
                <p>
                  Every verdict carries a canonical SHA-256 hash and Ed25519 signature proving
                  payload integrity — zero wallet custody.
                </p>
                <span className="nb-bento-link">
                  OPEN RECEIPT VERIFIER <PixelIcon name="arrow" size={14} />
                </span>
              </article>
            </div>

            {/* 4-Column Brutalist Metrics Strip */}
            <dl className="nb-metrics-strip" aria-label="Mako key numbers">
              <div>
                <dd className="fw-tabular">{playbooks.length}</dd>
                <dt>NATIVE PLAYBOOKS · MCP + REST</dt>
              </div>
              <div>
                <dd className="fw-tabular">4</dd>
                <dt>SOURCES · COINGECKO · JUPITER · SOLANA · SQUADS</dt>
              </div>
              <div>
                <dd className="fw-tabular">14</dd>
                <dt>DETERMINISTIC POLICY RULES</dt>
              </div>
              <div className="nb-metric-acid">
                <dd>FREE</dd>
                <dt>ZERO-KEY RECORDED REPLAY</dt>
              </div>
            </dl>
          </div>
        </section>

        {/* ===============================================================
            SECTION 02 — HORIZONTAL SCROLLING PLAYBOOKS RAIL ("PLAYBOOK DROPS")
           =============================================================== */}
        <section className="nb-section nb-section-dots" id="playbooks-inline">
          <div className="nb-container">
            <div className="nb-drops-head">
              <div>
                <p className="nb-kicker">02 // PLAYBOOK ARSENAL</p>
                <h2 className="nb-h2 nb-glitch">PLAYBOOK DROPS</h2>
              </div>

              <div className="nb-drops-arrows">
                <a className="nb-nav-btn nb-nav-btn-ghost" href="#playbooks">
                  REPLAY LAB <PixelIcon name="play" size={14} />
                </a>
                <button
                  type="button"
                  className="nb-arrow-btn"
                  aria-label="Scroll playbooks left"
                  onClick={() => scrollRail(-1)}
                >
                  ←
                </button>
                <button
                  type="button"
                  className="nb-arrow-btn"
                  aria-label="Scroll playbooks right"
                  onClick={() => scrollRail(1)}
                >
                  →
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="nb-drops-controls">
              <div className="nb-cat-pills" role="group" aria-label="Filter playbooks by category">
                {categoryList.map((cat) => {
                  const count =
                    cat === "All"
                      ? playbooks.length
                      : playbooks.filter((p) => p.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      className="nb-cat-pill"
                      aria-pressed={selectedCategory === cat}
                      onClick={() => setSelectedCategory(cat)}
                    >
                      <span>{cat.toUpperCase()}</span>
                      <span className="fw-tabular">{count}</span>
                    </button>
                  );
                })}
              </div>

              <label className="nb-search-box">
                <PixelIcon name="search" size={15} />
                <input
                  type="search"
                  value={playbookQuery}
                  onChange={(e) => setPlaybookQuery(e.target.value)}
                  placeholder="Filter tools, sources, mints..."
                  aria-label="Search agent playbooks"
                />
              </label>
            </div>

            {/* Horizontal 320px Card Rail */}
            {filteredPlaybooks.length === 0 ? (
              <div className="nb-empty-rail" role="status">
                <p>No playbooks match &ldquo;{playbookQuery}&rdquo;.</p>
                <button
                  type="button"
                  className="nb-nav-btn nb-nav-btn-acid"
                  onClick={() => {
                    setPlaybookQuery("");
                    setSelectedCategory("All");
                  }}
                >
                  RESET FILTERS
                </button>
              </div>
            ) : (
              <div ref={railRef} className="nb-drops-rail" aria-label="Horizontal playbooks list">
                {filteredPlaybooks.map((item, idx) => {
                  const isDarkVisual = idx % 2 === 0;
                  return (
                    <article key={item.id} className="nb-drop-card">
                      <div
                        className={`nb-drop-square${isDarkVisual ? " nb-drop-dark" : " nb-drop-acid"}`}
                      >
                        <div className="nb-drop-sq-top">
                          <span className="nb-drop-num fw-tabular">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <span className="nb-drop-free">{item.cost.toUpperCase()}</span>
                        </div>
                        <div className="nb-drop-icon-stage" aria-hidden="true">
                          <PixelIcon name={iconForPlaybook(item)} size={48} />
                        </div>
                        <code className="nb-drop-tool">{item.toolName}</code>
                      </div>

                      <div className="nb-drop-body">
                        <span className="nb-drop-cat">{item.category.toUpperCase()}</span>
                        <h3 className="nb-drop-title">{item.name}</h3>
                        <p className="nb-drop-q">{item.question}</p>

                        <div className="nb-drop-sources">
                          {item.sources.map((src) => (
                            <span key={src}>{src}</span>
                          ))}
                        </div>

                        <div className="nb-drop-actions">
                          <button
                            type="button"
                            className="nb-drop-open"
                            onClick={() => onOpenWorkbench(item.workbenchTab)}
                          >
                            WORKBENCH <PixelIcon name="upRight" size={13} />
                          </button>
                          <CopyButton
                            text={item.samplePrompt}
                            label="Prompt"
                            size="sm"
                            className="nb-drop-copy"
                          />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* ===============================================================
            SECTION 03 — RECORDED EVIDENCE & EPISTEMIC BOUNDARIES
           =============================================================== */}
        <section className="nb-section" id="agent-firewall">
          <div className="nb-container">
            <div className="nb-sec-head">
              <div>
                <p className="nb-kicker">03 // RECORDED EVIDENCE</p>
                <h2 className="nb-h2 nb-glitch">PROOF OVER PROMISES.</h2>
              </div>
              <p className="nb-sec-copy">
                Click any recorded CoinGecko Pro + Jupiter scenario to inspect exact observations,
                rule traces, and cryptographic receipts inside the Workbench.
              </p>
            </div>

            <div className="nb-ev-grid">
              {EVIDENCE_ROWS.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  className="nb-ev-card nb-scroll-card"
                  onClick={() => onOpenWorkbench("firewall", row.id)}
                >
                  <div className="nb-ev-top">
                    <span className="nb-ev-prov">{row.provenance}</span>
                    <span className="nb-ev-badge" data-verdict={row.verdict}>
                      <PixelIcon name={row.icon} size={12} />
                      {row.verdict}
                    </span>
                  </div>
                  <h3 className="nb-ev-title">{row.title}</h3>
                  <p className="nb-ev-detail">{row.detail}</p>
                  <span className="nb-ev-cta">
                    INSPECT IN WORKBENCH <PixelIcon name="upRight" size={14} />
                  </span>
                </button>
              ))}
            </div>

            <div className="nb-honesty-grid" role="note" aria-label="Verification boundaries">
              <div>
                <span className="nb-honesty-k">RECORDED VS LIVE</span>
                <p>
                  Scenarios replay real committed CoinGecko Pro captures with zero keys; live mode
                  queries current markets inside the Workbench.
                </p>
              </div>
              <div>
                <span className="nb-honesty-k">POLICY PASS ≠ GUARANTEE</span>
                <p>
                  An <strong>ALLOW</strong> verdict confirms approved risk thresholds were met at
                  evaluation time — not financial advice or price protection.
                </p>
              </div>
              <div>
                <span className="nb-honesty-k">RECEIPT ≠ TX SIGNING</span>
                <p>
                  Ed25519 receipts prove Mako&apos;s decision payload was not altered. Mako never
                  holds wallet keys or broadcasts swaps.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ===============================================================
            SECTION 04 — AGENT INTEGRATION ACID BAND
           =============================================================== */}
        <section className="nb-acid-band" id="agent-guide">
          <div className="nb-container nb-acid-grid">
            <div>
              <p className="nb-kicker">04 // AGENT INTEGRATION</p>
              <h2 className="nb-h2 nb-glitch">WIRE YOUR AGENT IN ONE LINE.</h2>
              <p className="nb-sec-copy">
                Connect Claude Code, Codex CLI, or Antigravity to {playbooks.length} read-only
                Solana Playbooks over Streamable HTTP MCP. Zero private keys required.
              </p>
              <div className="nb-acid-actions">
                <button
                  type="button"
                  className="nb-btn-hard"
                  onClick={() => onOpenWorkbench("connect")}
                >
                  CONNECT IN WORKBENCH <PixelIcon name="arrow" size={16} />
                </button>
                <a className="nb-btn-secondary-lg" href="/SKILL.md">
                  READ SKILL.MD <PixelIcon name="upRight" size={15} />
                </a>
              </div>
            </div>

            <div className="nb-cli-card">
              <div className="nb-cli-tabs" role="tablist" aria-label="Supported AI assistants">
                {(Object.keys(cliCommands) as CliTabId[]).map((tabId) => (
                  <button
                    key={tabId}
                    type="button"
                    role="tab"
                    className="nb-cli-tab"
                    aria-selected={cliTab === tabId}
                    onClick={() => setCliTab(tabId)}
                  >
                    {cliCommands[tabId].label}
                  </button>
                ))}
              </div>

              <div className="nb-cli-cmd">
                <PixelIcon name="terminal" size={18} />
                <code>{cliCommands[cliTab].displayCommand}</code>
                <CopyButton
                  text={cliCommands[cliTab].copyCommand}
                  ariaLabel={`Copy ${cliCommands[cliTab].label} setup command`}
                  size="md"
                  className="nb-cli-copy"
                />
              </div>

              <p className="nb-cli-disclaimer">
                <PixelIcon name="lock" size={14} /> Read-only MCP intelligence. Mako signs Ed25519
                decision receipts, never Solana swap transactions.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* =================================================================
          FULL-WIDTH INVERTED #09090B BRUTALIST FOOTER (3 COLUMNS + ACTION)
         ================================================================= */}
      <footer className="nb-footer">
        <div className="nb-container">
          <div className="nb-footer-top">
            <div className="nb-footer-brand">
              <MakoLogo inverted />
              <p>
                Deterministic Solana intelligence &amp; pre-trade risk playbooks for autonomous AI
                agents. Data provided by CoinGecko.
              </p>
              <form
                className="nb-footer-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  onOpenWorkbench(footerQuery.trim() ? "firewall" : "connect");
                }}
              >
                <label htmlFor="nb-footer-mint" className="nb-sr-only">
                  Jump to Workbench with a Solana mint or check
                </label>
                <input
                  id="nb-footer-mint"
                  type="text"
                  value={footerQuery}
                  onChange={(e) => setFooterQuery(e.target.value)}
                  placeholder="Paste Solana mint or open Workbench..."
                />
                <button type="submit">RUN CHECK</button>
              </form>
            </div>

            <div className="nb-footer-cols">
              <div>
                <span className="nb-footer-label">PLAYBOOKS</span>
                <ul>
                  <li>
                    <a href="#playbooks-inline">PRE-TRADE GATE</a>
                  </li>
                  <li>
                    <a href="#playbooks-inline">TOKEN SAFETY CHECK</a>
                  </li>
                  <li>
                    <a href="#playbooks-inline">PRICE &amp; EXIT CHECK</a>
                  </li>
                  <li>
                    <a href="#playbooks-inline">LAUNCH TRIAGE</a>
                  </li>
                </ul>
              </div>

              <div>
                <span className="nb-footer-label">INFO</span>
                <ul>
                  <li>
                    <a href="/SKILL.md">AGENT SKILL.MD</a>
                  </li>
                  <li>
                    <a href="/llms.txt">LLMS.TXT</a>
                  </li>
                  <li>
                    <a href="#agent-firewall">RECORDED EVIDENCE</a>
                  </li>
                  <li>
                    <a href="#playbooks">REPLAY LAB</a>
                  </li>
                </ul>
              </div>

              <div>
                <span className="nb-footer-label">SOURCES</span>
                <ul>
                  <li>
                    <a
                      href="https://www.coingecko.com/en/api/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      COINGECKO PRO API
                    </a>
                  </li>
                  <li>
                    <a href="#how-it-works">JUPITER SWAP V2</a>
                  </li>
                  <li>
                    <a href="#agent-guide">STREAMABLE MCP</a>
                  </li>
                  <li>
                    <a href="#top">BACK TO TOP ↑</a>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="nb-footer-bottom">
            <span>© 2026 MAKO // SOLANA AGENT INTELLIGENCE</span>
            <span>DATA PROVIDED BY COINGECKO · ZERO CUSTODY</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
