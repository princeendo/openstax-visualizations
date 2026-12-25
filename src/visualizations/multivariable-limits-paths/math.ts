import { clamp } from '../shared/plot';
import {
  sampleParametricSurface,
  type Camera3D,
  type SurfaceQuad,
  type Vec3,
} from '../shared/projection3d';

export type LimitPresetId = 'xy-over-r2' | 'x2y-over-x4y2' | 'true-zero';
export type ApproachPathType = 'ray' | 'parabola';

export interface LimitPresetMeta {
  id: LimitPresetId;
  label: string;
  formulaTex: string;
  zRange1D: [number, number];
  zRange3D: [number, number];
  zVisualScale: number;
  trueLimitExists: boolean;
  trueLimitValue: number | null;
  note: string;
}

export interface ApproachSample {
  r: number;
  x: number;
  y: number;
  z: number;
}

export const LIMIT_PRESETS: LimitPresetMeta[] = [
  {
    id: 'xy-over-r2',
    label: 'xy / (x² + y²)',
    formulaTex: String.raw`f(x, y) = \frac{xy}{x^2 + y^2}`,
    zRange1D: [-0.7, 0.7],
    zRange3D: [-1.5, 1.5],
    zVisualScale: 2.3,
    trueLimitExists: false,
    trueLimitValue: null,
    note: 'Along each straight ray y = mx, f(x, mx) stays constant at m/(1 + m²). Rotating m immediately yields different limits, so the 2D limit does not exist.',
  },
  {
    id: 'x2y-over-x4y2',
    label: 'x²y / (x⁴ + y²)',
    formulaTex: String.raw`f(x, y) = \frac{x^2 y}{x^4 + y^2}`,
    zRange1D: [-0.7, 0.7],
    zRange3D: [-1.5, 1.5],
    zVisualScale: 2.3,
    trueLimitExists: false,
    trueLimitValue: null,
    note: 'Trap! Every straight line y = mx approaches 0, fooling line tests. Switch to Parabola y = kx² to ride the hidden ridge to k/(1 + k²) ≠ 0.',
  },
  {
    id: 'true-zero',
    label: '3x²y / (x² + y²)',
    formulaTex: String.raw`f(x, y) = \frac{3x^2 y}{x^2 + y^2}`,
    zRange1D: [-2.2, 2.2],
    zRange3D: [-1.8, 1.8],
    zVisualScale: 0.75,
    trueLimitExists: true,
    trueLimitValue: 0,
    note: 'Because |3x²y/(x² + y²)| ≤ 3|y| ≤ 3√(x² + y²), the Squeeze Theorem forces every ray, parabola, and curve into 0.',
  },
];

export function getLimitPreset(id: LimitPresetId): LimitPresetMeta {
  return LIMIT_PRESETS.find((p) => p.id === id) ?? LIMIT_PRESETS[0];
}

export function evaluateLimitSurface(id: LimitPresetId, x: number, y: number): number {
  const r2 = x * x + y * y;
  if (r2 < 1e-12) return NaN;

  switch (id) {
    case 'xy-over-r2':
      return (x * y) / r2;
    case 'x2y-over-x4y2': {
      const denom = x * x * x * x + y * y;
      if (denom < 1e-14) return NaN;
      return (x * x * y) / denom;
    }
    case 'true-zero':
      return (3 * x * x * y) / r2;
  }
}

export function evaluateApproachPoint(
  pathType: ApproachPathType,
  param: number,
  r: number,
): { x: number; y: number } {
  if (pathType === 'ray') {
    const invNorm = 1 / Math.hypot(1, param);
    return {
      x: r * invNorm,
      y: param * r * invNorm,
    };
  }
  return {
    x: r,
    y: param * r * r,
  };
}

export function computePathLimit(
  id: LimitPresetId,
  pathType: ApproachPathType,
  param: number,
): number {
  switch (id) {
    case 'xy-over-r2':
      return pathType === 'ray' ? param / (1 + param * param) : 0;
    case 'x2y-over-x4y2':
      return pathType === 'parabola' ? param / (1 + param * param) : 0;
    case 'true-zero':
      return 0;
  }
}

export function sampleApproachBranches(
  id: LimitPresetId,
  pathType: ApproachPathType,
  param: number,
  rMax = 1.5,
  stepsPerSide = 60,
): { left: ApproachSample[]; right: ApproachSample[] } {
  const eps = 0.012;
  const left: ApproachSample[] = [];
  const right: ApproachSample[] = [];

  for (let i = 0; i <= stepsPerSide; i += 1) {
    const t = i / stepsPerSide;
    const rLeft = -rMax + t * (rMax - eps);
    const ptL = evaluateApproachPoint(pathType, param, rLeft);
    left.push({
      r: rLeft,
      x: ptL.x,
      y: ptL.y,
      z: evaluateLimitSurface(id, ptL.x, ptL.y),
    });

    const rRight = eps + t * (rMax - eps);
    const ptR = evaluateApproachPoint(pathType, param, rRight);
    right.push({
      r: rRight,
      x: ptR.x,
      y: ptR.y,
      z: evaluateLimitSurface(id, ptR.x, ptR.y),
    });
  }

  return { left, right };
}

export function buildLiftedPath3D(
  samples: ReadonlyArray<ApproachSample>,
  zVisualScale: number,
  maxRadius = 1.85,
): Vec3[] {
  return samples
    .filter((s) => Number.isFinite(s.z) && Math.hypot(s.x, s.y) <= maxRadius)
    .map((s) => ({
      x: s.x,
      y: s.y,
      z: s.z * zVisualScale,
    }));
}

export function sampleLimitPolarMesh(
  id: LimitPresetId,
  camera: Camera3D,
  rMin = 0.08,
  rMax = 1.85,
): SurfaceQuad[] {
  const meta = getLimitPreset(id);
  return sampleParametricSurface(
    (r, theta) => {
      const x = r * Math.cos(theta);
      const y = r * Math.sin(theta);
      const z = evaluateLimitSurface(id, x, y);
      if (!Number.isFinite(z)) return null;
      return { x, y, z: z * meta.zVisualScale };
    },
    [rMin, rMax],
    [0, Math.PI * 2],
    16,
    40,
    camera,
  );
}

export function paramFromDiskCoords(pathType: ApproachPathType, wx: number, wy: number): number {
  if (pathType === 'ray') {
    const safeX = Math.abs(wx) < 0.08 ? (wx >= 0 ? 0.08 : -0.08) : wx;
    return clamp(Math.round((wy / safeX) * 20) / 20, -3, 3);
  }
  const safeX2 = Math.max(0.06, wx * wx);
  return clamp(Math.round((wy / safeX2) * 20) / 20, -2.5, 2.5);
}

/** Invert r² = x² + k²x⁴ without cancellation, including k = 0. */
export function onCircle(path: ApproachPathType, k: number, r: number) {
  if (path === 'ray') return evaluateApproachPoint(path, k, r);
  const x = r * Math.sqrt(2 / (1 + Math.sqrt(1 + 4 * k * k * r * r)));
  return evaluateApproachPoint(path, k, x);
}

export function diskBound(radius: number, epsilon: number) {
  const bound = 3 * radius;
  // Slider steps are hundredths. Equality does not meet the strict test.
  return { bound, inside: bound < epsilon - 1e-12 };
}
