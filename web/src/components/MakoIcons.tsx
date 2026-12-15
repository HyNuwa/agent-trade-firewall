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
      <svg width={136} height={116} viewBox="0 0 136 116" fill="none" aria-hidden="true">
        {/* Faint blueprint coordinate grid behind specimen */}
        <g stroke="#B8B6AC" strokeWidth="0.65" opacity="0.55">
          <path d="M16 20H120M16 38H120M16 56H120M16 74H120M16 92H120" />
          <path d="M26 12V104M46 12V104M66 12V104M86 12V104M106 12V104" />
        </g>
        {/* Left concentric engraved specimen disc */}
        <g stroke="#2943A8" strokeWidth="1.05" opacity="0.72">
          <circle cx="48" cy="58" r="27" fill="#F4F6FD" fillOpacity="0.85" />
          <circle cx="48" cy="58" r="22" strokeDasharray="3 2" />
          <circle cx="48" cy="58" r="17" />
          <circle cx="48" cy="58" r="12" strokeDasharray="2 2" />
          <circle cx="48" cy="58" r="7" />
        </g>
        {/* Magnifying optical lens in crisp cobalt */}
        <motion.g
          initial={reduced ? { x: 0, opacity: 1 } : { x: -6, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ duration: reduced ? 0 : 0.44, ease: INK_EASE }}
        >
          <circle
            cx="76"
            cy="52"
            r="30"
            fill="#E7EEFF"
            fillOpacity="0.82"
            stroke="#153BF2"
            strokeWidth="2.4"
          />
          <circle cx="76" cy="52" r="25" stroke="#153BF2" strokeWidth="1.15" />
          <circle cx="76" cy="52" r="19" stroke="#153BF2" strokeWidth="1.05" strokeDasharray="4 2" />
          <circle cx="76" cy="52" r="13" stroke="#153BF2" strokeWidth="1" />
          <path
            d="M68 52H84M76 44V60"
            stroke="#153BF2"
            strokeWidth="1.8"
            strokeLinecap="square"
          />
          {/* Engraved metal handle */}
          <path
            d="M97.5 73.5L120 96"
            stroke="#153BF2"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path
            d="M97.5 73.5L120 96"
            stroke="#DCE4FF"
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

/**
 * Stair-stepped pixel chevron motif (>>>) matching the Control Layer reference mockups.
 */
export function PixelChevrons({
  count = 3,
  pixel = 4,
  color = "currentColor",
  className,
}: {
  count?: number;
  pixel?: number;
  color?: string;
  className?: string;
}) {
  // Single chevron is 4 columns wide x 7 rows tall in pixel units
  const stepX = 5 * pixel;
  const totalWidth = count * stepX;
  const totalHeight = 7 * pixel;
  const coords: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 3],
    [2, 4],
    [1, 5],
    [0, 6],
  ];

  return (
    <svg
      width={totalWidth}
      height={totalHeight}
      viewBox={`0 0 ${totalWidth} ${totalHeight}`}
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ display: "inline-block", flexShrink: 0, verticalAlign: "middle" }}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <g key={idx} transform={`translate(${idx * stepX}, 0)`}>
          {coords.map(([cx, cy], pIdx) => (
            <rect
              key={pIdx}
              x={cx * pixel}
              y={cy * pixel}
              width={pixel}
              height={pixel}
              fill={color}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

/**
 * Crisp horizontal monochrome barcode strip (e.g., footer utility bar & Section 03 header).
 */
export function InlineBarcode({
  width = 58,
  height = 16,
  color = "currentColor",
}: {
  width?: number;
  height?: number;
  color?: string;
}) {
  const bars = [2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 1, 3, 1, 2];
  let x = 0;
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 64 16"
      fill="none"
      aria-hidden="true"
      style={{ display: "inline-block", flexShrink: 0, verticalAlign: "middle" }}
    >
      {bars.map((w, i) => {
        const rect = (
          <rect key={i} x={x} y={0} width={w} height={16} fill={color} />
        );
        x += w + (i % 3 === 0 ? 1.5 : 1.1);
        return rect;
      })}
    </svg>
  );
}

/**
 * Vertical boxed FIELD TESTED barcode stamp (Section 01 right header).
 */
export function FieldTestedBarcodeStamp() {
  const barHeights = [2, 1, 3, 1, 2, 1, 1, 3, 1, 2, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1, 2, 1, 2];
  let y = 8;
  return (
    <div className="cl-barcode-stamp" aria-hidden="true">
      <span className="cl-barcode-stamp-label">FIELD TESTED</span>
      <div className="cl-barcode-stamp-bars">
        <svg width="16" height="92" viewBox="0 0 16 92" fill="none">
          {barHeights.map((h, i) => {
            const rect = <rect key={i} x={2} y={y} width={12} height={h} fill="#141513" />;
            y += h + 1.5;
            return rect;
          })}
          {/* Tiny 8-point calibration asterisk at bottom */}
          <path
            d="M8 82V90M4 86H12M5.2 83.2L10.8 88.8M10.8 83.2L5.2 88.8"
            stroke="#141513"
            strokeWidth="1.15"
          />
        </svg>
      </div>
    </div>
  );
}

/**
 * Section 03 vertical barcode + geometric cobalt halftone L-corner glyph (Mockup 4).
 */
export function Section03HalftoneL() {
  const bars = [2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 1, 3, 1, 1, 2, 2, 1];
  let y = 4;
  return (
    <div className="cl-s03-glyph" aria-hidden="true">
      <svg width="118" height="86" viewBox="0 0 118 86" fill="none">
        <defs>
          <pattern id="makoCobaltDots" x="0" y="0" width="4" height="4" patternUnits="userSpaceOnUse">
            <circle cx="1.6" cy="1.6" r="1.15" fill="#153BF2" />
          </pattern>
        </defs>
        {/* Cobalt halftone L-shape */}
        <path
          d="M12 52H72V22H94V78H12V52Z"
          fill="url(#makoCobaltDots)"
          opacity="0.88"
        />
        {/* Crisp vertical barcode stack on right */}
        {bars.map((h, i) => {
          const rect = <rect key={i} x={74} y={y} width={18} height={h} fill="#141513" />;
          y += h + 1.5;
          return rect;
        })}
        <text
          x="104"
          y="74"
          fill="#141513"
          fontSize="9"
          fontFamily="JetBrains Mono, monospace"
          transform="rotate(-90 104 74)"
          letterSpacing="0.06em"
        >
          2149821-883
        </text>
      </svg>
    </div>
  );
}

/**
 * Iconic cobalt horizontal-striped double-loop Control Emblem for the obsidian footer (Mockup 5).
 */
export function CobaltLoopEmblem({ size = 86 }: { size?: number }) {
  const stripeCount = 19;
  return (
    <svg
      width={Math.round(size * 0.64)}
      height={size}
      viewBox="0 0 64 100"
      fill="none"
      aria-hidden="true"
      className="cl-loop-emblem"
    >
      <defs>
        <clipPath id="makoLoopMask">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M36 4C49.8 4 60 14.2 60 27.6C60 35.8 56.2 42.6 50.6 47.4C56.4 52.8 60 60.4 60 69.2C60 84.4 47.6 96 31.6 96C16.2 96 4 84.8 4 70.4C4 60.8 9.2 52.6 17.4 47.8C11.8 43 8.4 36.2 8.4 28.4C8.4 14.8 20.2 4 36 4ZM34.4 20.5C27.2 20.5 22.8 24.4 22.8 29.8C22.8 35.6 27.8 39.2 34.4 39.2C41.2 39.2 45.8 35.4 45.8 29.8C45.8 24.2 41.2 20.5 34.4 20.5ZM31.8 57.5C23.8 57.5 18.6 62.4 18.6 69.4C18.6 76.2 24.2 80.8 31.8 80.8C39.6 80.8 45 76.2 45 69.4C45 62.4 39.6 57.5 31.8 57.5Z"
          />
        </clipPath>
      </defs>
      <g clipPath="url(#makoLoopMask)">
        {Array.from({ length: stripeCount }).map((_, i) => (
          <rect
            key={i}
            x="0"
            y={i * 5.3}
            width="64"
            height="3.2"
            fill="#1D44F5"
          />
        ))}
      </g>
    </svg>
  );
}
