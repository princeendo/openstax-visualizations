import { clamp, type ViewportBounds } from '../shared/plot';

export type ImproperMode = 'type1' | 'type2';

export const TYPE1_BASE_VIEWPORT: ViewportBounds = {
  xMin: -0.3,
  xMax: 16.8,
  yMin: -0.18,
  yMax: 2.2,
};

export const TYPE2_VIEWPORT: ViewportBounds = {
  xMin: -0.1,
  xMax: 1.5,
  yMin: -0.45,
  yMax: 8.5,
};

export function evaluatePowerLaw(p: number, x: number): number | null {
  if (x <= 1e-6) return null;
  const val = Math.pow(x, -p);
  return Number.isFinite(val) ? val : null;
}

export function evaluateType1Partial(p: number, T: number): number {
  const safeT = Math.max(1, T);
  const q = 1 - p;
  if (Math.abs(q) < 1e-11) {
    return Math.log(safeT);
  }
  return Math.expm1(q * Math.log(safeT)) / q;
}

export function evaluateType2Partial(p: number, eps: number): number {
  const safeEps = clamp(eps, 1e-5, 1);
  const q = 1 - p;
  if (Math.abs(q) < 1e-11) {
    return -Math.log(safeEps);
  }
  return -Math.expm1(q * Math.log(safeEps)) / q;
}

export interface ImproperSummary {
  mode: ImproperMode;
  p: number;
  bound: number;
  partialIntegral: number;
  converges: boolean;
  isKnifeEdge: boolean;
  limitValue: number | null;
  remainingTail: number | null;
}

export function computeImproperSummary(
  mode: ImproperMode,
  rawP: number,
  rawBound: number,
): ImproperSummary {
  const p = clamp(rawP, 0.4, 2.8);
  const isKnifeEdge = Math.abs(p - 1) < 1e-6;

  if (mode === 'type1') {
    const T = clamp(rawBound, 2, 16);
    const partialIntegral = evaluateType1Partial(p, T);
    const converges = p > 1 + 1e-6;
    const limitValue = converges ? 1 / (p - 1) : null;
    const remainingTail =
      limitValue !== null ? Math.max(0, limitValue - partialIntegral) : null;

    return {
      mode,
      p,
      bound: T,
      partialIntegral,
      converges,
      isKnifeEdge,
      limitValue,
      remainingTail,
    };
  }

  const eps = clamp(rawBound, 0.02, 0.8);
  const partialIntegral = evaluateType2Partial(p, eps);
  const converges = p < 1 - 1e-6;
  const limitValue = converges ? 1 / (1 - p) : null;
  const remainingTail =
    limitValue !== null ? Math.max(0, limitValue - partialIntegral) : null;

  return {
    mode,
    p,
    bound: eps,
    partialIntegral,
    converges,
    isKnifeEdge,
    limitValue,
    remainingTail,
  };
}

export function samplePowerLawCurve(
  p: number,
  xMin: number,
  xMax: number,
  steps = 240,
  yClamp = 12,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + (i / steps) * (xMax - xMin);
    if (x <= 1e-4) {
      pts.push({ x: Number.NaN, y: Number.NaN });
      continue;
    }
    const y = evaluatePowerLaw(p, x);
    if (y === null || y > yClamp) {
      pts.push({ x: Number.NaN, y: Number.NaN });
    } else {
      pts.push({ x, y });
    }
  }
  return pts;
}
