import { clamp, type ViewportBounds } from '../shared/plot';

export interface Vec2 {
  x: number;
  y: number;
}

export type WorkFieldPresetId = 'constant' | 'vortex' | 'radial';

export interface WorkFieldPresetMeta {
  id: WorkFieldPresetId;
  label: string;
  formulaTex: string;
  description: string;
}

export interface PathSampleSegment {
  index: number;
  t0: number;
  t1: number;
  p0: Vec2;
  p1: Vec2;
  mid: Vec2;
  tangent: Vec2;
  force: Vec2;
  fDotT: number;
  deltaWork: number;
  deltaMass: number;
}

export interface ParticleState {
  t: number;
  pos: Vec2;
  tangent: Vec2;
  force: Vec2;
  fDotT: number;
  projForce: Vec2;
  cumulativeWork: number;
  cumulativeMass: number;
}

export interface WorkIntegralSummary {
  totalWork: number;
  totalMass: number;
  positiveWork: number;
  negativeWork: number;
  arcLength: number;
  maxAbsFDotT: number;
  segments: PathSampleSegment[];
  particle: ParticleState;
}

export const WORK_VIEWPORT_BOUNDS: ViewportBounds = {
  xMin: -3.4,
  xMax: 3.4,
  yMin: -3.0,
  yMax: 3.0,
};

export const WORK_FIELD_PRESETS: WorkFieldPresetMeta[] = [
  {
    id: 'constant',
    label: 'Constant Wind ⟨1.2, 0.5⟩',
    formulaTex: String.raw`\vec{F}(x,y)=\langle 1.2,\,0.5\rangle`,
    description:
      'Uniform force field: work depends only on displacement (B − A) and vanishes whenever motion is perpendicular to ⟨1.2, 0.5⟩.',
  },
  {
    id: 'vortex',
    label: 'Counterclockwise Vortex ⟨−y, x⟩',
    formulaTex: String.raw`\vec{F}(x,y)=\langle -y,\,x\rangle`,
    description:
      'Rotational swirl: moving counterclockwise around the origin rides a strong tailwind (W > 0), while clockwise motion fights a headwind (W < 0).',
  },
  {
    id: 'radial',
    label: 'Radial Repulsion ⟨x, y⟩ / 2',
    formulaTex: String.raw`\vec{F}(x,y)=\tfrac{1}{2}\langle x,\,y\rangle`,
    description:
      'Outward push from the origin: moving outward increases work, moving inward does negative work, and circular arcs centered at (0, 0) do zero work.',
  },
];

export function getWorkFieldPreset(id: WorkFieldPresetId): WorkFieldPresetMeta {
  return WORK_FIELD_PRESETS.find((preset) => preset.id === id) ?? WORK_FIELD_PRESETS[0];
}

export function evalWorkField(presetId: WorkFieldPresetId, x: number, y: number): Vec2 {
  switch (presetId) {
    case 'constant':
      return { x: 1.2, y: 0.5 };
    case 'vortex':
      return { x: -y, y: x };
    case 'radial':
      return { x: 0.5 * x, y: 0.5 * y };
  }
}

export function clampHandlePoint(pt: Vec2, bounds: ViewportBounds = WORK_VIEWPORT_BOUNDS): Vec2 {
  return {
    x: clamp(pt.x, bounds.xMin + 0.2, bounds.xMax - 0.2),
    y: clamp(pt.y, bounds.yMin + 0.2, bounds.yMax - 0.2),
  };
}

/**
 * Given start A, curve midpoint M = r(0.5), and end B, computes the quadratic Bezier control point P1
 * such that B(0.5) = M.
 */
export function midpointToControlPoint(a: Vec2, m: Vec2, b: Vec2): Vec2 {
  return {
    x: 2 * m.x - 0.5 * (a.x + b.x),
    y: 2 * m.y - 0.5 * (a.y + b.y),
  };
}

/**
 * Evaluates the oriented curve position r(t) and velocity dr/dt for t in [0, 1].
 * When `reversed` is true, parameterizes from B to A along the same geometric trace.
 */
export function evalOrientedBezier(
  a: Vec2,
  m: Vec2,
  b: Vec2,
  t: number,
  reversed = false,
): { pos: Vec2; deriv: Vec2 } {
  const s = reversed ? 1 - clamp(t, 0, 1) : clamp(t, 0, 1);
  const p1 = midpointToControlPoint(a, m, b);
  const oneMinusS = 1 - s;

  const pos: Vec2 = {
    x: oneMinusS * oneMinusS * a.x + 2 * oneMinusS * s * p1.x + s * s * b.x,
    y: oneMinusS * oneMinusS * a.y + 2 * oneMinusS * s * p1.y + s * s * b.y,
  };

  const rawDeriv: Vec2 = {
    x: 2 * oneMinusS * (p1.x - a.x) + 2 * s * (b.x - p1.x),
    y: 2 * oneMinusS * (p1.y - a.y) + 2 * s * (b.y - p1.y),
  };

  const sign = reversed ? -1 : 1;
  return {
    pos,
    deriv: { x: sign * rawDeriv.x, y: sign * rawDeriv.y },
  };
}

export const density = (p: Vec2) => 1 + p.x / 5;

// 4-point Gauss-Legendre nodes and weights on [-1, 1]
const GL4_NODES = [
  -0.8611363115940526, -0.3399810435848563, 0.3399810435848563, 0.8611363115940526,
];
const GL4_WEIGHTS = [
  0.3478548451374538, 0.6521451548625461, 0.6521451548625461, 0.3478548451374538,
];

/**
 * Integrates F(r(u)) · r'(u) over u in [u0, u1] using composite 4-point Gauss-Legendre quadrature.
 */
export function integrateWorkInterval(
  presetId: WorkFieldPresetId,
  a: Vec2,
  m: Vec2,
  b: Vec2,
  u0: number,
  u1: number,
  reversed = false,
  subintervals = 4,
): { work: number; mass: number; length: number } {
  if (Math.abs(u1 - u0) < 1e-12) {
    return { work: 0, mass: 0, length: 0 };
  }
  const n = Math.max(1, Math.floor(subintervals));
  const h = (u1 - u0) / n;
  let work = 0;
  let length = 0,
    mass = 0;

  for (let i = 0; i < n; i += 1) {
    const left = u0 + i * h;
    const mid = left + 0.5 * h;
    const half = 0.5 * h;
    for (let k = 0; k < 4; k += 1) {
      const u = mid + half * GL4_NODES[k];
      const w = half * GL4_WEIGHTS[k];
      const { pos, deriv } = evalOrientedBezier(a, m, b, u, reversed);
      const force = evalWorkField(presetId, pos.x, pos.y);
      work += w * (force.x * deriv.x + force.y * deriv.y);
      const ds = w * Math.hypot(deriv.x, deriv.y);
      length += ds;
      mass += density(pos) * ds;
    }
  }

  return { work, length, mass };
}

/**
 * Samples the curve into `segmentCount` (default 36) segments colored by F · T
 * and evaluates the full particle state at `tParticle`.
 */
export function computeWorkIntegralSummary(
  presetId: WorkFieldPresetId,
  a: Vec2,
  m: Vec2,
  b: Vec2,
  tParticle: number,
  reversed = false,
  segmentCount = 36,
): WorkIntegralSummary {
  const safeCount = Math.max(8, Math.floor(segmentCount));
  const segments: PathSampleSegment[] = [];
  let totalWork = 0,
    totalMass = 0;
  let positiveWork = 0;
  let negativeWork = 0;
  let arcLength = 0;
  let maxAbsFDotT = 0.1;

  for (let i = 0; i < safeCount; i += 1) {
    const t0 = i / safeCount;
    const t1 = (i + 1) / safeCount;
    const tMid = 0.5 * (t0 + t1);
    const p0 = evalOrientedBezier(a, m, b, t0, reversed).pos;
    const p1 = evalOrientedBezier(a, m, b, t1, reversed).pos;
    const midSample = evalOrientedBezier(a, m, b, tMid, reversed);
    const speed = Math.hypot(midSample.deriv.x, midSample.deriv.y);
    const tangent: Vec2 =
      speed > 1e-8
        ? { x: midSample.deriv.x / speed, y: midSample.deriv.y / speed }
        : { x: 0, y: 0 };
    const force = evalWorkField(presetId, midSample.pos.x, midSample.pos.y);
    const fDotT = force.x * tangent.x + force.y * tangent.y;
    const {
      work: deltaWork,
      mass: deltaMass,
      length: segLen,
    } = integrateWorkInterval(presetId, a, m, b, t0, t1, reversed, 2);

    totalWork += deltaWork;
    totalMass += deltaMass;
    arcLength += segLen;
    if (deltaWork >= 0) {
      positiveWork += deltaWork;
    } else {
      negativeWork += deltaWork;
    }
    if (Math.abs(fDotT) > maxAbsFDotT) {
      maxAbsFDotT = Math.abs(fDotT);
    }

    segments.push({
      index: i,
      t0,
      t1,
      p0,
      p1,
      mid: midSample.pos,
      tangent,
      force,
      fDotT,
      deltaWork,
      deltaMass,
    });
  }

  const clampedT = clamp(tParticle, 0, 1);
  const pEval = evalOrientedBezier(a, m, b, clampedT, reversed);
  const pSpeed = Math.hypot(pEval.deriv.x, pEval.deriv.y);
  const pTangent: Vec2 =
    pSpeed > 1e-8 ? { x: pEval.deriv.x / pSpeed, y: pEval.deriv.y / pSpeed } : { x: 0, y: 0 };
  const pForce = evalWorkField(presetId, pEval.pos.x, pEval.pos.y);
  const pFDotT = pForce.x * pTangent.x + pForce.y * pTangent.y;
  const pProjForce: Vec2 = {
    x: pFDotT * pTangent.x,
    y: pFDotT * pTangent.y,
  };
  const { work: cumulativeWork, mass: cumulativeMass } = integrateWorkInterval(
    presetId,
    a,
    m,
    b,
    0,
    clampedT,
    reversed,
    safeCount * 2,
  );

  return {
    totalWork,
    totalMass,
    positiveWork,
    negativeWork,
    arcLength,
    maxAbsFDotT,
    segments,
    particle: {
      t: clampedT,
      pos: pEval.pos,
      tangent: pTangent,
      force: pForce,
      fDotT: pFDotT,
      projForce: pProjForce,
      cumulativeWork,
      cumulativeMass,
    },
  };
}
