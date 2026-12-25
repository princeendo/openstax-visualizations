import {
  project3D,
  sortByDepth,
  type Camera3D,
  type Point2D,
  type SurfaceQuad,
  type Vec3,
} from '../shared/projection3d';

export type SurfacePresetId = 'bowl' | 'saddle' | 'twin-peaks' | 'egg-crate';

export interface SurfacePresetMeta {
  id: SurfacePresetId;
  label: string;
  formulaTex: string;
  domainMin: number;
  domainMax: number;
  cMin: number;
  cMax: number;
  defaultC: number;
  zRange: [number, number];
  contourLevels: number[];
  note: string;
}

export interface ContourSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const SURFACE_PRESETS: SurfacePresetMeta[] = [
  {
    id: 'bowl',
    label: 'Bowl (x² + y²)/2',
    formulaTex: String.raw`f(x, y) = \frac{x^2 + y^2}{2}`,
    domainMin: -2.5,
    domainMax: 2.5,
    cMin: 0.1,
    cMax: 3.6,
    defaultC: 1.2,
    zRange: [-0.4, 4.5],
    contourLevels: [0.4, 0.8, 1.2, 1.6, 2, 2.4, 2.8, 3.2, 3.6],
    note: 'Equally spaced height slices produce circles that crowd closer together as the paraboloid gets steeper.',
  },
  {
    id: 'saddle',
    label: 'Saddle (x² − y²)/2',
    formulaTex: String.raw`f(x, y) = \frac{x^2 - y^2}{2}`,
    domainMin: -2.5,
    domainMax: 2.5,
    cMin: -2.4,
    cMax: 2.4,
    defaultC: 0.0,
    zRange: [-3.2, 3.2],
    contourLevels: [-2.4, -1.8, -1.2, -0.6, 0.0, 0.6, 1.2, 1.8, 2.4],
    note: 'At c = 0, the level curve crosses itself along y = ±x. Above 0, hyperbolas open along x. Below 0, they open along y.',
  },
  {
    id: 'twin-peaks',
    label: 'Twin Peaks Gaussian',
    formulaTex: String.raw`f(x, y) = 2.6 e^{-r_1^2} + 1.9 e^{-r_2^2}`,
    domainMin: -2.5,
    domainMax: 2.5,
    cMin: 0.15,
    cMax: 2.5,
    defaultC: 1.35,
    zRange: [-0.3, 3.0],
    contourLevels: [0.2, 0.5, 0.8, 1.1, 1.4, 1.7, 2.0, 2.3, 2.55],
    note: 'Try height 1.7, then 0.8. Two separate loops merge into one outline around both summits.',
  },
  {
    id: 'egg-crate',
    label: 'Egg-Crate sin(x)cos(y)',
    formulaTex: String.raw`f(x, y) = \sin(x)\cos(y)`,
    domainMin: -2.5,
    domainMax: 2.5,
    cMin: -0.95,
    cMax: 0.95,
    defaultC: 0.45,
    zRange: [-1.4, 1.4],
    contourLevels: [-0.85, -0.65, -0.45, -0.22, 0.0, 0.22, 0.45, 0.65, 0.85],
    note: 'Alternating hills and valleys create closed loops around (±π/2, 0) and a grid of zero-contours along x = 0 and y = ±π/2.',
  },
];

export function getSurfacePreset(id: SurfacePresetId): SurfacePresetMeta {
  return SURFACE_PRESETS.find((p) => p.id === id) ?? SURFACE_PRESETS[0];
}

export function evaluateSurface(id: SurfacePresetId, x: number, y: number): number {
  switch (id) {
    case 'bowl':
      return 0.5 * (x * x + y * y);
    case 'saddle':
      return 0.5 * (x * x - y * y);
    case 'twin-peaks': {
      const r1Sq = ((x - 0.95) ** 2 + (y - 0.45) ** 2) / 0.9;
      const r2Sq = ((x + 0.95) ** 2 + (y + 0.5) ** 2) / 0.9;
      return 2.6 * Math.exp(-r1Sq) + 1.9 * Math.exp(-r2Sq);
    }
    case 'egg-crate':
      return Math.sin(x) * Math.cos(y);
  }
}

export function evaluateSurfaceGradient(
  id: SurfacePresetId,
  x: number,
  y: number,
): { fx: number; fy: number; mag: number } {
  let fx = 0;
  let fy = 0;
  switch (id) {
    case 'bowl':
      fx = x;
      fy = y;
      break;
    case 'saddle':
      fx = x;
      fy = -y;
      break;
    case 'twin-peaks': {
      const e1 = 2.6 * Math.exp(-((x - 0.95) ** 2 + (y - 0.45) ** 2) / 0.9);
      const e2 = 1.9 * Math.exp(-((x + 0.95) ** 2 + (y + 0.5) ** 2) / 0.9);
      fx = (-2 / 0.9) * ((x - 0.95) * e1 + (x + 0.95) * e2);
      fy = (-2 / 0.9) * ((y - 0.45) * e1 + (y + 0.5) * e2);
      break;
    }
    case 'egg-crate':
      fx = Math.cos(x) * Math.cos(y);
      fy = -Math.sin(x) * Math.sin(y);
      break;
  }
  return { fx, fy, mag: Math.hypot(fx, fy) };
}

/**
 * Extracts line segments for the level set f(x, y) = level over xRange x yRange
 * using Marching Squares with center-value saddle disambiguation.
 */
export function extractContourSegments(
  fn: (x: number, y: number) => number,
  level: number,
  xRange: [number, number],
  yRange: [number, number],
  gridSize = 36,
): ContourSegment[] {
  const n = Math.max(4, Math.floor(gridSize));
  const [xMin, xMax] = xRange;
  const [yMin, yMax] = yRange;
  const dx = (xMax - xMin) / n;
  const dy = (yMax - yMin) / n;
  const eps = 1e-9;

  const vals: number[][] = [];
  for (let i = 0; i <= n; i += 1) {
    const x = xMin + i * dx;
    const col: number[] = [];
    for (let j = 0; j <= n; j += 1) {
      const y = yMin + j * dy;
      const raw = fn(x, y);
      if (!Number.isFinite(raw)) {
        col.push(NaN);
      } else {
        col.push(Math.abs(raw - level) < eps ? level + eps : raw);
      }
    }
    vals.push(col);
  }

  const segments: ContourSegment[] = [];

  for (let i = 0; i < n; i += 1) {
    const x0 = xMin + i * dx;
    const x1 = x0 + dx;
    for (let j = 0; j < n; j += 1) {
      const y0 = yMin + j * dy;
      const y1 = y0 + dy;

      const v0 = vals[i][j]; // bottom-left (x0, y0)
      const v1 = vals[i + 1][j]; // bottom-right (x1, y0)
      const v2 = vals[i + 1][j + 1]; // top-right (x1, y1)
      const v3 = vals[i][j + 1]; // top-left (x0, y1)

      if (
        !Number.isFinite(v0) ||
        !Number.isFinite(v1) ||
        !Number.isFinite(v2) ||
        !Number.isFinite(v3)
      ) {
        continue;
      }

      const mask =
        (v0 > level ? 1 : 0) | (v1 > level ? 2 : 0) | (v2 > level ? 4 : 0) | (v3 > level ? 8 : 0);

      if (mask === 0 || mask === 15) continue;

      const interpX = (xa: number, xb: number, va: number, vb: number) => {
        const denom = vb - va;
        if (Math.abs(denom) < 1e-12) return 0.5 * (xa + xb);
        return xa + ((level - va) / denom) * (xb - xa);
      };
      const interpY = (ya: number, yb: number, va: number, vb: number) => {
        const denom = vb - va;
        if (Math.abs(denom) < 1e-12) return 0.5 * (ya + yb);
        return ya + ((level - va) / denom) * (yb - ya);
      };

      // e0: bottom (v0 -> v1), e1: right (v1 -> v2), e2: top (v3 -> v2), e3: left (v0 -> v3)
      const e0 = () => ({ x: interpX(x0, x1, v0, v1), y: y0 });
      const e1 = () => ({ x: x1, y: interpY(y0, y1, v1, v2) });
      const e2 = () => ({ x: interpX(x0, x1, v3, v2), y: y1 });
      const e3 = () => ({ x: x0, y: interpY(y0, y1, v0, v3) });

      const pushPair = (p: Point2D, q: Point2D) => {
        segments.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y });
      };

      switch (mask) {
        case 1:
        case 14:
          pushPair(e3(), e0());
          break;
        case 2:
        case 13:
          pushPair(e0(), e1());
          break;
        case 3:
        case 12:
          pushPair(e3(), e1());
          break;
        case 4:
        case 11:
          pushPair(e1(), e2());
          break;
        case 6:
        case 9:
          pushPair(e0(), e2());
          break;
        case 7:
        case 8:
          pushPair(e3(), e2());
          break;
        case 5: {
          const vc = fn(0.5 * (x0 + x1), 0.5 * (y0 + y1));
          if (vc > level) {
            pushPair(e3(), e2());
            pushPair(e0(), e1());
          } else {
            pushPair(e3(), e0());
            pushPair(e1(), e2());
          }
          break;
        }
        case 10: {
          const vc = fn(0.5 * (x0 + x1), 0.5 * (y0 + y1));
          if (vc > level) {
            pushPair(e3(), e0());
            pushPair(e1(), e2());
          } else {
            pushPair(e3(), e2());
            pushPair(e0(), e1());
          }
          break;
        }
      }
    }
  }

  return segments;
}

export function buildContourSvgPath(
  segments: ReadonlyArray<ContourSegment>,
  toScreenX: (x: number) => number,
  toScreenY: (y: number) => number,
): string {
  if (segments.length === 0) return '';
  const parts: string[] = [];
  for (const seg of segments) {
    const sx1 = toScreenX(seg.x1);
    const sy1 = toScreenY(seg.y1);
    const sx2 = toScreenX(seg.x2);
    const sy2 = toScreenY(seg.y2);
    parts.push(`M ${sx1.toFixed(2)} ${sy1.toFixed(2)} L ${sx2.toFixed(2)} ${sy2.toFixed(2)}`);
  }
  return parts.join(' ');
}

export function build3DContourSegments(
  segments: ReadonlyArray<ContourSegment>,
  zLevel: number,
  camera: Camera3D,
): string {
  if (segments.length === 0) return '';
  const parts: string[] = [];
  for (const seg of segments) {
    const p1 = project3D({ x: seg.x1, y: seg.y1, z: zLevel }, camera);
    const p2 = project3D({ x: seg.x2, y: seg.y2, z: zLevel }, camera);
    if (
      !Number.isFinite(p1.x) ||
      !Number.isFinite(p1.y) ||
      !Number.isFinite(p2.x) ||
      !Number.isFinite(p2.y)
    ) {
      continue;
    }
    parts.push(`M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} L ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`);
  }
  return parts.join(' ');
}

export interface TaggedQuad {
  kind: 'surface' | 'plane';
  quad: SurfaceQuad;
  depth: number;
}

export function sampleHorizontalPlaneQuads(
  zLevel: number,
  xRange: [number, number],
  yRange: [number, number],
  steps: number,
  camera: Camera3D,
): SurfaceQuad[] {
  const safeSteps = Math.max(2, Math.floor(steps));
  const [xMin, xMax] = xRange;
  const [yMin, yMax] = yRange;
  const dx = (xMax - xMin) / safeSteps;
  const dy = (yMax - yMin) / safeSteps;

  const quads: SurfaceQuad[] = [];
  for (let i = 0; i < safeSteps; i += 1) {
    const x0 = xMin + i * dx;
    const x1 = x0 + dx;
    for (let j = 0; j < safeSteps; j += 1) {
      const y0 = yMin + j * dy;
      const y1 = y0 + dy;

      const w0: Vec3 = { x: x0, y: y0, z: zLevel };
      const w1: Vec3 = { x: x1, y: y0, z: zLevel };
      const w2: Vec3 = { x: x1, y: y1, z: zLevel };
      const w3: Vec3 = { x: x0, y: y1, z: zLevel };

      const p0 = project3D(w0, camera);
      const p1 = project3D(w1, camera);
      const p2 = project3D(w2, camera);
      const p3 = project3D(w3, camera);

      const screenPoints: [Point2D, Point2D, Point2D, Point2D] = [
        { x: p0.x, y: p0.y },
        { x: p1.x, y: p1.y },
        { x: p2.x, y: p2.y },
        { x: p3.x, y: p3.y },
      ];

      quads.push({
        points: [w0, w1, w2, w3],
        screenPoints,
        svgPoints: screenPoints.map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`).join(' '),
        depth: (p0.depth + p1.depth + p2.depth + p3.depth) / 4,
        zMid: zLevel,
        shade: 0.5,
        u: (x0 + x1) / 2,
        v: (y0 + y1) / 2,
      });
    }
  }
  return sortByDepth(quads);
}

// Interpolation through an exact grid crossing can connect the wrong branches.
// Use the factored equations at these two singular levels.
export function levelSegments(id: SurfacePresetId, c: number): ContourSegment[] {
  if (c === 0 && id === 'saddle')
    return [-1, 1].map((s) => ({ x1: -2.5, y1: -2.5 * s, x2: 2.5, y2: 2.5 * s }));
  if (c === 0 && id === 'egg-crate')
    return [
      { x1: 0, y1: -2.5, x2: 0, y2: 2.5 },
      ...[-1, 1].map((s) => ({ x1: -2.5, y1: (s * Math.PI) / 2, x2: 2.5, y2: (s * Math.PI) / 2 })),
    ];
  return extractContourSegments(
    (x, y) => evaluateSurface(id, x, y),
    c,
    [-2.5, 2.5],
    [-2.5, 2.5],
    72,
  );
}
