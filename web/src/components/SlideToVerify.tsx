import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { evaluateRecordedScenario, verifyReceiptOnServer } from "../lib/api";
import type { ScenarioId } from "../types";
import { IsometricPlanesIllustration } from "./MakoIcons";

export type EditorialScenarioKey = "lookalike" | "healthy" | "unindexed";

type ScenarioBrief = {
  key: EditorialScenarioKey;
  index: string;
  label: string;
  amount: string;
  asset: string;
  sticker: string;
  stickerAlt: string;
  stickerVariant: "wide" | "seal";
};

export const HERO_SCENARIO_LIST: ReadonlyArray<ScenarioBrief> = [
  {
    key: "lookalike",
    index: "01/03",
    label: "Counterfeit BONK",
    amount: "0.001 SOL →",
    asset: "BONK",
    sticker: "/mako/stickers/counterfeit-bonk.webp",
    stickerAlt: "Counterfeit BONK #5276 blocked inspection sticker",
    stickerVariant: "wide",
  },
  {
    key: "healthy",
    index: "02/03",
    label: "Canonical BONK",
    amount: "0.001 SOL →",
    asset: "BONK",
    sticker: "/mako/stickers/verdict-allow.webp",
    stickerAlt: "Allow #2524 certified verified seal",
    stickerVariant: "seal",
  },
  {
    key: "unindexed",
    index: "03/03",
    label: "Unindexed pool",
    amount: "0.001 SOL →",
    asset: "BONK",
    sticker: "/mako/stickers/verdict-escalate.webp",
    stickerAlt: "Escalate #1221 policy review sticker",
    stickerVariant: "wide",
  },
];

type VerifiedOutcome = {
  scenarioKey: EditorialScenarioKey;
  verdict: "allow" | "block" | "escalate";
  verdictHeadline: string;
  reasonLine: string;
  failedCount: number;
  unknownCount: number;
  passedCount: number;
  decisionRefShort: string;
};

type SlideToVerifyProps = {
  activeKey: EditorialScenarioKey;
  onSelectScenario: (key: EditorialScenarioKey) => void;
  onInspectEvidence: (key: EditorialScenarioKey, scenarioId: ScenarioId) => void;
};

const EASE = [0.22, 1, 0.36, 1] as const;

function headlineForVerdict(verdict: "allow" | "block" | "escalate"): string {
  if (verdict === "allow") return "Execution allowed.";
  if (verdict === "escalate") return "Human review required.";
  return "Execution blocked.";
}

function summarizeReason(
  key: EditorialScenarioKey,
  verdict: "allow" | "block" | "escalate",
  firstFailure?: string,
): string {
  if (key === "lookalike") return "Token identity does not match BONK.";
  if (key === "healthy") return "Recorded trade cleared all 11 active checks.";
  if (key === "unindexed") return "Routed pool lacks indexed reserve and age data.";
  if (firstFailure) return firstFailure;
  return verdict === "allow"
    ? "Recorded trade satisfies active policy rules."
    : "Policy rules prevented automatic approval.";
}

export function SlideToVerify({
  activeKey,
  onSelectScenario,
  onInspectEvidence,
}: SlideToVerifyProps) {
  const reduced = useReducedMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const maxTravelRef = useRef(260);
  const currentProgressRef = useRef(0);

  const [dragProgress, setDragProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [phase, setPhase] = useState<"idle" | "verifying" | "verified" | "error">("idle");
  const [outcome, setOutcome] = useState<VerifiedOutcome | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const active =
    HERO_SCENARIO_LIST.find((item) => item.key === activeKey) ?? HERO_SCENARIO_LIST[0];

  useEffect(() => {
    setPhase("idle");
    setOutcome(null);
    setErrorMessage(null);
    setDragProgress(0);
    currentProgressRef.current = 0;
  }, [activeKey]);

  function cycleScenario() {
    const idx = HERO_SCENARIO_LIST.findIndex((s) => s.key === activeKey);
    const next = HERO_SCENARIO_LIST[(idx + 1) % HERO_SCENARIO_LIST.length];
    onSelectScenario(next.key);
  }

  async function runRealVerification(key: EditorialScenarioKey) {
    setPhase("verifying");
    setErrorMessage(null);
    setDragProgress(1);
    currentProgressRef.current = 1;

    try {
      const evalRes = await evaluateRecordedScenario(key);
      const verifyRes = await verifyReceiptOnServer(evalRes.receipt);

      if (!verifyRes.valid) {
        setPhase("error");
        setErrorMessage(verifyRes.reason || "Cryptographic receipt signature did not validate.");
        setDragProgress(0);
        currentProgressRef.current = 0;
        return;
      }

      const rules = evalRes.decision.ruleResults;
      const failedCount = rules.filter((r) => r.status === "fail").length;
      const passedCount = rules.filter((r) => r.status === "pass").length;
      const unknownCount = rules.filter((r) => r.status === "unknown").length;

      const ref = evalRes.decision.decisionRef;
      const shortRef = ref.length > 16 ? `${ref.slice(0, 8)}…${ref.slice(-6)}` : ref;
      const firstFail = rules.find((r) => r.status === "fail")?.explanation;

      setOutcome({
        scenarioKey: key,
        verdict: evalRes.decision.verdict,
        verdictHeadline: headlineForVerdict(evalRes.decision.verdict),
        reasonLine: summarizeReason(key, evalRes.decision.verdict, firstFail),
        failedCount,
        unknownCount,
        passedCount,
        decisionRefShort: shortRef,
      });
      setPhase("verified");
    } catch (err) {
      setPhase("error");
      setErrorMessage(
        err instanceof Error ? err.message : "Could not reach verification endpoint.",
      );
      setDragProgress(0);
      currentProgressRef.current = 0;
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (phase === "verifying") return;
    const track = trackRef.current;
    if (!track) return;

    const thumbSize = 48;
    const pad = 6;
    maxTravelRef.current = Math.max(80, track.clientWidth - thumbSize - pad * 2);
    startXRef.current = e.clientX - currentProgressRef.current * maxTravelRef.current;
    draggingRef.current = true;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    const dx = e.clientX - startXRef.current;
    const next = Math.max(0, Math.min(1, dx / maxTravelRef.current));
    currentProgressRef.current = next;
    setDragProgress(next);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }

    if (currentProgressRef.current >= 0.82 || currentProgressRef.current < 0.04) {
      void runRealVerification(activeKey);
    } else {
      currentProgressRef.current = 0;
      setDragProgress(0);
    }
  }

  function handleReplay() {
    setPhase("idle");
    setOutcome(null);
    setErrorMessage(null);
    setDragProgress(0);
    currentProgressRef.current = 0;
  }

  const thumbTranslatePx = Math.round(dragProgress * maxTravelRef.current);

  return (
    <div
      className="ed-instrument"
      data-verdict={phase === "verified" ? outcome?.verdict : undefined}
      aria-label="Interactive recorded verification instrument"
    >
      <AnimatePresence mode="wait" initial={false}>
        {phase !== "verified" ? (
          <motion.div
            key="input-state"
            className="ed-inst-body"
            initial={reduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.16, ease: EASE }}
          >
            <div className="ed-inst-top">
              <span className="ed-mono-meta">Recorded verification</span>
              <div className="ed-inst-index-select-wrap">
                <label htmlFor="ed-hero-scenario" className="ed-sr-only">
                  Select recorded trade scenario
                </label>
                <select
                  id="ed-hero-scenario"
                  className="ed-inst-index-select ed-tabular"
                  value={activeKey}
                  onChange={(e) => onSelectScenario(e.target.value as EditorialScenarioKey)}
                  aria-label="Switch recorded trade scenario"
                >
                  {HERO_SCENARIO_LIST.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.index}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="ed-inst-mid">
              <div className="ed-inst-trade">
                <p className="ed-inst-pair ed-tabular">
                  <span>{active.amount}</span>
                  <span>{active.asset}</span>
                </p>
              </div>

              <button
                type="button"
                className="ed-inst-sticker-btn"
                data-variant={active.stickerVariant}
                onClick={cycleScenario}
                title={`Active scenario: ${active.label} (click to cycle)`}
                aria-label={`Active scenario: ${active.label}. Click to cycle recorded scenario.`}
              >
                <img
                  src={active.sticker}
                  alt={active.stickerAlt}
                  className="ed-inst-sticker-img"
                  loading="eager"
                  decoding="sync"
                />
              </button>

              <div className="ed-inst-planes" aria-hidden="true">
                <IsometricPlanesIllustration progress={dragProgress} size={68} />
              </div>
            </div>

            {/* Tactile Slide-to-Verify Control (drag, tap, or Enter/Space) */}
            <div
              ref={trackRef}
              className="ed-slider-track"
              data-dragging={isDragging}
              data-verifying={phase === "verifying"}
              role="button"
              tabIndex={0}
              aria-label={`Verify recorded ${active.label} decision and Ed25519 receipt`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  void runRealVerification(activeKey);
                }
              }}
            >
              <span
                className="ed-slider-label"
                style={{
                  opacity: phase === "verifying" ? 0.65 : Math.max(0, 1 - dragProgress * 1.65),
                }}
              >
                {phase === "verifying" ? "Verifying receipt…" : "Slide to verify"}
              </span>

              <span
                className="ed-slider-thumb"
                style={{
                  transform: `translate3d(${thumbTranslatePx}px, 0, 0) scale(${isDragging ? 0.95 : 1})`,
                  transition:
                    isDragging || reduced
                      ? "none"
                      : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
                aria-hidden="true"
              >
                <svg width="17" height="17" viewBox="0 0 18 18" fill="none">
                  <path
                    d="M7 4.5L11.5 9L7 13.5"
                    stroke="#FAF8F2"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </div>

            {phase === "error" && errorMessage ? (
              <div className="ed-inst-error" role="alert">
                <span>Receipt verification failed: {errorMessage}</span>
                <button
                  type="button"
                  className="ed-text-action"
                  onClick={() => void runRealVerification(activeKey)}
                >
                  Retry
                </button>
              </div>
            ) : (
              <p className="ed-inst-foot-note">No wallet or API key required.</p>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="verified-state"
            className="ed-inst-body ed-inst-result"
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.2, ease: EASE }}
            aria-live="polite"
          >
            <div className="ed-inst-top">
              <span className="ed-mono-meta">Recorded policy verdict</span>
              <span className="ed-mono-meta ed-tabular">{active.index}</span>
            </div>

            {/* Dominant Policy Verdict Climax */}
            <div className="ed-verdict-climax">
              <h2 className="ed-verdict-headline" data-verdict={outcome?.verdict}>
                {outcome?.verdictHeadline}
              </h2>
              <p className="ed-result-reason">{outcome?.reasonLine}</p>
            </div>

            {/* Semantic Rule Counts + Distinct Cryptographic Verification Proof */}
            <div className="ed-verdict-telemetry">
              <div className="ed-rule-counts ed-tabular">
                {outcome && outcome.failedCount > 0 && (
                  <span className="ed-count-fail">{outcome.failedCount} failed</span>
                )}
                {outcome &&
                  outcome.failedCount > 0 &&
                  (outcome.unknownCount > 0 || outcome.passedCount >= 0) && (
                    <span className="ed-count-sep" aria-hidden="true">
                      ·
                    </span>
                  )}
                {outcome && outcome.unknownCount > 0 && (
                  <>
                    <span className="ed-count-unknown">{outcome.unknownCount} unknown</span>
                    <span className="ed-count-sep" aria-hidden="true">
                      ·
                    </span>
                  </>
                )}
                {outcome && (
                  <span className="ed-count-pass">{outcome.passedCount} passed</span>
                )}
              </div>

              <div className="ed-attest-block">
                <span className="ed-attest-primary">
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M3.2 8.4L6.4 11.6L12.8 4.4"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Ed25519 receipt verified
                </span>
                <code className="ed-attest-hash ed-tabular">{outcome?.decisionRefShort}</code>
              </div>
            </div>

            <div className="ed-result-actions">
              <button
                type="button"
                className="ed-inspect-link"
                onClick={() => onInspectEvidence(activeKey, activeKey)}
              >
                Inspect evidence
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M3.5 8H12.5M9 4.5L12.5 8L9 11.5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              <button type="button" className="ed-replay-link" onClick={handleReplay}>
                Replay
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
