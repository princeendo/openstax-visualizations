import { clamp, type ViewportBounds } from '../shared/plot';

export interface Vec2 {
  x: number;
  y: number;
}

export type ConservativePresetId = 'saddle-grad' | 'radial-gravity' | 'nonconservative-vortex';

export interface ConservativePresetMeta {
  id: ConservativePresetId;
  label: string;
  isConservative: boolean;
  fieldTex: string;
  potentialTex: string | null;
  description: string;
}

export interface ContourSegment {
  a: Vec2;
  b: Vec2;
  level: number;
}

export interface CompetingPathsAnalysis {
  workC1: number;
  workC2: number;
  loopCirculation: number; // W(C1) - W(C2) = W(C1 - C2)
  potentialDiff: number | null; // phi(B) - phi(A) if conservative
  phiA: number | null;
  phiB: number | null;
  signedLoopArea: number;
  c1Points: Vec2[];
  c2Points: Vec2[];
}

export const CONSERVATIVE_BOUNDS: ViewportBounds = {
  xMin: -3.2,
  xMax: 3.2,
  yMin: -3.0,
  yMax: 3.0,
};

export const CONSERVATIVE_PRESETS: ConservativePresetMeta[] = [
  {
    id: 'saddle-grad',
    label: 'Conservative: ∇(½(x²−y²)+0.6x)',
    isConservative: true,
    fieldTex: String.raw`\vec{F}=\nabla\phi=\langle x+0.6,\,-y\rangle`,
    potentialTex: String.raw`\phi(x,y)=\tfrac{1}{2}(x^2-y^2)+0.6x`,
    description:
      'Conservative field: F = ∇φ everywhere. Any detour along C1 or C2 gives the exact same work φ(B) − φ(A), so loop circulation W(C1 − C2) = 0.',
  },
  {
    id: 'radial-gravity',
    label: 'Conservative Radial Gravity',
    isConservative: true,
    fieldTex: String.raw`\vec{F}=\nabla\!\left(e^{-0.3(x^2+y^2)}\right)`,
    potentialTex: String.raw`\phi(x,y)=e^{-0.3(x^2+y^2)}`,
    description:
      'Radial potential well: climbing or descending between contour rings φ(A) and φ(B) always produces W = φ(B) − φ(A) regardless of route.',
  },
  {
    id: 'nonconservative-vortex',
    label: 'NON-Conservative Vortex',
    isConservative: false,
    fieldTex: String.raw`\vec{F}=\langle -y+0.4x,\,x\rangle`,
    potentialTex: null,
    description:
      'Non-conservative swirl (curl = 2 ≠ 0): no potential φ exists! Pulling C1 and C2 farther apart creates a non-zero closed-loop circulation W(C1) − W(C2).',
  },
];

export function getConservativePreset(id: ConservativePresetId): ConservativePresetMeta {
  return CONSERVATIVE_PRESETS.find((p) => p.id === id) ?? CONSERVATIVE_PRESETS[0];
}

export function evalPotential(presetId: ConservativePresetId, x: number, y: number): number | null {
  switch (presetId) {
    case 'saddle-grad':
      return 0.5 * (x * x - y * y) + 0.6 * x;
    case 'radial-gravity':
      return Math.exp(-0.3 * (x * x + y * y));
    case 'nonconservative-vortex':
      return null;
  }
}

export function evalConservativeField(presetId: ConservativePresetId, x: number, y: number): Vec2 {
  switch (presetId) {
    case 'saddle-grad':
      return { x: x + 0.6, y: -y };
    case 'radial-gravity': {
      const phi = Math.exp(-0.3 * (x * x + y * y));
      return { x: -0.6 * x * phi, y: -0.6 * y * phi };
    }
    case 'nonconservative-vortex':
      return { x: -y + 0.4 * x, y: x };
  }
}

export function clampConservativePoint(
  pt: Vec2,
  bounds: ViewportBounds = CONSERVATIVE_BOUNDS,
): Vec2 {
  return {
    x: clamp(pt.x, bounds.xMin + 0.2, bounds.xMax - 0.2),
    y: clamp(pt.y, bounds.yMin + 0.2, bounds.yMax - 0.2),
  };
}

export function evalQuadraticThroughMid(
  a: Vec2,
  m: Vec2,
  b: Vec2,
  t: number,
): { pos: Vec2; deriv: Vec2 } {
  const s = clamp(t, 0, 1);
  const p1 = {
    x: 2 * m.x - 0.5 * (a.x + b.x),
    y: 2 * m.y - 0.5 * (a.y + b.y),
  };
  const oms = 1 - s;
  return {
    pos: {
      x: oms * oms * a.x + 2 * oms * s * p1.x + s * s * b.x,
      y: oms * oms * a.y + 2 * oms * s * p1.y + s * s * b.y,
    },
    deriv: {
      x: 2 * oms * (p1.x - a.x) + 2 * s * (b.x - p1.x),
      y: 2 * oms * (p1.y - a.y) + 2 * s * (b.y - p1.y),
    },
  };
}

// 4-point Gauss-Legendre nodes and weights on [-1, 1]
const GL4_NODES = [
  -0.8611363115940526, -0.3399810435848563, 0.3399810435848563, 0.8611363115940526,
];
const GL4_WEIGHTS = [
  0.3478548451374538, 0.6521451548625461, 0.6521451548625461, 0.3478548451374538,
];

/**
 * Integrates work W = ∫_C F · dr along the quadratic curve A -> M -> B using 24x4 Gauss-Legendre points.
 */
export function integratePathWork(
  presetId: ConservativePresetId,
  a: Vec2,
  m: Vec2,
  b: Vec2,
  subintervals = 24,
): number {
  const n = Math.max(4, Math.floor(subintervals));
  const h = 1 / n;
  let total = 0;

  for (let i = 0; i < n; i += 1) {
    const mid = (i + 0.5) * h;
    const half = 0.5 * h;
    for (let k = 0; k < 4; k += 1) {
      const t = mid + half * GL4_NODES[k];
      const w = half * GL4_WEIGHTS[k];
      const { pos, deriv } = evalQuadraticThroughMid(a, m, b, t);
      const f = evalConservativeField(presetId, pos.x, pos.y);
      total += w * (f.x * deriv.x + f.y * deriv.y);
    }
  }

  return total;
}

/**
 * Computes signed area of closed loop C1 - C2 via Green's theorem: 0.5 ∮ (x dy - y dx).
 * Positive when C1 - C2 is traversed counterclockwise.
 */
export function computeSignedLoopArea(
  a: Vec2,
  m1: Vec2,
  m2: Vec2,
  b: Vec2,
  subintervals = 24,
): number {
  const n = Math.max(4, Math.floor(subintervals));
  const h = 1 / n;
  let integral = 0;

  for (let i = 0; i < n; i += 1) {
    const mid = (i + 0.5) * h;
    const half = 0.5 * h;
    for (let k = 0; k < 4; k += 1) {
      const t = mid + half * GL4_NODES[k];
      const w = half * GL4_WEIGHTS[k];
      const c1 = evalQuadraticThroughMid(a, m1, b, t);
      const c2 = evalQuadraticThroughMid(a, m2, b, t);
      integral += w * (c1.pos.x * c1.deriv.y - c1.pos.y * c1.deriv.x);
      // Subtract C2 (reverse traversal B -> A)
      integral -= w * (c2.pos.x * c2.deriv.y - c2.pos.y * c2.deriv.x);
    }
  }

  return 0.5 * integral;
}

export function sampleCurvePolyline(a: Vec2, m: Vec2, b: Vec2, steps = 44): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i += 1) {
    pts.push(evalQuadraticThroughMid(a, m, b, i / steps).pos);
  }
  return pts;
}

export function analyzeCompetingPaths(
  presetId: ConservativePresetId,
  a: Vec2,
  m1: Vec2,
  m2: Vec2,
  b: Vec2,
): CompetingPathsAnalysis {
  const workC1 = integratePathWork(presetId, a, m1, b);
  const workC2 = integratePathWork(presetId, a, m2, b);
  const loopCirculation = workC1 - workC2;
  const phiA = evalPotential(presetId, a.x, a.y);
  const phiB = evalPotential(presetId, b.x, b.y);
  const potentialDiff = phiA !== null && phiB !== null ? phiB - phiA : null;
  const signedLoopArea = computeSignedLoopArea(a, m1, m2, b);

  return {
    workC1,
    workC2,
    loopCirculation,
    potentialDiff,
    phiA,
    phiB,
    signedLoopArea,
    c1Points: sampleCurvePolyline(a, m1, b),
    c2Points: sampleCurvePolyline(a, m2, b),
  };
}

function interpolateZero(p1: Vec2, p2: Vec2, v1: number, v2: number): Vec2 | null {
  const dv = v2 - v1;
  if (Math.abs(dv) < 1e-12) return null;
  const t = clamp(-v1 / dv, 0, 1);
  return {
    x: p1.x + (p2.x - p1.x) * t,
    y: p1.y + (p2.y - p1.y) * t,
  };
}

/**
 * Extracts potential level-curve segments phi(x, y) = level for conservative presets.
 */
export function buildPotentialContours(
  presetId: ConservativePresetId,
  levels?: number[],
  bounds: ViewportBounds = CONSERVATIVE_BOUNDS,
  nx = 48,
  ny = 44,
): ContourSegment[] {
  if (presetId === 'nonconservative-vortex') {
    return [];
  }

  const defaultLevels =
    presetId === 'saddle-grad'
      ? [-3.5, -2.2, -1.2, -0.45, 0.0, 0.45, 1.2, 2.2, 3.5]
      : [0.1, 0.22, 0.38, 0.55, 0.72, 0.88];
  const targetLevels = levels ?? defaultLevels;

  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= nx; i += 1) {
    xs.push(bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / nx);
  }
  for (let j = 0; j <= ny; j += 1) {
    ys.push(bounds.yMin + ((bounds.yMax - bounds.yMin) * j) / ny);
  }

  const values: number[][] = [];
  for (let i = 0; i <= nx; i += 1) {
    const col: number[] = [];
    for (let j = 0; j <= ny; j += 1) {
      col.push(evalPotential(presetId, xs[i], ys[j]) ?? 0);
    }
    values.push(col);
  }

  const segments: ContourSegment[] = [];
  for (const level of targetLevels) {
    for (let i = 0; i < nx; i += 1) {
      for (let j = 0; j < ny; j += 1) {
        const pBL = { x: xs[i], y: ys[j] };
        const pBR = { x: xs[i + 1], y: ys[j] };
        const pTR = { x: xs[i + 1], y: ys[j + 1] };
        const pTL = { x: xs[i], y: ys[j + 1] };

        const vBL = values[i][j] - level;
        const vBR = values[i + 1][j] - level;
        const vTR = values[i + 1][j + 1] - level;
        const vTL = values[i][j + 1] - level;

        const crossings: Vec2[] = [];
        if (vBL < 0 !== vBR < 0) {
          const pt = interpolateZero(pBL, pBR, vBL, vBR);
          if (pt) crossings.push(pt);
        }
        if (vBR < 0 !== vTR < 0) {
          const pt = interpolateZero(pBR, pTR, vBR, vTR);
          if (pt) crossings.push(pt);
        }
        if (vTR < 0 !== vTL < 0) {
          const pt = interpolateZero(pTR, pTL, vTR, vTL);
          if (pt) crossings.push(pt);
        }
        if (vTL < 0 !== vBL < 0) {
          const pt = interpolateZero(pTL, pBL, vTL, vBL);
          if (pt) crossings.push(pt);
        }

        if (crossings.length === 2) {
          segments.push({ a: crossings[0], b: crossings[1], level });
        } else if (crossings.length === 4) {
          segments.push({ a: crossings[0], b: crossings[1], level });
          segments.push({ a: crossings[2], b: crossings[3], level });
        }
      }
    }
  }

  return segments;
}

export function angularField(x: number, y: number): Vec2 | null {
  const d = x * x + y * y;
  return d === 0 ? null : { x: -y / d, y: x / d };
}

// Two unit semicircles from (-1,h) to (1,h). F·dr is dθ, so the
// lower arc picks up an extra turn only when the origin is inside.
export function puncturedLoop(height: number) {
  const h = clamp(height, 0, 2);
  const arc = (sign: number) =>
    Array.from({ length: 65 }, (_, k) => {
      const t = (k * Math.PI) / 64;
      return { x: -Math.cos(t), y: h + sign * Math.sin(t) };
    });
  const workC1 = 2 * Math.atan(h) - Math.PI;
  const workC2 = h === 1 ? null : h < 1 ? workC1 + 2 * Math.PI : workC1;
  return {
    c1Points: arc(1),
    c2Points: arc(-1),
    workC1,
    workC2,
    loopCirculation: workC2 === null ? null : workC1 - workC2,
  };
}
