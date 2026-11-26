import { clamp, type ViewportBounds } from '../shared/plot';

export type ExpGrowthMode = 'growth-decay' | 'cooling';

export interface Point2D {
  x: number;
  y: number;
}

export interface StepJump {
  stepIndex: number;
  tStart: number;
  tEnd: number;
  yStart: number;
  yEnd: number;
  factor: number;
}

export interface CoolingEval {
  t: number;
  temp: number;
  ambient: number;
  gap: number;
  rate: number;
  timeConstant: number;
  halfGapTime: number;
}

export const K_MIN = -0.8;
export const K_MAX = 0.8;
export const K_MIN_ABS = 0.05;
export const Y0_MIN = 0.5;
export const Y0_MAX = 4.0;

export const T0_MIN = 0;
export const T0_MAX = 100;
export const TA_MIN = 5;
export const TA_MAX = 85;
export const COOLING_K_MIN = 0.08;
export const COOLING_K_MAX = 0.8;
export const PROBE_T_MIN = 0.4;
export const PROBE_T_MAX = 9.0;

export const GROWTH_VIEWPORT: ViewportBounds = {
  xMin: -0.75,
  xMax: 10.2,
  yMin: -0.65,
  yMax: 8.6,
};

export const COOLING_VIEWPORT: ViewportBounds = {
  xMin: -0.75,
  xMax: 10.2,
  yMin: -6,
  yMax: 106,
};

/**
 * Clamps k into [-0.8, 0.8] while excluding the dead zone (-0.05, 0.05).
 */
export function sanitizeRateK(k: number, prevK?: number): number {
  const clamped = clamp(k, K_MIN, K_MAX);
  if (Math.abs(clamped) >= K_MIN_ABS) return clamped;
  if (prevK !== undefined) {
    if (prevK >= K_MIN_ABS && clamped < prevK) return -K_MIN_ABS;
    if (prevK <= -K_MIN_ABS && clamped > prevK) return K_MIN_ABS;
    return prevK < 0 ? -K_MIN_ABS : K_MIN_ABS;
  }
  return clamped < 0 ? -K_MIN_ABS : K_MIN_ABS;
}

/**
 * Returns the constant doubling time (k > 0) or half-life (k < 0): ln(2) / |k|.
 */
export function computePeriodT(k: number): number {
  const safeK = sanitizeRateK(k);
  return Math.LN2 / Math.abs(safeK);
}

/**
 * Evaluates y(t) = y0 * e^(kt) and its derivative dy/dt = k * y(t).
 */
export function evaluateGrowthDecay(
  y0: number,
  k: number,
  t: number,
): { y: number; dyDt: number } {
  const safeY0 = clamp(y0, Y0_MIN, Y0_MAX);
  const safeK = sanitizeRateK(k);
  const y = safeY0 * Math.exp(safeK * t);
  return { y, dyDt: safeK * y };
}

/**
 * Computes evenly spaced doubling / half-life vertical markers and staircase jumps.
 */
export function buildStepJumps(
  y0: number,
  k: number,
  tMax: number,
  yMax: number,
): { period: number; markers: Array<{ t: number; y: number }>; jumps: StepJump[] } {
  const safeY0 = clamp(y0, Y0_MIN, Y0_MAX);
  const safeK = sanitizeRateK(k);
  const period = computePeriodT(safeK);
  const factor = safeK > 0 ? 2 : 0.5;

  const markers: Array<{ t: number; y: number }> = [];
  const jumps: StepJump[] = [];

  for (let m = 0; m <= 18; m += 1) {
    const t = m * period;
    if (t > tMax + 1e-6) break;
    const y = safeY0 * Math.exp(safeK * t);
    if (y <= yMax * 1.15) {
      markers.push({ t, y });
    }
    if (m > 0) {
      const tPrev = (m - 1) * period;
      const yPrev = safeY0 * Math.exp(safeK * tPrev);
      if (yPrev <= yMax * 1.05 && y <= yMax * 1.15) {
        jumps.push({
          stepIndex: m - 1,
          tStart: tPrev,
          tEnd: t,
          yStart: yPrev,
          yEnd: y,
          factor,
        });
      }
    }
  }

  return { period, markers, jumps };
}

/**
 * Samples y(t) = y0 * e^(kt) across [tMin, tMax].
 */
export function sampleGrowthDecayCurve(
  y0: number,
  k: number,
  tMin = 0,
  tMax = 10,
  steps = 220,
): Point2D[] {
  const count = Math.max(2, steps);
  const pts: Point2D[] = [];
  for (let i = 0; i <= count; i += 1) {
    const t = tMin + (i / count) * (tMax - tMin);
    pts.push({ x: t, y: evaluateGrowthDecay(y0, k, t).y });
  }
  return pts;
}

/**
 * Evaluates Newton's Law of Cooling: T(t) = Ta + (T0 - Ta) * e^(-kt).
 */
export function evaluateCooling(
  T0: number,
  Ta: number,
  k: number,
  t: number,
): CoolingEval {
  const safeT0 = clamp(T0, T0_MIN, T0_MAX);
  const safeTa = clamp(Ta, TA_MIN, TA_MAX);
  const safeK = clamp(k, COOLING_K_MIN, COOLING_K_MAX);
  const temp = safeTa + (safeT0 - safeTa) * Math.exp(-safeK * t);
  const gap = temp - safeTa;
  const rate = -safeK * gap;
  return {
    t,
    temp,
    ambient: safeTa,
    gap,
    rate,
    timeConstant: 1 / safeK,
    halfGapTime: Math.LN2 / safeK,
  };
}

/**
 * Samples T(t) = Ta + (T0 - Ta) * e^(-kt) across [tMin, tMax].
 */
export function sampleCoolingCurve(
  T0: number,
  Ta: number,
  k: number,
  tMin = 0,
  tMax = 10,
  steps = 220,
): Point2D[] {
  const count = Math.max(2, steps);
  const pts: Point2D[] = [];
  for (let i = 0; i <= count; i += 1) {
    const t = tMin + (i / count) * (tMax - tMin);
    pts.push({ x: t, y: evaluateCooling(T0, Ta, k, t).temp });
  }
  return pts;
}
