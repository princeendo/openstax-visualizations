import { clamp, type ViewportBounds } from '../shared/plot';

export type CurvaturePresetId = 'parabola' | 'sine' | 'ellipse' | 'circle';

export interface CurvaturePreset {
  id: CurvaturePresetId;
  label: string;
  formulaTex: string;
  tMin: number;
  tMax: number;
  defaultT: number;
  isClosed: boolean;
}

export interface CurvatureEvaluation {
  t: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  ddx: number;
  ddy: number;
  speed: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
  signedKappa: number;
  kappa: number;
  radius: number;
  isInflection: boolean;
  center: { x: number; y: number } | null;
  arcLength: number;
}

/** Isotropic 16:11 viewport covering [-4.5, 4.5] x [-3.3, 3.3] without squashing circles. */
export const CURVATURE_VIEWPORT: ViewportBounds = {
  xMin: -4.8,
  xMax: 4.8,
  yMin: -3.3,
  yMax: 3.3,
};

export const MAX_RENDERED_RADIUS = 20;

export const CURVATURE_PRESETS: CurvaturePreset[] = [
  {
    id: 'parabola',
    label: 'Parabola',
    formulaTex: String.raw`y = 0.5x^2 - 1.5`,
    tMin: -3.0,
    tMax: 3.0,
    defaultT: 0.9,
    isClosed: false,
  },
  {
    id: 'sine',
    label: 'Sine Wave',
    formulaTex: String.raw`y = 1.6\sin(x)`,
    tMin: -4.2,
    tMax: 4.2,
    defaultT: 1.15,
    isClosed: false,
  },
  {
    id: 'ellipse',
    label: 'Ellipse',
    formulaTex: String.raw`\vec{r}(t) = \langle 3.0\cos t,\; 1.4\sin t \rangle`,
    tMin: 0,
    tMax: 2 * Math.PI,
    defaultT: 0.6,
    isClosed: true,
  },
  {
    id: 'circle',
    label: 'Circle',
    formulaTex: String.raw`\vec{r}(t) = \langle 2.2\cos t,\; 2.2\sin t \rangle`,
    tMin: 0,
    tMax: 2 * Math.PI,
    defaultT: 0.85,
    isClosed: true,
  },
];

export function getCurvaturePreset(id: CurvaturePresetId): CurvaturePreset {
  return CURVATURE_PRESETS.find((p) => p.id === id) ?? CURVATURE_PRESETS[0];
}

export function evaluateCurveKinematics(preset: CurvaturePresetId, t: number) {
  switch (preset) {
    case 'parabola':
      return {
        x: t,
        y: 0.5 * t * t - 1.5,
        dx: 1,
        dy: t,
        ddx: 0,
        ddy: 1,
      };
    case 'sine':
      return {
        x: t,
        y: 1.6 * Math.sin(t),
        dx: 1,
        dy: 1.6 * Math.cos(t),
        ddx: 0,
        ddy: -1.6 * Math.sin(t),
      };
    case 'ellipse':
      return {
        x: 3.0 * Math.cos(t),
        y: 1.4 * Math.sin(t),
        dx: -3.0 * Math.sin(t),
        dy: 1.4 * Math.cos(t),
        ddx: -3.0 * Math.cos(t),
        ddy: -1.4 * Math.sin(t),
      };
    case 'circle':
      return {
        x: 2.2 * Math.cos(t),
        y: 2.2 * Math.sin(t),
        dx: -2.2 * Math.sin(t),
        dy: 2.2 * Math.cos(t),
        ddx: -2.2 * Math.cos(t),
        ddy: -2.2 * Math.sin(t),
      };
  }
}

export function computeArcLength(
  preset: CurvaturePresetId,
  tStart: number,
  tEnd: number,
  steps = 64,
): number {
  if (Math.abs(tEnd - tStart) < 1e-10) return 0;
  const n = Math.max(2, steps % 2 === 0 ? steps : steps + 1);
  const dt = (tEnd - tStart) / n;
  let sum = 0;
  for (let i = 0; i <= n; i += 1) {
    const u = tStart + i * dt;
    const k = evaluateCurveKinematics(preset, u);
    const speed = Math.hypot(k.dx, k.dy);
    const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += w * speed;
  }
  return (sum * dt) / 3;
}

export function evaluateCurvature(preset: CurvaturePresetId, rawT: number): CurvatureEvaluation {
  const meta = getCurvaturePreset(preset);
  const t = clamp(rawT, meta.tMin, meta.tMax);
  const k = evaluateCurveKinematics(preset, t);
  const speed = Math.hypot(k.dx, k.dy);
  const tx = speed > 1e-9 ? k.dx / speed : 1;
  const ty = speed > 1e-9 ? k.dy / speed : 0;

  const cross = k.dx * k.ddy - k.dy * k.ddx;
  const signedKappa = speed > 1e-9 ? cross / (speed * speed * speed) : 0;
  const kappa = Math.abs(signedKappa);

  // Inward principal normal pointing toward center of curvature
  const sign = signedKappa >= 0 ? 1 : -1;
  const nx = -sign * ty;
  const ny = sign * tx;

  const isInflection = kappa < 1e-12;
  const radius = !isInflection ? 1 / kappa : Infinity;
  const center =
    !isInflection && radius <= MAX_RENDERED_RADIUS
      ? { x: k.x + radius * nx, y: k.y + radius * ny }
      : null;

  const arcLength = computeArcLength(preset, meta.tMin, t);

  return {
    t,
    x: k.x,
    y: k.y,
    dx: k.dx,
    dy: k.dy,
    ddx: k.ddx,
    ddy: k.ddy,
    speed,
    tx,
    ty,
    nx,
    ny,
    signedKappa,
    kappa,
    radius,
    isInflection,
    center,
    arcLength,
  };
}

export function sampleCurvatureCurve(
  preset: CurvaturePresetId,
  tStart: number,
  tEnd: number,
  steps = 220,
): Array<{ x: number; y: number }> {
  const safeSteps = Math.max(2, Math.floor(steps));
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= safeSteps; i += 1) {
    const t = tStart + ((tEnd - tStart) * i) / safeSteps;
    const k = evaluateCurveKinematics(preset, t);
    out.push({ x: k.x, y: k.y });
  }
  return out;
}

export function findNearestCurvatureT(
  preset: CurvaturePresetId,
  wx: number,
  wy: number,
  currentT: number,
): number {
  const meta = getCurvaturePreset(preset);
  if (preset === 'parabola' || preset === 'sine') {
    return clamp(wx, meta.tMin, meta.tMax);
  }

  // For closed curves, do a global scan + local refinement to avoid branch jumps
  const coarseSteps = 160;
  let bestT = currentT;
  let bestDist2 = Infinity;

  for (let i = 0; i <= coarseSteps; i += 1) {
    const candT = meta.tMin + ((meta.tMax - meta.tMin) * i) / coarseSteps;
    const pt = evaluateCurveKinematics(preset, candT);
    const d2 = (pt.x - wx) ** 2 + (pt.y - wy) ** 2;
    if (d2 < bestDist2) {
      bestDist2 = d2;
      bestT = candT;
    }
  }

  const step = (meta.tMax - meta.tMin) / coarseSteps;
  const localMin = Math.max(meta.tMin, bestT - step);
  const localMax = Math.min(meta.tMax, bestT + step);
  for (let i = 0; i <= 24; i += 1) {
    const candT = localMin + ((localMax - localMin) * i) / 24;
    const pt = evaluateCurveKinematics(preset, candT);
    const d2 = (pt.x - wx) ** 2 + (pt.y - wy) ** 2;
    if (d2 < bestDist2) {
      bestDist2 = d2;
      bestT = candT;
    }
  }

  return bestT;
}

// Every preset has speed >= 1, so length bounds the parameter increment.
// Closed curves can continue through the seam without clamping the endpoint.
export function measureTurn(id: CurvaturePresetId, t: number, length: number) {
  let lo = t,
    hi = t + length;
  for (let i = 0; i < 36; i++) {
    const mid = (lo + hi) / 2;
    if (computeArcLength(id, t, mid) < length) lo = mid;
    else hi = mid;
  }
  const start = evaluateCurveKinematics(id, t),
    end = evaluateCurveKinematics(id, hi);
  const angle = Math.atan2(
    start.dx * end.dy - start.dy * end.dx,
    start.dx * end.dx + start.dy * end.dy,
  );
  return { endT: hi, end, angle, rate: Math.abs(angle) / length };
}
