import type { ViewportBounds } from '../shared/plot';

export type FtcPresetId = 'linear' | 'sine' | 'parabola' | 'square' | 'step-bell';

export interface FtcPresetMeta {
  id: FtcPresetId;
  label: string;
  formulaTex: string;
  accumulationTex: string;
  defaultA: number;
  defaultX: number;
  fBounds: ViewportBounds;
}

export const FTC_X_MIN = -3;
export const FTC_X_MAX = 3;
export const SLIVER_DX = 0.12;

export const FTC_PRESETS: FtcPresetMeta[] = [
  {
    id: 'linear',
    label: 'Linear',
    formulaTex: String.raw`f(t) = 0.6t + 1`,
    accumulationTex: String.raw`A(x) = 0.3x^2 + x - (0.3a^2 + a)`,
    defaultA: -2,
    defaultX: 1.2,
    fBounds: { xMin: FTC_X_MIN, xMax: FTC_X_MAX, yMin: -1.4, yMax: 3.1 },
  },
  {
    id: 'sine',
    label: 'Sine Wave',
    formulaTex: String.raw`f(t) = 1.6\sin(t)`,
    accumulationTex: String.raw`A(x) = 1.6(\cos a - \cos x)`,
    defaultA: -2,
    defaultX: 0,
    fBounds: { xMin: FTC_X_MIN, xMax: FTC_X_MAX, yMin: -2.1, yMax: 2.1 },
  },
  {
    id: 'parabola',
    label: 'Parabola',
    formulaTex: String.raw`f(t) = 0.45t^2 - 0.8`,
    accumulationTex: String.raw`A(x) = 0.15x^3 - 0.8x - (0.15a^3 - 0.8a)`,
    defaultA: -2,
    defaultX: 0.4,
    fBounds: { xMin: FTC_X_MIN, xMax: FTC_X_MAX, yMin: -1.4, yMax: 3.5 },
  },
  {
    id: 'square',
    label: 'Square (t²)',
    formulaTex: String.raw`f(t) = t^2`,
    accumulationTex: String.raw`A(x) = \frac{x^3-a^3}{3}`,
    defaultA: -2,
    defaultX: 0,
    fBounds: { xMin: FTC_X_MIN, xMax: FTC_X_MAX, yMin: -1, yMax: 10 },
  },
  {
    id: 'step-bell',
    label: 'Gaussian Bell',
    formulaTex: String.raw`f(t) = 2.2e^{-0.8t^2}`,
    accumulationTex: String.raw`A(x) = \int_a^x 2.2e^{-0.8t^2}\,dt`,
    defaultA: -2,
    defaultX: 0.6,
    fBounds: { xMin: FTC_X_MIN, xMax: FTC_X_MAX, yMin: -0.5, yMax: 2.6 },
  },
];

export function getFtcPreset(id: FtcPresetId): FtcPresetMeta {
  return FTC_PRESETS.find((p) => p.id === id) ?? FTC_PRESETS[0];
}

export function evaluateFtcIntegrand(preset: FtcPresetId, t: number): number {
  switch (preset) {
    case 'linear':
      return 0.6 * t + 1;
    case 'sine':
      return 1.6 * Math.sin(t);
    case 'parabola':
      return 0.45 * t * t - 0.8;
    case 'square':
      return t * t;
    case 'step-bell':
      return 2.2 * Math.exp(-0.8 * t * t);
  }
}

// 8-point Gauss-Legendre nodes & weights on [-1, 1] for machine-precision Gaussian integration
const GL_NODES = [
  -0.9602898564975363,
  -0.7966664774136267,
  -0.525532409916329,
  -0.1834346424956498,
  0.1834346424956498,
  0.525532409916329,
  0.7966664774136267,
  0.9602898564975363,
];
const GL_WEIGHTS = [
  0.1012285362903763,
  0.2223810344533745,
  0.3137066458778873,
  0.362683783378362,
  0.362683783378362,
  0.3137066458778873,
  0.2223810344533745,
  0.1012285362903763,
];

function integrateGaussianBell(a: number, x: number): number {
  if (Math.abs(x - a) < 1e-12) return 0;
  const sign = x >= a ? 1 : -1;
  const lo = Math.min(a, x);
  const hi = Math.max(a, x);
  const panels = Math.max(1, Math.ceil((hi - lo) / 1.2));
  const step = (hi - lo) / panels;
  let sum = 0;

  for (let p = 0; p < panels; p += 1) {
    const u0 = lo + p * step;
    const u1 = u0 + step;
    const mid = 0.5 * (u0 + u1);
    const half = 0.5 * step;
    let panelSum = 0;
    for (let k = 0; k < GL_NODES.length; k += 1) {
      const t = mid + half * GL_NODES[k];
      panelSum += GL_WEIGHTS[k] * 2.2 * Math.exp(-0.8 * t * t);
    }
    sum += half * panelSum;
  }

  return sign * sum;
}

export function evaluateFtcAntiderivativeBase(preset: FtcPresetId, x: number): number {
  switch (preset) {
    case 'linear':
      return 0.3 * x * x + x;
    case 'sine':
      return -1.6 * Math.cos(x);
    case 'parabola':
      return 0.15 * x * x * x - 0.8 * x;
    case 'square':
      return (x * x * x) / 3;
    case 'step-bell':
      return integrateGaussianBell(0, x);
  }
}

export function evaluateAccumulation(preset: FtcPresetId, a: number, x: number): number {
  if (preset === 'step-bell') {
    return integrateGaussianBell(a, x);
  }
  return evaluateFtcAntiderivativeBase(preset, x) - evaluateFtcAntiderivativeBase(preset, a);
}

function findFtcZeros(preset: FtcPresetId): number[] {
  switch (preset) {
    case 'linear':
      return [-5 / 3];
    case 'sine':
    case 'square':
      return [0];
    case 'parabola':
      return [-4 / 3, 4 / 3];
    case 'step-bell':
      return [];
  }
}

export function findFtcStationaryPoints(preset: FtcPresetId) {
  return findFtcZeros(preset).map((x) => {
    // Each known zero has at least this much room on either side before another zero.
    const left = evaluateFtcIntegrand(preset, x - 0.1);
    const right = evaluateFtcIntegrand(preset, x + 0.1);
    const kind = left < 0 && right > 0 ? 'minimum' : left > 0 && right < 0 ? 'maximum' : 'flat';
    return { x, kind } as const;
  });
}

export function computeAccumulationBounds(preset: FtcPresetId, a: number): ViewportBounds {
  let minA = 0;
  let maxA = 0;
  const samples = 120;
  for (let i = 0; i <= samples; i += 1) {
    const x = FTC_X_MIN + (i / samples) * (FTC_X_MAX - FTC_X_MIN);
    const val = evaluateAccumulation(preset, a, x);
    if (val < minA) minA = val;
    if (val > maxA) maxA = val;
  }
  const span = Math.max(1.5, maxA - minA);
  const pad = span * 0.16;
  return {
    xMin: FTC_X_MIN,
    xMax: FTC_X_MAX,
    yMin: minA - pad,
    yMax: maxA + pad,
  };
}

export function sampleFtcCurves(
  preset: FtcPresetId,
  a: number,
  samples = 220,
): {
  fPoints: Array<{ x: number; y: number }>;
  aPoints: Array<{ x: number; y: number }>;
} {
  const fPoints: Array<{ x: number; y: number }> = [];
  const aPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i += 1) {
    const x = FTC_X_MIN + (i / samples) * (FTC_X_MAX - FTC_X_MIN);
    fPoints.push({ x, y: evaluateFtcIntegrand(preset, x) });
    aPoints.push({ x, y: evaluateAccumulation(preset, a, x) });
  }
  return { fPoints, aPoints };
}
