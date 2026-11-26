import { clamp, type ViewportBounds } from '../shared/plot';

export type FrustumPresetId = 'cone' | 'sphere' | 'parabola';

export interface FrustumPresetMeta {
  id: FrustumPresetId;
  label: string;
  formulaTex: string;
  domainMin: number;
  domainMax: number;
  defaultA: number;
  defaultB: number;
  viewport: ViewportBounds;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface FrustumBand {
  index: number; // 1-based
  x0: number;
  x1: number;
  r0: number;
  r1: number;
  rAvg: number;
  dx: number;
  dr: number;
  ds: number;
  frustumArea: number;
  cylinderArea: number;
}

export interface SurfaceAreaSummary {
  bands: FrustumBand[];
  frustumTotal: number;
  cylinderTotal: number;
  exactArea: number;
  frustumError: number;
  cylinderError: number;
}

export const FRUSTUM_PRESETS: FrustumPresetMeta[] = [
  {
    id: 'cone',
    label: 'Cone Frustum',
    formulaTex: String.raw`f(x) = 0.6x + 0.5`,
    domainMin: 0,
    domainMax: 3.2,
    defaultA: 0,
    defaultB: 3.0,
    viewport: { xMin: -0.45, xMax: 3.65, yMin: -2.9, yMax: 2.9 },
  },
  {
    id: 'sphere',
    label: 'Spherical Zone',
    formulaTex: String.raw`f(x) = \sqrt{4 - x^2}`,
    domainMin: -2.0,
    domainMax: 2.0,
    defaultA: -1.8,
    defaultB: 1.8,
    viewport: { xMin: -2.5, xMax: 2.5, yMin: -2.6, yMax: 2.6 },
  },
  {
    id: 'parabola',
    label: 'Paraboloid',
    formulaTex: String.raw`f(x) = 0.35x^2 + 0.4`,
    domainMin: 0,
    domainMax: 2.5,
    defaultA: 0,
    defaultB: 2.4,
    viewport: { xMin: -0.4, xMax: 2.9, yMin: -2.95, yMax: 2.95 },
  },
];

export function getFrustumPreset(id: FrustumPresetId): FrustumPresetMeta {
  return FRUSTUM_PRESETS.find((p) => p.id === id) ?? FRUSTUM_PRESETS[0];
}

/**
 * Evaluates radius f(x) >= 0 for the surface of revolution about the x-axis.
 */
export function evaluateFrustumRadius(preset: FrustumPresetId, x: number): number {
  switch (preset) {
    case 'cone':
      return Math.max(0, 0.6 * x + 0.5);
    case 'sphere':
      return Math.sqrt(Math.max(0, 4 - x * x));
    case 'parabola':
      return 0.35 * x * x + 0.4;
  }
}

/**
 * Evaluates f'(x) for the profile curve.
 */
export function evaluateFrustumDerivative(preset: FrustumPresetId, x: number): number {
  switch (preset) {
    case 'cone':
      return 0.6;
    case 'sphere': {
      const under = 4 - x * x;
      if (under <= 1e-12) return x >= 0 ? -Infinity : Infinity;
      return -x / Math.sqrt(under);
    }
    case 'parabola':
      return 0.7 * x;
  }
}

function simpsonSurfaceArea(preset: FrustumPresetId, a: number, b: number, steps = 400): number {
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (b - a) / n;
  let sum = 0;
  for (let i = 0; i <= n; i += 1) {
    const x = a + i * h;
    const r = evaluateFrustumRadius(preset, x);
    const rp = evaluateFrustumDerivative(preset, x);
    const integrand = 2 * Math.PI * r * Math.hypot(1, rp);
    const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += weight * integrand;
  }
  return (h / 3) * sum;
}

/**
 * Computes exact surface area S = \int_a^b 2\pi f(x)\sqrt{1 + (f'(x))^2}\,dx.
 */
export function computeExactSurfaceArea(preset: FrustumPresetId, a: number, b: number): number {
  if (b <= a) return 0;
  switch (preset) {
    case 'cone': {
      const slantFactor = Math.hypot(1, 0.6);
      const avgRadius = 0.5 * (evaluateFrustumRadius('cone', a) + evaluateFrustumRadius('cone', b));
      return 2 * Math.PI * avgRadius * (b - a) * slantFactor;
    }
    case 'sphere':
      // Archimedes' hat-box theorem: 2*pi*R*h with R = 2, h = b - a
      return 4 * Math.PI * (b - a);
    case 'parabola':
      return simpsonSurfaceArea(preset, a, b, 400);
  }
}

/**
 * Samples the top profile curve across [xMin, xMax].
 */
export function sampleFrustumProfile(
  preset: FrustumPresetId,
  xMin: number,
  xMax: number,
  samples = 220,
): Point2D[] {
  const meta = getFrustumPreset(preset);
  const lo = Math.max(xMin, meta.domainMin);
  const hi = Math.min(xMax, meta.domainMax);
  if (hi <= lo) return [];
  const pts: Point2D[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const x = lo + (i / samples) * (hi - lo);
    pts.push({ x, y: evaluateFrustumRadius(preset, x) });
  }
  return pts;
}

/**
 * Computes tapered frustum band areas vs flat cylinder ring areas.
 */
export function computeSurfaceAreaSummary(
  preset: FrustumPresetId,
  aInput: number,
  bInput: number,
  nInput: number,
): SurfaceAreaSummary {
  const meta = getFrustumPreset(preset);
  const n = Math.max(1, Math.round(nInput));
  const a = clamp(Math.min(aInput, bInput), meta.domainMin, meta.domainMax);
  const b = clamp(Math.max(aInput, bInput), meta.domainMin, meta.domainMax);
  const dx = (b - a) / n;

  const bands: FrustumBand[] = [];
  let frustumTotal = 0;
  let cylinderTotal = 0;

  for (let i = 0; i < n; i += 1) {
    const x0 = a + i * dx;
    const x1 = a + (i + 1) * dx;
    const r0 = evaluateFrustumRadius(preset, x0);
    const r1 = evaluateFrustumRadius(preset, x1);
    const rAvg = 0.5 * (r0 + r1);
    const dr = r1 - r0;
    const ds = Math.hypot(dx, dr);
    const frustumArea = 2 * Math.PI * rAvg * ds;
    const cylinderArea = 2 * Math.PI * rAvg * dx;

    bands.push({
      index: i + 1,
      x0,
      x1,
      r0,
      r1,
      rAvg,
      dx,
      dr,
      ds,
      frustumArea,
      cylinderArea,
    });
    frustumTotal += frustumArea;
    cylinderTotal += cylinderArea;
  }

  const exactArea = computeExactSurfaceArea(preset, a, b);

  return {
    bands,
    frustumTotal,
    cylinderTotal,
    exactArea,
    frustumError: Math.abs(exactArea - frustumTotal),
    cylinderError: Math.abs(exactArea - cylinderTotal),
  };
}
