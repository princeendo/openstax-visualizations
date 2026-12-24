import type { ViewportBounds } from '../shared/plot';

export const Y0_MIN = 0.1;
export const Y0_MAX = 7.5;
export const K_MIN = 3.0;
export const K_MAX = 7.0;
export const R_MIN = 0.3;
export const R_MAX = 1.5;
export const T_MIN = 0;
export const T_MAX = 10;

export const LOGISTIC_Y_MIN = -0.5;
export const LOGISTIC_Y_MAX = 8.2;

export const PHASE_VIEWPORT: ViewportBounds = {
  xMin: -3.2,
  xMax: 3.2,
  yMin: LOGISTIC_Y_MIN,
  yMax: LOGISTIC_Y_MAX,
};

export const SOLUTION_VIEWPORT: ViewportBounds = {
  xMin: T_MIN,
  xMax: T_MAX,
  yMin: LOGISTIC_Y_MIN,
  yMax: LOGISTIC_Y_MAX,
};

export interface InflectionInfo {
  yInflect: number;
  maxRate: number;
  tInflect: number | null;
  hasInflection: boolean;
  isVisible: boolean;
}

export type LogisticRegime = 'below-half' | 'above-half' | 'equilibrium' | 'decay-above';

/** Evaluates the phase-line growth rate dy/dt = r * y * (1 - y / K). */
export function evaluateLogisticRate(y: number, r: number, K: number): number {
  if (K <= 0) return 0;
  return r * y * (1 - y / K);
}

/** Evaluates the analytical logistic solution y(t) starting from y(0) = y0. */
export function evaluateLogisticSolution(y0: number, r: number, K: number, t: number): number {
  if (K <= 0 || y0 <= 0) return 0;
  const denom = y0 + (K - y0) * Math.exp(-r * t);
  if (denom <= 1e-12) return K;
  return (K * y0) / denom;
}

/** Computes inflection coordinates (where y = K/2 and dy/dt hits its maximum rK/4). */
export function computeInflectionInfo(
  y0: number,
  r: number,
  K: number,
  tMax = T_MAX,
): InflectionInfo {
  const yInflect = 0.5 * K;
  const maxRate = 0.25 * r * K;

  if (y0 > 0 && y0 < yInflect - 1e-6 && r > 0) {
    const tInflect = Math.log((K - y0) / y0) / r;
    return {
      yInflect,
      maxRate,
      tInflect,
      hasInflection: true,
      isVisible: tInflect >= 0 && tInflect <= tMax,
    };
  }

  return {
    yInflect,
    maxRate,
    tInflect: null,
    hasInflection: false,
    isVisible: false,
  };
}

/** Samples the phase parabola with x = dy/dt and y = population y so heights align with y(t). */
export function samplePhaseParabola(
  r: number,
  K: number,
  yMin = -0.3,
  yMax = LOGISTIC_Y_MAX,
  steps = 180,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const y = yMin + ((yMax - yMin) * i) / steps;
    pts.push({ x: evaluateLogisticRate(y, r, K), y });
  }
  return pts;
}

/** Samples the logistic solution curve (t, y(t)). */
export function sampleLogisticCurve(
  y0: number,
  r: number,
  K: number,
  tMin = T_MIN,
  tMax = T_MAX,
  steps = 200,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = tMin + ((tMax - tMin) * i) / steps;
    pts.push({ x: t, y: evaluateLogisticSolution(y0, r, K, t) });
  }
  return pts;
}

/** Classifies trajectory qualitative behavior relative to K/2 and K. */
export function classifyRegime(y0: number, K: number): LogisticRegime {
  if (Math.abs(y0 - K) <= 0.03) return 'equilibrium';
  if (y0 > K) return 'decay-above';
  if (y0 < 0.5 * K) return 'below-half';
  return 'above-half';
}

/** The visible trajectory is monotone unless it starts at equilibrium. */
export function timeAtHeight(height: number, start: number, r: number, K: number) {
  if (start === K || start === 0) return null;
  const last = evaluateLogisticSolution(start, r, K, T_MAX);
  if (start < K ? height <= start : height >= start) return 0;
  if (start < K ? height >= last : height <= last) return T_MAX;
  return Math.log(((K - start) * height) / (start * (K - height))) / r;
}

/** Use the same time increment for the rate bar and tangent triangle throughout a run. */
export function tangentRun(start: number, r: number, K: number) {
  const magnitude = Math.abs(evaluateLogisticRate(start, r, K));
  return start <= K ? 1 : 1 / Math.max(1, Math.ceil(magnitude / 2));
}
