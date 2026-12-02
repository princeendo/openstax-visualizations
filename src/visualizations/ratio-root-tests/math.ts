import type { ViewportBounds } from '../shared/plot';

export type RatioRootPresetId =
  | 'factorial-win'
  | 'exponential-blow'
  | 'root-power'
  | 'inconclusive-p';

export type TestVerdict = 'converges' | 'diverges' | 'inconclusive';

export interface RatioRootPresetMeta {
  id: RatioRootPresetId;
  label: string;
  termTex: string;
  ratioTex: string;
  rootTex: string;
  limitL: number;
  limitTex: string;
  verdict: TestVerdict;
  description: string;
}

export interface RatioRootPoint {
  n: number;
  an: number;
  ratio: number;
  root: number;
  compRatio?: number;
  compRoot?: number;
}

export const RATIO_ROOT_VIEWPORT: ViewportBounds = {
  xMin: -0.6,
  xMax: 19,
  yMin: -0.14,
  yMax: 2.2,
};

export const MAX_RATIO_N = 17;

export const RATIO_ROOT_PRESETS: RatioRootPresetMeta[] = [
  {
    id: 'factorial-win',
    label: '3ⁿ / n!',
    termTex: String.raw`a_n = \frac{3^n}{n!}`,
    ratioTex: String.raw`\frac{a_{n+1}}{a_n} = \frac{3}{n+1}`,
    rootTex: String.raw`|a_n|^{1/n} = \frac{3}{(n!)^{1/n}}`,
    limitL: 0,
    limitTex: String.raw`L = 0 < 1`,
    verdict: 'converges',
    description: 'Factorial growth crushes 3ⁿ: both ratio and root drop below L = 1 and head to 0.',
  },
  {
    id: 'exponential-blow',
    label: '1.35ⁿ / n²',
    termTex: String.raw`a_n = \frac{1.35^n}{n^2}`,
    ratioTex: String.raw`\frac{a_{n+1}}{a_n} = 1.35\left(\frac{n}{n+1}\right)^2`,
    rootTex: String.raw`|a_n|^{1/n} = \frac{1.35}{n^{2/n}}`,
    limitL: 1.35,
    limitTex: String.raw`L = 1.35 > 1`,
    verdict: 'diverges',
    description: 'Initially 1/n² pulls terms down, but exponential base 1.35 > 1 dominates past L = 1.',
  },
  {
    id: 'root-power',
    label: '((2n+1)/(3n+1))ⁿ',
    termTex: String.raw`a_n = \left(\frac{2n+1}{3n+1}\right)^n`,
    ratioTex: String.raw`\left|\frac{a_{n+1}}{a_n}\right|`,
    rootTex: String.raw`|a_n|^{1/n} = \frac{2n+1}{3n+1}`,
    limitL: 2 / 3,
    limitTex: String.raw`L = \frac{2}{3} < 1`,
    verdict: 'converges',
    description: 'The n-th root peels off the outer exponent n immediately, exposing the limit 2/3 < 1.',
  },
  {
    id: 'inconclusive-p',
    label: '1/n² vs 1/n',
    termTex: String.raw`a_n = \frac{1}{n^2},\; b_n = \frac{1}{n}`,
    ratioTex: String.raw`\frac{a_{n+1}}{a_n} = \left(\frac{n}{n+1}\right)^2`,
    rootTex: String.raw`a_n^{1/n} = n^{-2/n}`,
    limitL: 1,
    limitTex: String.raw`L = 1\text{ (inconclusive)}`,
    verdict: 'inconclusive',
    description: 'Convergent 1/n² and divergent 1/n both approach L = 1, so Ratio & Root cannot decide.',
  },
];

export function getRatioRootPreset(id: RatioRootPresetId): RatioRootPresetMeta {
  return RATIO_ROOT_PRESETS.find((item) => item.id === id) ?? RATIO_ROOT_PRESETS[0];
}

function logFactorial(n: number): number {
  let sum = 0;
  for (let k = 2; k <= n; k += 1) {
    sum += Math.log(k);
  }
  return sum;
}

export function evaluateRatioRootTerm(preset: RatioRootPresetId, n: number): number {
  const safeN = Math.max(1, Math.floor(n));
  switch (preset) {
    case 'factorial-win':
      return Math.exp(safeN * Math.log(3) - logFactorial(safeN));
    case 'exponential-blow':
      return Math.pow(1.35, safeN) / (safeN * safeN);
    case 'root-power':
      return Math.pow((2 * safeN + 1) / (3 * safeN + 1), safeN);
    case 'inconclusive-p':
      return 1 / (safeN * safeN);
  }
}

export function evaluateRatioAt(preset: RatioRootPresetId, n: number): number {
  const safeN = Math.max(1, Math.floor(n));
  switch (preset) {
    case 'factorial-win':
      return 3 / (safeN + 1);
    case 'exponential-blow':
      return 1.35 * Math.pow(safeN / (safeN + 1), 2);
    case 'root-power':
      return evaluateRatioRootTerm('root-power', safeN + 1) / evaluateRatioRootTerm('root-power', safeN);
    case 'inconclusive-p':
      return Math.pow(safeN / (safeN + 1), 2);
  }
}

export function evaluateRootAt(preset: RatioRootPresetId, n: number): number {
  const safeN = Math.max(1, Math.floor(n));
  switch (preset) {
    case 'factorial-win':
      return Math.exp(Math.log(3) - logFactorial(safeN) / safeN);
    case 'exponential-blow':
      return 1.35 / Math.pow(safeN, 2 / safeN);
    case 'root-power':
      return (2 * safeN + 1) / (3 * safeN + 1);
    case 'inconclusive-p':
      return Math.pow(safeN, -2 / safeN);
  }
}

export function computeRatioRootSequence(
  preset: RatioRootPresetId,
  maxN = 18,
): RatioRootPoint[] {
  const points: RatioRootPoint[] = [];
  for (let n = 1; n <= maxN; n += 1) {
    const point: RatioRootPoint = {
      n,
      an: evaluateRatioRootTerm(preset, n),
      ratio: evaluateRatioAt(preset, n),
      root: evaluateRootAt(preset, n),
    };
    if (preset === 'inconclusive-p') {
      point.compRatio = n / (n + 1);
      point.compRoot = Math.pow(n, -1 / n);
    }
    points.push(point);
  }
  return points;
}
