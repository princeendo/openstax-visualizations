import type { ViewportBounds } from '../shared/plot';

export type InversePresetId = 'cubic' | 'exp' | 'sqrt';

export interface InversePreset {
  id: InversePresetId;
  label: string;
  fTex: string;
  invTex: string;
  aMin: number;
  aMax: number;
  sampleMin: number;
  sampleMax: number;
  f: (a: number) => number;
  fPrime: (a: number) => number;
  fInv: (b: number) => number;
}

export interface InversePairEvaluation {
  presetId: InversePresetId;
  a: number;
  b: number;
  slopeF: number;
  slopeInv: number | null;
  // Triangle vertices on f at P = (a, b): P -> cornerP -> tipP
  dxF: number;
  dyF: number;
  // Reflected triangle vertices on f^-1 at Q = (b, a): Q -> cornerQ -> tipQ
  dxInv: number;
  dyInv: number;
}

export const INVERSE_VIEWPORT: ViewportBounds = {
  // Exact 1:1 world aspect ratio for 800x550 SVG while fully containing [-3.5, 4.5] x [-3.0, 4.0]
  xMin: 0.5 - (7.0 * (800 / 550)) / 2,
  xMax: 0.5 + (7.0 * (800 / 550)) / 2,
  yMin: -3.0,
  yMax: 4.0,
};

function solveCubicInverse(targetY: number): number {
  const f = (x: number) => 0.35 * x * x * x + 0.5 * x;
  const fPrime = (x: number) => 1.05 * x * x + 0.5;

  let lo = -5;
  let hi = 5;
  while (f(lo) > targetY) lo *= 2;
  while (f(hi) < targetY) hi *= 2;

  for (let i = 0; i < 48; i += 1) {
    const mid = 0.5 * (lo + hi);
    if (f(mid) < targetY) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  let x = 0.5 * (lo + hi);
  for (let i = 0; i < 4; i += 1) {
    x -= (f(x) - targetY) / fPrime(x);
  }
  return x;
}

export const INVERSE_PRESETS: InversePreset[] = [
  {
    id: 'cubic',
    label: '0.35x³ + 0.5x',
    fTex: String.raw`f(x) = 0.35x^3 + 0.5x`,
    invTex: String.raw`f^{-1}(x)`,
    aMin: -1.8,
    aMax: 1.8,
    sampleMin: -2.4,
    sampleMax: 2.4,
    f: (x) => 0.35 * x * x * x + 0.5 * x,
    fPrime: (x) => 1.05 * x * x + 0.5,
    fInv: solveCubicInverse,
  },
  {
    id: 'exp',
    label: 'e^(0.7x)',
    fTex: String.raw`f(x) = e^{0.7x}`,
    invTex: String.raw`f^{-1}(x) = \tfrac{1}{0.7}\ln x`,
    aMin: -2.5,
    aMax: 1.9,
    sampleMin: -4.6,
    sampleMax: 2.3,
    f: (x) => Math.exp(0.7 * x),
    fPrime: (x) => 0.7 * Math.exp(0.7 * x),
    fInv: (y) => Math.log(Math.max(1e-9, y)) / 0.7,
  },
  {
    id: 'sqrt',
    label: 'x² (x ≥ 0)',
    fTex: String.raw`f(x) = x^2,\; x \ge 0`,
    invTex: String.raw`f^{-1}(x) = \sqrt{x}`,
    aMin: 0,
    aMax: 1.95,
    sampleMin: 0,
    sampleMax: 2.35,
    f: (x) => x * x,
    fPrime: (x) => 2 * x,
    fInv: (y) => Math.sqrt(Math.max(0, y)),
  },
];

export function getInversePreset(id: InversePresetId): InversePreset {
  return INVERSE_PRESETS.find((p) => p.id === id) ?? INVERSE_PRESETS[0];
}

export function evaluateInversePair(
  presetId: InversePresetId,
  aInput: number,
  triangleHypotenuse = 0.9,
): InversePairEvaluation {
  const preset = getInversePreset(presetId);
  const a = Math.min(preset.aMax, Math.max(preset.aMin, aInput));
  const b = preset.f(a);
  const slopeF = preset.fPrime(a);
  const slopeInv = Math.abs(slopeF) > 1e-9 ? 1 / slopeF : null;

  const norm = Math.hypot(1, slopeF);
  const dxF = triangleHypotenuse / norm;
  const dyF = (slopeF * triangleHypotenuse) / norm;

  // Reflection across y = x swaps rise and run
  const dxInv = dyF;
  const dyInv = dxF;

  return {
    presetId,
    a,
    b,
    slopeF,
    slopeInv,
    dxF,
    dyF,
    dxInv,
    dyInv,
  };
}

export function sampleInversePairCurves(
  presetId: InversePresetId,
  steps = 180,
): {
  fPoints: Array<{ x: number; y: number }>;
  invPoints: Array<{ x: number; y: number }>;
} {
  const preset = getInversePreset(presetId);
  const count = Math.max(20, steps);
  const fPoints: Array<{ x: number; y: number }> = [];
  const invPoints: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= count; i += 1) {
    const x = preset.sampleMin + ((preset.sampleMax - preset.sampleMin) * i) / count;
    const y = preset.f(x);
    fPoints.push({ x, y });
    invPoints.push({ x: y, y: x });
  }

  return { fPoints, invPoints };
}
