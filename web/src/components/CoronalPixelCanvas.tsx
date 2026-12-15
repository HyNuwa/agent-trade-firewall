import { useEffect, useRef } from "react";

export type CoronalMode = "lookalike" | "canonical" | "unindexed";

type RGB = [number, number, number];

type ModePalette = {
  cobaltDeep: RGB;
  cobaltMid: RGB;
  mist: RGB;
  accentDeep: RGB;
  accentBright: RGB;
};

const PALETTES: Record<CoronalMode, ModePalette> = {
  lookalike: {
    cobaltDeep: [16, 79, 226],     // #104FE2
    cobaltMid: [59, 123, 255],     // #3B7BFF
    mist: [147, 184, 255],         // #93B8FF
    accentDeep: [225, 29, 72],     // #E11D48
    accentBright: [251, 113, 133], // #FB7185
  },
  canonical: {
    cobaltDeep: [16, 79, 226],     // #104FE2
    cobaltMid: [91, 141, 239],     // #5B8DEF
    mist: [147, 197, 253],         // #93C5FD
    accentDeep: [5, 150, 105],     // #059669
    accentBright: [52, 211, 153],  // #34D399
  },
  unindexed: {
    cobaltDeep: [16, 79, 226],     // #104FE2
    cobaltMid: [96, 165, 250],     // #60A5FA
    mist: [186, 214, 254],         // #BAD6FE
    accentDeep: [217, 119, 6],     // #D97706
    accentBright: [251, 191, 36],  // #FBBF24
  },
};

// Normalized 4x4 ordered Bayer dithering matrix for crisp pixel stipple edges
const BAYER_4X4: ReadonlyArray<ReadonlyArray<number>> = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
];

function clonePalette(p: ModePalette): ModePalette {
  return {
    cobaltDeep: [...p.cobaltDeep] as RGB,
    cobaltMid: [...p.cobaltMid] as RGB,
    mist: [...p.mist] as RGB,
    accentDeep: [...p.accentDeep] as RGB,
    accentBright: [...p.accentBright] as RGB,
  };
}

function lerpRgb(current: RGB, target: RGB, alpha: number): void {
  current[0] += (target[0] - current[0]) * alpha;
  current[1] += (target[1] - current[1]) * alpha;
  current[2] += (target[2] - current[2]) * alpha;
}

function mixRgb(a: RGB, b: RGB, t: number): [number, number, number] {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function rgba(r: number, g: number, b: number, a: number): string {
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

type FieldSample = {
  density: number;
  accentMix: number;
  ridge: number;
};

/**
 * Evaluates a multi-harmonic radial torus & coronal plasma lobe field.
 * Produces organic swirling filaments + breathing orbital ring + damped pointer ripple.
 */
function sampleCoronalField(
  x: number,
  y: number,
  cx: number,
  cy: number,
  radius: number,
  t: number,
  mx: number,
  my: number,
  mouseActive: number,
): FieldSample {
  const dx = x - cx;
  const dy = y - cy;
  // Slightly elliptical horizon tilt gives sculptural perspective
  const ex = dx * 0.94;
  const ey = dy * 1.06;
  const dist = Math.hypot(ex, ey);
  const r = dist / radius;

  if (r > 1.38) {
    return { density: 0, accentMix: 0, ridge: 0 };
  }

  const theta = Math.atan2(ey, ex);

  // Swirling polar curl combining counter-rotating harmonic lobes
  const swirlA = theta + 1.45 * r - t * 0.34;
  const swirlB = theta * 2 - 2.25 * r + t * 0.26;
  const petalWave =
    0.52 * Math.sin(4 * swirlA + 0.65 * Math.sin(3 * theta - t * 0.22)) +
    0.34 * Math.cos(3 * swirlB + 0.5 * Math.cos(5 * theta + t * 0.19)) +
    0.14 * Math.sin(7 * theta - 3.6 * r - t * 0.48);

  const lobes = 0.5 + 0.5 * petalWave;

  // Breathing torus ring + luminous inner coronal core
  const breathe = 0.032 * Math.sin(t * 0.85);
  const ringDelta = (r - (0.56 + breathe)) / 0.27;
  const torusRing = Math.exp(-ringDelta * ringDelta);

  const innerCore = Math.exp(-(r * r) / 0.115) * 0.68;
  const outerCorona = Math.exp(-((r - 0.88) * (r - 0.88)) / 0.16) * 0.36;

  // Subtle concentric pulse ripple
  const pulse = 0.08 * Math.sin(r * 11.5 - t * 1.35) * Math.exp(-r * 0.95);

  // Damped pointer attraction & interference ripple
  let pointerBoost = 0;
  let pointerAccent = 0;
  if (mouseActive > 0.01) {
    const mdx = x - mx;
    const mdy = y - my;
    const mDist = Math.hypot(mdx, mdy) / (radius * 0.58);
    if (mDist < 1.8) {
      const mEnv = Math.exp(-mDist * mDist * 1.35) * mouseActive;
      pointerBoost = mEnv * (0.28 + 0.12 * Math.sin(mDist * 8.5 - t * 2.8));
      pointerAccent = mEnv * 0.42;
    }
  }

  const rawDensity =
    torusRing * (0.52 + 0.56 * lobes) +
    innerCore * (0.48 + 0.42 * lobes) +
    outerCorona * (0.35 + 0.65 * lobes) +
    pulse +
    pointerBoost;

  const density = rawDensity < 0 ? 0 : rawDensity > 1 ? 1 : rawDensity;

  // Diagnostic accent concentrates along the inner fracture ring & orbital crest
  const fractureArc = Math.exp(-((r - 0.43) * (r - 0.43)) / 0.045);
  const harmonicPeak = Math.max(0, Math.sin(3 * swirlA + 1.2 * Math.cos(2 * theta - t * 0.4)));
  const rawAccent =
    fractureArc * (0.48 + 0.52 * harmonicPeak) +
    innerCore * 0.42 * harmonicPeak +
    pointerAccent;
  const accentMix = rawAccent < 0 ? 0 : rawAccent > 1 ? 1 : rawAccent;

  const ridge = torusRing * lobes;
  return { density, accentMix, ridge };
}

type CoronalPixelCanvasProps = {
  mode: CoronalMode;
  className?: string;
};

/**
 * Live 60fps multi-scale Bayer-dithered volumetric pixel bloom and radial torus vortex.
 * Renders across 3 strict integer-aligned pixel lattices (20px -> 10px -> 5px).
 * Smoothly cross-fades palettes by firewall verdict mode and respects prefers-reduced-motion.
 */
export function CoronalPixelCanvas({ mode, className = "" }: CoronalPixelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetModeRef = useRef<CoronalMode>(mode);
  const paletteRef = useRef<ModePalette>(clonePalette(PALETTES[mode]));
  const staticRedrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    targetModeRef.current = mode;
    // In reduced-motion mode, snap immediately and redraw the static frame
    if (staticRedrawRef.current) {
      paletteRef.current = clonePalette(PALETTES[mode]);
      staticRedrawRef.current();
    }
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = motionQuery.matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let inView = true;
    let tabVisible = !document.hidden;
    let elapsed = 2.4; // Start at an expressive harmonic phase
    let lastTs = 0;

    // Damped mouse pointer state
    const pointer = {
      targetX: 0,
      targetY: 0,
      x: 0,
      y: 0,
      targetActive: 0,
      active: 0,
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
    };

    const drawFrame = (t: number) => {
      if (width <= 1 || height <= 1) return;

      ctx.clearRect(0, 0, width, height);

      const isWide = width >= 940;
      const cx = isWide ? width * 0.69 : width * 0.54;
      const cy = isWide ? height * 0.47 : height * 0.42;
      const radius = isWide
        ? Math.min(width * 0.34, height * 0.58, 450)
        : Math.min(width * 0.48, height * 0.4, 290);

      const pal = paletteRef.current;

      // Bounding box for the active vortex field
      const pad = radius * 1.38;
      const minX = Math.max(0, Math.floor((cx - pad) / 20) * 20);
      const maxX = Math.min(width, Math.ceil((cx + pad) / 20) * 20);
      const minY = Math.max(0, Math.floor((cy - pad) / 20) * 20);
      const maxY = Math.min(height, Math.ceil((cy + pad) / 20) * 20);

      // SCALE 1: 20px outer volumetric pixel mist (soft translucent lattice)
      const s1 = 20;
      for (let py = minY; py < maxY; py += s1) {
        for (let px = minX; px < maxX; px += s1) {
          const sample = sampleCoronalField(
            px + s1 * 0.5,
            py + s1 * 0.5,
            cx,
            cy,
            radius,
            t,
            pointer.x,
            pointer.y,
            pointer.active,
          );
          if (sample.density < 0.14) continue;

          const base = mixRgb(pal.mist, pal.cobaltMid, sample.density * 0.65);
          const col = mixRgb(base, pal.accentBright, sample.accentMix * 0.48);
          const alpha = 0.065 + sample.density * 0.115;
          ctx.fillStyle = rgba(col[0], col[1], col[2], alpha);
          ctx.fillRect(px, py, s1, s1);
        }
      }

      // SCALE 2: 10px structured flow ridges (crisp mid-tone coronal filaments)
      const s2 = 10;
      const r2Pad = radius * 1.08;
      const minX2 = Math.max(0, Math.floor((cx - r2Pad) / s2) * s2);
      const maxX2 = Math.min(width, Math.ceil((cx + r2Pad) / s2) * s2);
      const minY2 = Math.max(0, Math.floor((cy - r2Pad) / s2) * s2);
      const maxY2 = Math.min(height, Math.ceil((cy + r2Pad) / s2) * s2);

      for (let py = minY2; py < maxY2; py += s2) {
        const gy = (py / s2) | 0;
        for (let px = minX2; px < maxX2; px += s2) {
          const gx = (px / s2) | 0;
          const sample = sampleCoronalField(
            px + s2 * 0.5,
            py + s2 * 0.5,
            cx,
            cy,
            radius,
            t,
            pointer.x,
            pointer.y,
            pointer.active,
          );

          const threshold2 = BAYER_4X4[gy & 3][gx & 3] * 0.34 + 0.29;
          if (sample.density < threshold2) continue;

          const base = mixRgb(pal.cobaltMid, pal.cobaltDeep, sample.ridge);
          const col = mixRgb(base, pal.accentDeep, sample.accentMix * 0.72);
          const alpha = 0.24 + (sample.density - 0.25) * 0.42;
          ctx.fillStyle = rgba(col[0], col[1], col[2], Math.min(0.58, Math.max(0.24, alpha)));
          ctx.fillRect(px, py, s2 - 1, s2 - 1);
        }
      }

      // SCALE 3: 5px high-density core stipple & orbital vortex ring (4x4 Bayer matrix)
      const s3 = 5;
      const r3Pad = radius * 0.94;
      const minX3 = Math.max(0, Math.floor((cx - r3Pad) / s3) * s3);
      const maxX3 = Math.min(width, Math.ceil((cx + r3Pad) / s3) * s3);
      const minY3 = Math.max(0, Math.floor((cy - r3Pad) / s3) * s3);
      const maxY3 = Math.min(height, Math.ceil((cy + r3Pad) / s3) * s3);

      for (let py = minY3; py < maxY3; py += s3) {
        const gy = (py / s3) | 0;
        for (let px = minX3; px < maxX3; px += s3) {
          const gx = (px / s3) | 0;
          const sample = sampleCoronalField(
            px + s3 * 0.5,
            py + s3 * 0.5,
            cx,
            cy,
            radius,
            t,
            pointer.x,
            pointer.y,
            pointer.active,
          );

          if (sample.density < 0.32) continue;

          const bayer = BAYER_4X4[gy & 3][gx & 3];
          // Ordered Bayer threshold dissolves edges cleanly into sharp pixel stipple
          if (sample.density < bayer * 0.64 + 0.24) continue;

          const useAccent = sample.accentMix > 0.36;
          const col = useAccent
            ? mixRgb(pal.accentDeep, pal.accentBright, sample.density * 0.65)
            : mixRgb(pal.cobaltDeep, pal.cobaltMid, 1 - sample.ridge * 0.7);
          const alpha = Math.min(0.92, 0.46 + sample.density * 0.46);
          ctx.fillStyle = rgba(col[0], col[1], col[2], alpha);
          ctx.fillRect(px, py, s3 - 1, s3 - 1);
        }
      }
    };

    const tick = (ts: number) => {
      if (!inView || !tabVisible || reduceMotion) {
        rafId = 0;
        return;
      }

      const rawDt = lastTs === 0 ? 1 / 60 : (ts - lastTs) / 1000;
      const dt = Math.min(rawDt, 0.05);
      lastTs = ts;
      elapsed += dt;

      // Smooth damped pointer interpolation
      const pLerp = 1 - Math.exp(-dt * 7.5);
      pointer.x += (pointer.targetX - pointer.x) * pLerp;
      pointer.y += (pointer.targetY - pointer.y) * pLerp;
      pointer.active += (pointer.targetActive - pointer.active) * (1 - Math.exp(-dt * 4.5));

      // Smooth RGB cross-fade between verdict palettes
      const targetPal = PALETTES[targetModeRef.current];
      const cLerp = 1 - Math.exp(-dt * 5.2);
      lerpRgb(paletteRef.current.cobaltDeep, targetPal.cobaltDeep, cLerp);
      lerpRgb(paletteRef.current.cobaltMid, targetPal.cobaltMid, cLerp);
      lerpRgb(paletteRef.current.mist, targetPal.mist, cLerp);
      lerpRgb(paletteRef.current.accentDeep, targetPal.accentDeep, cLerp);
      lerpRgb(paletteRef.current.accentBright, targetPal.accentBright, cLerp);

      drawFrame(elapsed);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (reduceMotion) {
        staticRedrawRef.current = () => drawFrame(elapsed);
        paletteRef.current = clonePalette(PALETTES[targetModeRef.current]);
        drawFrame(elapsed);
        return;
      }
      staticRedrawRef.current = null;
      if (!rafId && inView && tabVisible) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (reduceMotion) return;
      const rect = canvas.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      if (inside) {
        pointer.targetX = e.clientX - rect.left;
        pointer.targetY = e.clientY - rect.top;
        pointer.targetActive = 1;
      } else {
        pointer.targetActive = 0;
      }
    };

    const handlePointerLeave = () => {
      pointer.targetActive = 0;
    };

    const handleVisibility = () => {
      tabVisible = !document.hidden;
      if (tabVisible) {
        startLoop();
      } else {
        stopLoop();
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reduceMotion = e.matches;
      stopLoop();
      startLoop();
    };

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reduceMotion || !rafId) {
        drawFrame(elapsed);
      }
    });
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        if (inView) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.02 },
    );
    intersectionObserver.observe(canvas);

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("pointerleave", handlePointerLeave);
    document.addEventListener("visibilitychange", handleVisibility);
    motionQuery.addEventListener("change", handleMotionChange);

    resize();
    startLoop();

    return () => {
      staticRedrawRef.current = null;
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerleave", handlePointerLeave);
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`fw-coronal-canvas ${className}`}
    />
  );
}
