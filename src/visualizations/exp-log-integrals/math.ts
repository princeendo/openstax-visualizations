import { clamp, type ViewportBounds } from '../shared/plot';

export type ExpLogMode = 'ln' | 'exp';

export const LN_X_MIN = 0.18;
export const LN_X_MAX = 5.0;

export const EXP_X_MIN = -1.5;
export const EXP_X_MAX = 2.5;
export const EXP_K_MIN = -1.2;
export const EXP_K_MAX = 1.2;
export const EXP_K_MIN_ABS = 0.15;

export const LN_TOP_VIEWPORT: ViewportBounds = {
  xMin: -0.2,
  xMax: 5.4,
  yMin: -0.45,
  yMax: 5.8,
};

export const LN_BOTTOM_VIEWPORT: ViewportBounds = {
  xMin: -0.2,
  xMax: 5.4,
  yMin: -2.0,
  yMax: 2.0,
};

export const EXP_TOP_VIEWPORT: ViewportBounds = {
  xMin: -1.8,
  xMax: 2.8,
  yMin: -0.6,
  yMax: 9.0,
};

export const EXP_BOTTOM_VIEWPORT: ViewportBounds = {
  xMin: -1.8,
  xMax: 2.8,
  yMin: -2.6,
  yMax: 9.0,
};

export function sanitizeRateK(rawK: number): number {
  const clamped = clamp(rawK, EXP_K_MIN, EXP_K_MAX);
  if (Math.abs(clamped) < EXP_K_MIN_ABS) {
    return clamped < 0 ? -EXP_K_MIN_ABS : EXP_K_MIN_ABS;
  }
  return clamped;
}

export function evaluateReciprocal(t: number): number | null {
  if (!Number.isFinite(t) || t <= 0) return null;
  return 1 / t;
}

export function evaluateLnIntegral(x: number): number | null {
  if (!Number.isFinite(x) || x <= 0) return null;
  return Math.log(x);
}

export function evaluateExpIntegrand(k: number, t: number): number {
  return Math.exp(k * t);
}

export function evaluateExpIntegral(k: number, x: number): number {
  if (Math.abs(k) < 1e-8) {
    const kx = k * x;
    return x * (1 + kx / 2 + (kx * kx) / 6);
  }
  return (Math.exp(k * x) - 1) / k;
}

export function evaluateExpAsymptote(k: number): number | null {
  if (k >= -1e-8) return null;
  return -1 / k;
}

export interface ExpLogSummary {
  mode: ExpLogMode;
  anchor: number;
  x: number;
  k: number;
  integrandAtX: number;
  signedArea: number;
  isBackward: boolean;
  asymptote: number | null;
}

export function evaluateExpLogSummary(mode: ExpLogMode, x: number, rawK: number): ExpLogSummary {
  if (mode === 'ln') {
    const safeX = clamp(x, LN_X_MIN, LN_X_MAX);
    return {
      mode,
      anchor: 1,
      x: safeX,
      k: 1,
      integrandAtX: 1 / safeX,
      signedArea: Math.log(safeX),
      isBackward: safeX < 1 - 1e-9,
      asymptote: null,
    };
  }

  const safeX = clamp(x, EXP_X_MIN, EXP_X_MAX);
  const k = sanitizeRateK(rawK);
  return {
    mode,
    anchor: 0,
    x: safeX,
    k,
    integrandAtX: evaluateExpIntegrand(k, safeX),
    signedArea: evaluateExpIntegral(k, safeX),
    isBackward: safeX < -1e-9,
    asymptote: evaluateExpAsymptote(k),
  };
}

export function sampleReciprocalCurve(
  tMin: number,
  tMax: number,
  steps = 240,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = tMin + (i / steps) * (tMax - tMin);
    const val = t >= 0.08 ? evaluateReciprocal(t) : null;
    pts.push({ x: t, y: val ?? Number.NaN });
  }
  return pts;
}

export function sampleLnCurve(
  xMin: number,
  xMax: number,
  steps = 240,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + (i / steps) * (xMax - xMin);
    const val = x >= 0.08 ? evaluateLnIntegral(x) : null;
    pts.push({ x, y: val ?? Number.NaN });
  }
  return pts;
}

export function sampleExpIntegrandCurve(
  k: number,
  tMin: number,
  tMax: number,
  steps = 220,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = tMin + (i / steps) * (tMax - tMin);
    pts.push({ x: t, y: evaluateExpIntegrand(k, t) });
  }
  return pts;
}

export function sampleExpIntegralCurve(
  k: number,
  xMin: number,
  xMax: number,
  steps = 220,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + (i / steps) * (xMax - xMin);
    pts.push({ x, y: evaluateExpIntegral(k, x) });
  }
  return pts;
}
