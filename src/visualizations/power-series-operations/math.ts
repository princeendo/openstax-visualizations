import type { ViewportBounds } from '../shared/plot';

export type PowerOpModeId = 'sub-atan' | 'integrate-ln' | 'diff-sq';

export interface PowerOpPresetMeta {
  id: PowerOpModeId;
  label: string;
  operationStepTex: string;
  targetTex: string;
  seriesTex: string;
  intervalTex: string;
  leftClosed: boolean;
  rightClosed: boolean;
  description: string;
}

export interface PowerOpEval {
  partialSum: number;
  exact: number;
  absError: number;
  seedValue: number;
  convergesAtX: boolean;
}

export const POWER_OPS_VIEWPORT: ViewportBounds = {
  xMin: -1.6,
  xMax: 1.6,
  yMin: -2.2,
  yMax: 3.2,
};

export const MAX_OPS_N = 18;

export const POWER_OPS_PRESETS: PowerOpPresetMeta[] = [
  {
    id: 'sub-atan',
    label: 'arctan(x)',
    operationStepTex: String.raw`\int_0^x \frac{1}{1+t^2}\,dt`,
    targetTex: String.raw`\arctan(x)`,
    seriesTex: String.raw`\sum_{k=0}^{N} (-1)^k \frac{x^{2k+1}}{2k+1}`,
    intervalTex: String.raw`[-1,\; 1],\; R = 1`,
    leftClosed: true,
    rightClosed: true,
    description: 'Substitute −t² into 1/(1−t) then integrate term-by-term to obtain arctan(x).',
  },
  {
    id: 'integrate-ln',
    label: '−ln(1 − x)',
    operationStepTex: String.raw`\int_0^x \frac{1}{1-t}\,dt`,
    targetTex: String.raw`-\ln(1 - x)`,
    seriesTex: String.raw`\sum_{k=1}^{N} \frac{x^k}{k}`,
    intervalTex: String.raw`[-1,\; 1),\; R = 1`,
    leftClosed: true,
    rightClosed: false,
    description:
      'Integrate 1/(1−t) term-by-term: R = 1 stays intact and endpoint x = −1 now converges to −ln 2!',
  },
  {
    id: 'diff-sq',
    label: '1 / (1 − x)²',
    operationStepTex: String.raw`\frac{d}{dx}\left(\frac{1}{1-x}\right)`,
    targetTex: String.raw`\frac{1}{(1-x)^2}`,
    seriesTex: String.raw`\sum_{k=1}^{N} k x^{k-1}`,
    intervalTex: String.raw`(-1,\; 1),\; R = 1`,
    leftClosed: false,
    rightClosed: false,
    description:
      'Differentiate ∑ xⁿ term-by-term: R = 1 is preserved, though coefficients k grow and both endpoints diverge.',
  },
];

export function getPowerOpPreset(id: PowerOpModeId): PowerOpPresetMeta {
  return POWER_OPS_PRESETS.find((item) => item.id === id) ?? POWER_OPS_PRESETS[0];
}

export function evaluatePowerOpTarget(mode: PowerOpModeId, x: number): number {
  switch (mode) {
    case 'sub-atan':
      return Math.atan(x);
    case 'integrate-ln':
      return x >= 1 - 1e-4 ? Number.NaN : -Math.log(1 - x);
    case 'diff-sq':
      return Math.abs(1 - x) < 1e-4 ? Number.NaN : 1 / ((1 - x) * (1 - x));
  }
}

export function convergesPowerOpAt(mode: PowerOpModeId, x: number, eps = 5e-3): boolean {
  if (Math.abs(x) < 1 - eps) return true;
  if (Math.abs(x + 1) <= eps) {
    return mode === 'sub-atan' || mode === 'integrate-ln';
  }
  if (Math.abs(x - 1) <= eps) {
    return mode === 'sub-atan';
  }
  return false;
}

export function evaluatePowerOpPartialSum(mode: PowerOpModeId, x: number, N: number): PowerOpEval {
  const safeN = Math.max(1, Math.floor(N));
  let partialSum = 0;

  if (mode === 'sub-atan') {
    const x2 = x * x;
    let pow = x;
    for (let k = 0; k <= safeN; k += 1) {
      const sign = k % 2 === 0 ? 1 : -1;
      partialSum += (sign * pow) / (2 * k + 1);
      pow *= x2;
    }
  } else if (mode === 'integrate-ln') {
    let pow = x;
    for (let k = 1; k <= safeN; k += 1) {
      partialSum += pow / k;
      pow *= x;
    }
  } else {
    let pow = 1;
    for (let k = 1; k <= safeN; k += 1) {
      partialSum += k * pow;
      pow *= x;
    }
  }

  const exact = evaluatePowerOpTarget(mode, x);
  const absError = Number.isFinite(exact) ? Math.abs(exact - partialSum) : Number.NaN;
  const seedValue = Math.abs(1 - x) < 1e-4 ? Number.NaN : 1 / (1 - x);

  return {
    partialSum,
    exact,
    absError,
    seedValue,
    convergesAtX: convergesPowerOpAt(mode, x),
  };
}

export function samplePowerOpTargetSegments(
  mode: PowerOpModeId,
  xMin: number,
  xMax: number,
  steps = 260,
): Array<Array<{ x: number; y: number }>> {
  if (mode === 'sub-atan') {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i += 1) {
      const x = xMin + (i / steps) * (xMax - xMin);
      pts.push({ x, y: Math.atan(x) });
    }
    return [pts];
  }

  if (mode === 'integrate-ln') {
    const end = Math.min(xMax, 0.992);
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i += 1) {
      const x = xMin + (i / steps) * (end - xMin);
      pts.push({ x, y: -Math.log(1 - x) });
    }
    return [pts];
  }

  // diff-sq: split around asymptote x = 1
  const left: Array<{ x: number; y: number }> = [];
  const right: Array<{ x: number; y: number }> = [];
  const splitLeft = Math.min(xMax, 0.985);
  const splitRight = Math.max(xMin, 1.015);
  const halfSteps = Math.max(40, Math.floor(steps / 2));

  if (xMin < splitLeft) {
    for (let i = 0; i <= halfSteps; i += 1) {
      const x = xMin + (i / halfSteps) * (splitLeft - xMin);
      left.push({ x, y: 1 / ((1 - x) * (1 - x)) });
    }
  }
  if (splitRight < xMax) {
    for (let i = 0; i <= halfSteps; i += 1) {
      const x = splitRight + (i / halfSteps) * (xMax - splitRight);
      right.push({ x, y: 1 / ((1 - x) * (1 - x)) });
    }
  }
  return [left, right].filter((seg) => seg.length > 1);
}

export function samplePowerOpPartialSum(
  mode: PowerOpModeId,
  xMin: number,
  xMax: number,
  N: number,
  steps = 260,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + (i / steps) * (xMax - xMin);
    const evalRes = evaluatePowerOpPartialSum(mode, x, N);
    pts.push({ x, y: evalRes.partialSum });
  }
  return pts;
}

/** Row k includes precisely the images of 1, x, …, x^k. */
export function operationRows(mode: PowerOpModeId, x: number) {
  let parent = 0;
  let result = 0;
  return Array.from({ length: MAX_OPS_N + 1 }, (_, k) => {
    const term = x ** k;
    const image =
      mode === 'diff-sq'
        ? k === 0
          ? 0
          : k * x ** (k - 1)
        : mode === 'integrate-ln'
          ? x ** (k + 1) / (k + 1)
          : ((-1) ** k * x ** (2 * k + 1)) / (2 * k + 1);
    parent += term;
    result += image;
    return { k, term, image, parent, result };
  });
}
