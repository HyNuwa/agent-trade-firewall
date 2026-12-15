import { useEffect, useRef } from "react";

type SculptureTone = "block" | "allow" | "escalate";

type AcidSculptureCanvasProps = {
  tone?: SculptureTone;
};

type Vec3 = [number, number, number];
type Face = { indices: [number, number, number, number]; shadeBias: number };

// Ordered 4x4 Bayer dithering matrix normalized to [0..1)
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
].map((row) => row.map((v) => v / 16));

function makeBox(
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
): { verts: Vec3[]; faces: Face[] } {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const verts: Vec3[] = [
    [cx - hx, cy - hy, cz - hz],
    [cx + hx, cy - hy, cz - hz],
    [cx + hx, cy + hy, cz - hz],
    [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz],
    [cx + hx, cy - hy, cz + hz],
    [cx + hx, cy + hy, cz + hz],
    [cx - hx, cy + hy, cz + hz],
  ];
  const faces: Face[] = [
    { indices: [4, 5, 6, 7], shadeBias: 0.08 },
    { indices: [1, 0, 3, 2], shadeBias: 0.0 },
    { indices: [5, 1, 2, 6], shadeBias: 0.04 },
    { indices: [0, 4, 7, 3], shadeBias: -0.04 },
    { indices: [3, 7, 6, 2], shadeBias: 0.1 },
    { indices: [0, 1, 5, 4], shadeBias: -0.08 },
  ];
  return { verts, faces };
}

function rotatePoint(p: Vec3, ax: number, ay: number, az: number): Vec3 {
  let [x, y, z] = p;
  // Rotate X
  const cx = Math.cos(ax);
  const sx = Math.sin(ax);
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  // Rotate Y
  const cy = Math.cos(ay);
  const sy = Math.sin(ay);
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  // Rotate Z
  const cz = Math.cos(az);
  const sz = Math.sin(az);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  return [x, y, z];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function pointInQuad(px: number, py: number, q: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const xi = q[i][0];
    const yi = q[i][1];
    const xj = q[j][0];
    const yj = q[j][1];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const TONE_PALETTE: Record<SculptureTone, { primary: string; bright: string; dim: string }> = {
  block: { primary: "#D2E823", bright: "#F4FF8C", dim: "#59680E" },
  allow: { primary: "#D2E823", bright: "#FFFFFF", dim: "#4D6914" },
  escalate: { primary: "#FFB800", bright: "#FFF29C", dim: "#735300" },
};

/**
 * Real-time rotating 3D interlocking geometric blocks rendered onto a coarse
 * halftone/Bayer-dithered pixel matrix (inspired by Axiom Zero's dithered sculpture).
 */
export function AcidSculptureCanvas({ tone = "block" }: AcidSculptureCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const toneRef = useRef<SculptureTone>(tone);
  toneRef.current = tone;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Two interlocking geometric blocks forming a kinetic architectural monolith
    const meshA = makeBox(-0.34, -0.36, 0.08, 1.05, 1.05, 1.05);
    const meshB = makeBox(0.36, 0.38, -0.08, 1.05, 1.05, 1.05);
    const allMeshes = [meshA, meshB];
    const lightDir = normalize([-0.55, -0.68, 0.72]);

    const gridCols = 48;
    const gridRows = 44;
    let rafId = 0;
    let angle = 0.62;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(260, Math.round(rect.width));
      const h = Math.max(240, Math.round(rect.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drawFrame = (t: number) => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(260, rect.width);
      const height = Math.max(240, rect.height);
      const palette = TONE_PALETTE[toneRef.current];

      // Deep ink background
      ctx.fillStyle = "#09090B";
      ctx.fillRect(0, 0, width, height);

      // Subtle diagonal architectural hatch lines
      ctx.strokeStyle = "rgba(248, 244, 232, 0.045)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -height; x < width + height; x += 22) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x + height, height);
      }
      ctx.stroke();

      // Collect visible rotated faces sorted back-to-front
      const ax = 0.58 + Math.sin(t * 0.55) * 0.16;
      const ay = t;
      const az = 0.32 + Math.cos(t * 0.4) * 0.12;
      const scale = Math.min(width, height) * 0.37;
      const cx = width * 0.52;
      const cy = height * 0.43;

      const projectedFaces: Array<{
        pts2d: [number, number][];
        avgZ: number;
        intensity: number;
      }> = [];

      for (const mesh of allMeshes) {
        const transformed = mesh.verts.map((v) => rotatePoint(v, ax, ay, az));
        for (const face of mesh.faces) {
          const v0 = transformed[face.indices[0]];
          const v1 = transformed[face.indices[1]];
          const v2 = transformed[face.indices[2]];
          const v3 = transformed[face.indices[3]];
          const normal = normalize(cross(sub(v1, v0), sub(v2, v0)));
          // Backface culling (camera looks along -Z, +Z faces viewer)
          if (normal[2] <= 0.02) continue;

          const dot = Math.max(
            0,
            normal[0] * lightDir[0] + normal[1] * lightDir[1] + normal[2] * lightDir[2],
          );
          const intensity = Math.min(1, Math.max(0.14, dot * 0.88 + 0.2 + face.shadeBias));

          const pts3d = [v0, v1, v2, v3];
          const avgZ = (v0[2] + v1[2] + v2[2] + v3[2]) / 4;
          const pts2d: [number, number][] = pts3d.map((p) => {
            const persp = 4.2 / (4.2 - p[2]);
            return [cx + p[0] * scale * persp, cy + p[1] * scale * persp];
          });
          projectedFaces.push({ pts2d, avgZ, intensity });
        }
      }

      projectedFaces.sort((a, b) => a.avgZ - b.avgZ);

      // Quantize onto a crisp pixel/halftone cell grid
      const cellW = width / gridCols;
      const cellH = height / gridRows;
      const cellSize = Math.min(cellW, cellH);
      const offsetX = (width - cellSize * gridCols) / 2;
      const offsetY = (height - cellSize * gridRows) / 2;

      for (let gy = 0; gy < gridRows; gy++) {
        const py = offsetY + (gy + 0.5) * cellSize;
        for (let gx = 0; gx < gridCols; gx++) {
          const px = offsetX + (gx + 0.5) * cellSize;

          let hitIntensity = -1;
          for (let f = projectedFaces.length - 1; f >= 0; f--) {
            if (pointInQuad(px, py, projectedFaces[f].pts2d)) {
              hitIntensity = projectedFaces[f].intensity;
              break;
            }
          }

          if (hitIntensity < 0) continue;

          const threshold = BAYER_4X4[gy & 3][gx & 3];
          if (hitIntensity > threshold * 0.92) {
            const dotRatio = hitIntensity > 0.78 ? 0.78 : hitIntensity > 0.45 ? 0.62 : 0.42;
            const size = Math.max(2, cellSize * dotRatio);
            const dx = offsetX + gx * cellSize + (cellSize - size) / 2;
            const dy = offsetY + gy * cellSize + (cellSize - size) / 2;

            if (hitIntensity > 0.86) {
              ctx.fillStyle = palette.bright;
            } else if (hitIntensity > 0.36) {
              ctx.fillStyle = palette.primary;
            } else {
              ctx.fillStyle = palette.dim;
            }
            ctx.fillRect(Math.round(dx), Math.round(dy), Math.round(size), Math.round(size));
          }
        }
      }
    };

    const tick = () => {
      angle += 0.011;
      drawFrame(angle);
      rafId = window.requestAnimationFrame(tick);
    };

    drawFrame(angle);
    if (!prefersReduced) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="nb-sculpture-canvas"
      aria-label="Animated 3D dithered halftone geometric visual representing multi-source Solana verification"
    />
  );
}
