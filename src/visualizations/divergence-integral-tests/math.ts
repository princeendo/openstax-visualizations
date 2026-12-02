import { clamp, type ViewportBounds } from '../shared/plot';

export type IntegralTestPresetId = 'p-series' | 'div-test';
export type StaircaseShiftMode = 'right' | 'left';

export interface IntegralTestPresetMeta {
  id: IntegralTestPresetId;
  label: string;
  seriesTex: string;
  functionTex: string;
}

export const INTEGRAL_TEST_VIEWPORT: ViewportBounds = {
  xMin: -0.35,
  xMax: 11.2,
  yMin: -0.14,
  yMax: 1.35,
};

export const INTEGRAL_TEST_PRESETS: IntegralTestPresetMeta[] = [
  {
    id: 'p-series',
    label: 'p-Series (x⁻ᵖ)',
    seriesTex: String.raw`\sum_{n=1}^{\infty} \frac{1}{n^p}`,
    functionTex: String.raw`f(x) = x^{-p}`,
  },
  {
    id: 'div-test',
    label: 'Divergence Test (n/(2n+1))',
    seriesTex: String.raw`\sum_{n=1}^{\infty} \frac{n}{2n+1}`,
    functionTex: String.raw`f(x) = \frac{x}{2x+1}`,
  },
];

export function getIntegralTestPreset(id: IntegralTestPresetId): IntegralTestPresetMeta {
  return INTEGRAL_TEST_PRESETS.find((item) => item.id === id) ?? INTEGRAL_TEST_PRESETS[0];
}

export function evaluateTerm(preset: IntegralTestPresetId, n: number, p: number): number {
  if (preset === 'p-series') {
    return Math.pow(n, -p);
  }
  return n / (2 * n + 1);
}

export function evaluateCurve(preset: IntegralTestPresetId, x: number, p: number): number {
  if (preset === 'p-series') {
    if (x <= 0.05) return NaN;
    return Math.pow(x, -p);
  }
  if (x <= -0.4) return NaN;
  return x / (2 * x + 1);
}

export function computeExactIntegral(
  preset: IntegralTestPresetId,
  a: number,
  b: number,
  p: number,
): number {
  if (preset === 'p-series') {
    if (Math.abs(p - 1) < 1e-7) {
      return Math.log(b) - Math.log(a);
    }
    return (Math.pow(b, 1 - p) - Math.pow(a, 1 - p)) / (1 - p);
  }
  // Integral of x/(2x+1) = 1/2 - 1/(2(2x+1))
  return (b - a) / 2 - 0.25 * Math.log((2 * b + 1) / (2 * a + 1));
}

export interface StaircaseBar {
  index: number;
  x0: number;
  x1: number;
  height: number;
}

export interface IntegralTestSummary {
  preset: IntegralTestPresetId;
  shiftMode: StaircaseShiftMode;
  n: number;
  p: number;
  a1: number;
  partialSum: number;
  tailSumFrom2: number;
  integralEnd: number;
  integralValue: number;
  improperIntegralBound: number | null;
  upperBoundS_N: number | null;
  termLimit: number;
  bars: StaircaseBar[];
  converges: boolean;
}

export function computeIntegralTestSummary(
  preset: IntegralTestPresetId,
  n: number,
  p: number,
  shiftMode: StaircaseShiftMode,
): IntegralTestSummary {
  const clampedN = clamp(Math.round(n), 3, 10);
  const clampedP = clamp(p, 0.5, 2.5);

  let partialSum = 0;
  const terms: number[] = [];
  for (let k = 1; k <= clampedN; k += 1) {
    const val = evaluateTerm(preset, k, clampedP);
    terms.push(val);
    partialSum += val;
  }

  const a1 = terms[0];
  const tailSumFrom2 = partialSum - a1;

  const integralEnd = shiftMode === 'right' ? clampedN : clampedN + 1;
  const integralValue = computeExactIntegral(preset, 1, integralEnd, clampedP);

  const bars: StaircaseBar[] =
    shiftMode === 'right'
      ? terms.slice(1).map((height, idx) => ({
          index: idx + 2,
          x0: idx + 1,
          x1: idx + 2,
          height,
        }))
      : terms.map((height, idx) => ({
          index: idx + 1,
          x0: idx + 1,
          x1: idx + 2,
          height,
        }));

  const improperIntegralBound =
    preset === 'p-series' && clampedP > 1 + 1e-7 ? 1 / (clampedP - 1) : null;

  const upperBoundS_N =
    improperIntegralBound !== null ? a1 + improperIntegralBound : null;

  const converges = preset === 'p-series' && clampedP > 1 + 1e-7;
  const termLimit = preset === 'p-series' ? 0 : 0.5;

  return {
    preset,
    shiftMode,
    n: clampedN,
    p: clampedP,
    a1,
    partialSum,
    tailSumFrom2,
    integralEnd,
    integralValue,
    improperIntegralBound,
    upperBoundS_N,
    termLimit,
    bars,
    converges,
  };
}

export function sampleIntegralCurve(
  preset: IntegralTestPresetId,
  p: number,
  xMin = 0.55,
  xMax = 11.2,
  samples = 220,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i += 1) {
    const x = xMin + (i / samples) * (xMax - xMin);
    pts.push({ x, y: evaluateCurve(preset, x, p) });
  }
  return pts;
}
