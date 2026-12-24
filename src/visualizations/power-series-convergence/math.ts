import type { ViewportBounds } from '../shared/plot';

export type PowerSeriesPresetId = 'geometric' | 'ln-series' | 'exp-entire';

export type ConvergenceRegionStatus =
  | 'converges-interior'
  | 'converges-endpoint'
  | 'diverges-endpoint'
  | 'diverges-outside';

export interface PowerSeriesPresetMeta {
  id: PowerSeriesPresetId;
  label: string;
  seriesTex: string;
  targetTex: string;
  intervalTex: string;
  radiusLabel: string;
  radius: number;
  leftClosed: boolean;
  rightClosed: boolean;
  description: string;
}

export interface PowerSeriesEval {
  partialSum: number;
  lastTerm: number;
  exact: number;
  absError: number;
  status: ConvergenceRegionStatus;
}

export const POWER_SERIES_VIEWPORT: ViewportBounds = {
  xMin: -2.6,
  xMax: 2.6,
  yMin: -2.5,
  yMax: 4.0,
};

export const MAX_POWER_N = 24;

export const POWER_SERIES_PRESETS: PowerSeriesPresetMeta[] = [
  {
    id: 'geometric',
    label: '1 / (1 − x)',
    seriesTex: String.raw`\sum_{n=0}^{N} x^n`,
    targetTex: String.raw`f(x) = \frac{1}{1 - x}`,
    intervalTex: String.raw`(-1,\; 1),\; R = 1`,
    radiusLabel: 'R = 1',
    radius: 1,
    leftClosed: false,
    rightClosed: false,
    description: 'Converges strictly inside (-1, 1) and diverges at both endpoints x = ±1.',
  },
  {
    id: 'ln-series',
    label: 'ln(1 + x)',
    seriesTex: String.raw`\sum_{n=1}^{N} (-1)^{n-1}\frac{x^n}{n}`,
    targetTex: String.raw`f(x) = \ln(1 + x)`,
    intervalTex: String.raw`(-1,\; 1],\; R = 1`,
    radiusLabel: 'R = 1',
    radius: 1,
    leftClosed: false,
    rightClosed: true,
    description:
      'Half-open interval (-1, 1]: converges at x = +1 (ln 2) but diverges at x = -1 (-∞).',
  },
  {
    id: 'exp-entire',
    label: 'eˣ (R = ∞)',
    seriesTex: String.raw`\sum_{n=0}^{N} \frac{x^n}{n!}`,
    targetTex: String.raw`f(x) = e^x`,
    intervalTex: String.raw`(-\infty,\; \infty),\; R = \infty`,
    radiusLabel: 'R = ∞',
    radius: Number.POSITIVE_INFINITY,
    leftClosed: false,
    rightClosed: false,
    description:
      'Factorial denominators crush xⁿ for every real x, giving infinite radius of convergence.',
  },
];

export function getPowerSeriesPreset(id: PowerSeriesPresetId): PowerSeriesPresetMeta {
  return POWER_SERIES_PRESETS.find((item) => item.id === id) ?? POWER_SERIES_PRESETS[0];
}

export function evaluateExactPowerTarget(preset: PowerSeriesPresetId, x: number): number {
  switch (preset) {
    case 'geometric':
      return Math.abs(1 - x) < 1e-4 ? Number.NaN : 1 / (1 - x);
    case 'ln-series':
      return x <= -1 + 1e-4 ? Number.NaN : Math.log(1 + x);
    case 'exp-entire':
      return Math.exp(x);
  }
}

export function classifyConvergenceAt(
  preset: PowerSeriesPresetId,
  x: number,
  eps = 5e-3,
): ConvergenceRegionStatus {
  if (preset === 'exp-entire') return 'converges-interior';

  if (Math.abs(x + 1) <= eps) {
    return 'diverges-endpoint';
  }
  if (Math.abs(x - 1) <= eps) {
    return preset === 'ln-series' ? 'converges-endpoint' : 'diverges-endpoint';
  }
  if (x > -1 && x < 1) {
    return 'converges-interior';
  }
  return 'diverges-outside';
}

export function evaluatePowerPartialSum(
  preset: PowerSeriesPresetId,
  x: number,
  N: number,
): PowerSeriesEval {
  const safeN = Math.max(1, Math.floor(N));
  let partialSum = 0;
  let lastTerm = 0;

  if (preset === 'geometric') {
    let term = 1;
    partialSum = 1;
    lastTerm = 1;
    for (let n = 1; n <= safeN; n += 1) {
      term *= x;
      partialSum += term;
      lastTerm = term;
    }
  } else if (preset === 'ln-series') {
    let pow = x;
    for (let n = 1; n <= safeN; n += 1) {
      const sign = n % 2 === 1 ? 1 : -1;
      const term = (sign * pow) / n;
      partialSum += term;
      lastTerm = term;
      pow *= x;
    }
  } else {
    let term = 1;
    partialSum = 1;
    lastTerm = 1;
    for (let n = 1; n <= safeN; n += 1) {
      term *= x / n;
      partialSum += term;
      lastTerm = term;
    }
  }

  const exact = evaluateExactPowerTarget(preset, x);
  const absError = Number.isFinite(exact) ? Math.abs(exact - partialSum) : Number.NaN;

  return {
    partialSum,
    lastTerm,
    exact,
    absError,
    status: classifyConvergenceAt(preset, x),
  };
}

export function samplePowerTargetSegments(
  preset: PowerSeriesPresetId,
  xMin: number,
  xMax: number,
  steps = 260,
): Array<Array<{ x: number; y: number }>> {
  if (preset === 'geometric') {
    const left: Array<{ x: number; y: number }> = [];
    const right: Array<{ x: number; y: number }> = [];
    const splitLeft = Math.min(xMax, 0.9995);
    const splitRight = Math.max(xMin, 1.0005);
    const halfSteps = Math.max(40, Math.floor(steps / 2));

    if (xMin < splitLeft) {
      for (let i = 0; i <= halfSteps; i += 1) {
        const x = splitLeft - (1 - i / halfSteps) ** 3 * (splitLeft - xMin);
        left.push({ x, y: 1 / (1 - x) });
      }
    }
    if (splitRight < xMax) {
      for (let i = 0; i <= halfSteps; i += 1) {
        const x = splitRight + (i / halfSteps) ** 3 * (xMax - splitRight);
        right.push({ x, y: 1 / (1 - x) });
      }
    }
    return [left, right].filter((seg) => seg.length > 1);
  }

  if (preset === 'ln-series') {
    if (xMax <= -1) return [];
    // Near the singularity the visible curve is nearly vertical. Sample
    // the inverse there so we can trace below log(machine epsilon).
    const start = Math.max(xMin, -0.99);
    const pts: Array<{ x: number; y: number }> = [];
    if (xMin < start) {
      const lower = xMin <= -1 ? -100 : Math.log1p(xMin);
      const upper = Math.log1p(Math.min(start, xMax));
      for (let y = lower; y < upper; y += 0.25) pts.push({ x: Math.expm1(y), y });
    }
    if (xMax >= start)
      for (let i = 0; i <= steps; i++) {
        const x = start + (i / steps) * (xMax - start);
        pts.push({ x, y: Math.log1p(x) });
      }
    return [pts];
  }

  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + (i / steps) * (xMax - xMin);
    pts.push({ x, y: Math.exp(x) });
  }
  return [pts];
}

export function samplePowerPartialSum(
  preset: PowerSeriesPresetId,
  xMin: number,
  xMax: number,
  N: number,
  steps = 260,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + (i / steps) * (xMax - xMin);
    const res = evaluatePowerPartialSum(preset, x, N);
    pts.push({ x, y: res.partialSum });
  }
  return pts;
}
