import { motion, useReducedMotion } from "motion/react";

const INK_EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Custom architectural MAKO brand mark:
 * Two offset cantilevered planes forming an abstract threshold 'M'.
 */
export function MakoArchMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        d="M3.5 19.5V5.5L10.5 12.5V19.5"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 12.5L13.5 9.5L20.5 5.5V19.5"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 9.5V19.5"
        stroke="var(--mako-cobalt, #183FE8)"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Animated isometric stacked verification planes (inspired by FJ4sBUfv0WuPPTmW.mp4).
 * Can be driven continuously by `progress` (0..1) during drag or animate on mount.
 */
export function IsometricPlanesIllustration({
  progress,
  size = 88,
}: {
  progress?: number;
  size?: number;
}) {
  const reduced = useReducedMotion();
  const isControlled = typeof progress === "number";
  const t = isControlled ? Math.max(0, Math.min(1, progress)) : 1;

  // When controlled by drag, layers tighten smoothly from exploded to aligned
  const topY = isControlled ? -10 * (1 - t) : 0;
  const botY = isControlled ? 10 * (1 - t) : 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      aria-hidden="true"
      className="mako-ink-svg"
    >
      {/* Subtle floating sparkle marks (reference video 1) */}
      <motion.g
        initial={reduced || isControlled ? { opacity: isControlled ? t : 1 } : { opacity: 0, scale: 0.7 }}
        animate={{ opacity: isControlled ? 0.25 + t * 0.75 : 1, scale: 1 }}
        transition={{ duration: reduced ? 0 : 0.4, delay: isControlled ? 0 : 0.32, ease: INK_EASE }}
      >
        <path
          d="M20 26H26M23 23V29"
          stroke="var(--mako-cobalt, #183FE8)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M74 22H78M76 20V24"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="78" cy="64" r="1.5" fill="var(--mako-cobalt, #183FE8)" />
      </motion.g>

      {/* Bottom plane */}
      <motion.g
        initial={reduced || isControlled ? { y: botY } : { y: 10, opacity: 0 }}
        animate={{ y: botY, opacity: 1 }}
        transition={{ duration: isControlled || reduced ? 0 : 0.45, ease: INK_EASE }}
      >
        <path
          d="M48 76L20 61L48 46L76 61L48 76Z"
          fill="var(--mako-surface, #FFFEFA)"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M20 61V65.5L48 80.5L76 65.5V61"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </motion.g>

      {/* Middle cobalt-accented plane */}
      <motion.g
        initial={reduced || isControlled ? { opacity: 1 } : { y: 4, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: isControlled || reduced ? 0 : 0.45, delay: 0.08, ease: INK_EASE }}
      >
        <path
          d="M48 63L20 48L48 33L76 48L48 63Z"
          fill="var(--mako-surface, #FFFEFA)"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M48 53L36 46.8L48 40.5L60 46.8L48 53Z"
          stroke="var(--mako-cobalt, #183FE8)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </motion.g>

      {/* Top plane */}
      <motion.g
        initial={reduced || isControlled ? { y: topY } : { y: -10, opacity: 0 }}
        animate={{ y: topY, opacity: 1 }}
        transition={{ duration: isControlled || reduced ? 0 : 0.45, delay: 0.16, ease: INK_EASE }}
      >
        <path
          d="M48 50L20 35L48 20L76 35L48 50Z"
          fill="var(--mako-surface, #FFFEFA)"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M38 35L48 29.8L58 35L48 40.2L38 35Z"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeDasharray="2.5 2.5"
        />
      </motion.g>
    </svg>
  );
}

/**
 * Animated minimalist desk bell + drawn checkmark confirmation
 * (inspired by GDB2HcTs4g_1z3Nc.mp4). Used ONLY when receipt verification or
 * clipboard copy succeeds — never to imply trade approval.
 */
export function DeskBellVerifiedIcon({
  active = true,
  size = 44,
}: {
  active?: boolean;
  size?: number;
}) {
  const reduced = useReducedMotion();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="mako-ink-svg"
    >
      {/* Checkmark badge popping above the bell */}
      <motion.g
        initial={reduced ? { opacity: active ? 1 : 0 } : { opacity: 0, y: 4, scale: 0.8 }}
        animate={active ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 4, scale: 0.8 }}
        transition={{ duration: reduced ? 0 : 0.32, delay: reduced ? 0 : 0.08, ease: INK_EASE }}
      >
        <circle
          cx="32"
          cy="14"
          r="7.5"
          fill="var(--mako-cobalt-wash, #E8EDFF)"
          stroke="var(--mako-cobalt, #183FE8)"
          strokeWidth="1.5"
        />
        <motion.path
          d="M28.8 14.2L31.1 16.4L35.4 11.8"
          stroke="var(--mako-cobalt, #183FE8)"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
          animate={{ pathLength: active ? 1 : 0 }}
          transition={{ duration: reduced ? 0 : 0.28, delay: reduced ? 0 : 0.14, ease: INK_EASE }}
        />
      </motion.g>

      {/* Subtle acoustic burst ticks */}
      <motion.g
        initial={reduced ? { opacity: active ? 0.7 : 0 } : { opacity: 0, scale: 0.9 }}
        animate={active ? { opacity: [0, 0.85, 0.5], scale: 1 } : { opacity: 0 }}
        transition={{ duration: reduced ? 0 : 0.45, ease: INK_EASE }}
      >
        <path d="M14 27L10 24" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M50 27L54 24" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </motion.g>

      {/* Bell plunger + dome */}
      <motion.g
        animate={active && !reduced ? { y: [0, 1.5, 0] } : { y: 0 }}
        transition={{ duration: 0.28, ease: INK_EASE }}
      >
        <path d="M29 25.5H35" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M32 25.5V28.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path
          d="M16 44C16 35.16 23.16 28.5 32 28.5C40.84 28.5 48 35.16 48 44"
          fill="var(--mako-surface, #FFFEFA)"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M22.5 38.5C24.2 35.4 27.2 33.4 30.8 32.8"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
          opacity="0.55"
        />
      </motion.g>

      {/* Bell base plate */}
      <ellipse
        cx="32"
        cy="45.5"
        rx="20"
        ry="5.5"
        fill="var(--mako-surface, #FFFEFA)"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M14.5 47.2C18.5 50.8 25 52.8 32 52.8C39 52.8 45.5 50.8 49.5 47.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Five custom animated ink stage illustrations for Section 01 Investigation:
 * 0: Folded trade instruction | 1: Isometric planes | 2: Optical inspection lens
 * 3: Architectural threshold gate | 4: Mechanical embossing press
 */
export function StageInkIllustration({
  stage,
  verdict,
}: {
  stage: 0 | 1 | 2 | 3 | 4;
  verdict: "block" | "allow" | "escalate";
}) {
  const reduced = useReducedMotion();

  if (stage === 1) {
    return <IsometricPlanesIllustration size={84} />;
  }

  if (stage === 0) {
    return (
      <svg width={84} height={84} viewBox="0 0 96 96" fill="none" aria-hidden="true">
        <motion.path
          d="M24 22H60L72 34V74H24V22Z"
          fill="var(--mako-surface, #FFFEFA)"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
          initial={reduced ? { pathLength: 1 } : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: reduced ? 0 : 0.5, ease: INK_EASE }}
        />
        <path d="M60 22V34H72" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <motion.path
          d="M34 44H62M34 54H56M34 64H48"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          initial={reduced ? { opacity: 1 } : { opacity: 0, x: -4 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: reduced ? 0 : 0.35, delay: 0.16, ease: INK_EASE }}
        />
        <circle cx="34" cy="34" r="3" fill="var(--mako-cobalt, #183FE8)" />
      </svg>
    );
  }

  if (stage === 2) {
    return (
      <svg width={84} height={84} viewBox="0 0 96 96" fill="none" aria-hidden="true">
        {/* Two overlapping specimen contours */}
        <circle cx="39" cy="50" r="19" stroke="currentColor" strokeWidth="1.4" opacity="0.45" />
        <circle cx="39" cy="50" r="11" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 3" opacity="0.5" />
        <circle cx="55" cy="50" r="19" stroke="currentColor" strokeWidth="1.4" opacity="0.45" />
        {/* Optical inspection lens sweeping cleanly into focus */}
        <motion.g
          initial={reduced ? { x: 0 } : { x: -8, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ duration: reduced ? 0 : 0.48, ease: INK_EASE }}
        >
          <circle
            cx="47"
            cy="46"
            r="16"
            fill="var(--mako-cobalt-wash, #E8EDFF)"
            fillOpacity="0.65"
            stroke="var(--mako-cobalt, #183FE8)"
            strokeWidth="1.7"
          />
          <path
            d="M41 46H53M47 40V52"
            stroke="var(--mako-cobalt, #183FE8)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M59 58L72 71"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </motion.g>
      </svg>
    );
  }

  if (stage === 3) {
    const gateColor =
      verdict === "allow"
        ? "var(--mako-allow-fg, #176445)"
        : verdict === "escalate"
          ? "var(--mako-escalate-fg, #85500B)"
          : "var(--mako-block-fg, #A33327)";
    return (
      <svg width={84} height={84} viewBox="0 0 96 96" fill="none" aria-hidden="true">
        {/* Twin architectural threshold columns */}
        <rect x="20" y="22" width="12" height="52" stroke="currentColor" strokeWidth="1.5" />
        <rect x="64" y="22" width="12" height="52" stroke="currentColor" strokeWidth="1.5" />
        <path d="M16 74H80" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        {/* Gate bar responds semantically to Block / Escalate / Allow */}
        {verdict === "block" && (
          <motion.path
            d="M32 48H64"
            stroke={gateColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            initial={reduced ? { scaleX: 1 } : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: reduced ? 0 : 0.36, ease: INK_EASE }}
          />
        )}
        {verdict === "escalate" && (
          <motion.path
            d="M32 54L64 38"
            stroke={gateColor}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeDasharray="4 4"
            initial={reduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduced ? 0 : 0.36, ease: INK_EASE }}
          />
        )}
        {verdict === "allow" && (
          <motion.path
            d="M48 70V28M42 34L48 28L54 34"
            stroke={gateColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduced ? { y: 0, opacity: 1 } : { y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: reduced ? 0 : 0.4, ease: INK_EASE }}
          />
        )}
      </svg>
    );
  }

  // Stage 4: Mechanical embossing press + cobalt guilloche impression
  return (
    <svg width={84} height={84} viewBox="0 0 96 96" fill="none" aria-hidden="true">
      {/* Plunger descending */}
      <motion.g
        initial={reduced ? { y: 0 } : { y: -7 }}
        animate={{ y: 0 }}
        transition={{ duration: reduced ? 0 : 0.42, ease: INK_EASE }}
      >
        <path d="M48 16V36" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <rect
          x="34"
          y="36"
          width="28"
          height="10"
          rx="2"
          fill="var(--mako-surface, #FFFEFA)"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </motion.g>
      {/* Angled archival sheet + cobalt impression */}
      <path
        d="M18 68L30 52H78L66 68H18Z"
        fill="var(--mako-surface, #FFFEFA)"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <motion.ellipse
        cx="48"
        cy="60"
        rx="11"
        ry="4.5"
        stroke="var(--mako-cobalt, #183FE8)"
        strokeWidth="1.6"
        initial={reduced ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: reduced ? 0 : 0.35, delay: 0.16, ease: INK_EASE }}
      />
      <ellipse
        cx="48"
        cy="60"
        rx="5.5"
        ry="2.2"
        stroke="var(--mako-cobalt, #183FE8)"
        strokeWidth="1.2"
      />
    </svg>
  );
}
