import { clamp, type ViewportBounds } from '../shared/plot';

export interface Point2D {
  x: number;
  y: number;
}

export interface LogRegionEvaluation {
  a: number;
  b: number;
  ab: number;
  lnA: number;
  lnB: number;
  lnAB: number;
  width1B: number;
  widthAAB: number;
  heightAt1: number;
  heightAtB: number;
  heightAtA: number;
  heightAtAB: number;
  widthMultiplier: number;
  heightMultiplier: number;
}

export const LOG_A_MIN = 1.1;
export const LOG_A_MAX = 3.0;
export const LOG_B_MIN = 1.1;
export const LOG_B_MAX = 2.4;

export const LOG_VIEWPORT: ViewportBounds = {
  xMin: -0.35,
  xMax: 7.45,
  yMin: -0.34,
  yMax: 2.6,
};

/**
 * Evaluates 1/t for t > 0, returning NaN at or below zero.
 */
export function reciprocal(t: number): number {
  if (!Number.isFinite(t) || t <= 0) return Number.NaN;
  return 1 / t;
}

/**
 * Clamps parameters a and b to valid domain ranges and computes
 * areas, interval widths, and scaling factors for the ln(ab) = ln a + ln b proof.
 */
export function evaluateLogRegions(a: number, b: number): LogRegionEvaluation {
  const safeA = clamp(a, LOG_A_MIN, LOG_A_MAX);
  const safeB = clamp(b, LOG_B_MIN, LOG_B_MAX);
  const ab = safeA * safeB;
  const lnA = Math.log(safeA);
  const lnB = Math.log(safeB);
  const lnAB = Math.log(ab);

  return {
    a: safeA,
    b: safeB,
    ab,
    lnA,
    lnB,
    lnAB,
    width1B: safeB - 1,
    widthAAB: ab - safeA,
    heightAt1: 1,
    heightAtB: 1 / safeB,
    heightAtA: 1 / safeA,
    heightAtAB: 1 / ab,
    widthMultiplier: safeA,
    heightMultiplier: 1 / safeA,
  };
}

/**
 * Samples the curve y = 1/t across [tStart, tEnd], clipping near the vertical asymptote.
 */
export function sampleReciprocalCurve(
  tStart: number,
  tEnd: number,
  steps = 220,
): Point2D[] {
  const safeStart = Math.max(0.38, tStart);
  const safeEnd = Math.max(safeStart + 1e-4, tEnd);
  const count = Math.max(2, steps);
  const points: Point2D[] = [];

  for (let i = 0; i <= count; i += 1) {
    const t = safeStart + (i / count) * (safeEnd - safeStart);
    points.push({ x: t, y: 1 / t });
  }

  return points;
}

/**
 * Builds polygon vertices enclosing the area under y = 1/t over [tStart, tEnd].
 */
export function buildUnderCurvePolygon(
  tStart: number,
  tEnd: number,
  steps = 72,
): Point2D[] {
  const left = Math.max(1e-4, Math.min(tStart, tEnd));
  const right = Math.max(left, Math.max(tStart, tEnd));
  const count = Math.max(2, steps);
  const pts: Point2D[] = [{ x: left, y: 0 }];

  for (let i = 0; i <= count; i += 1) {
    const t = left + (i / count) * (right - left);
    pts.push({ x: t, y: 1 / t });
  }

  pts.push({ x: right, y: 0 });
  return pts;
}

/**
 * Computes a numerical Riemann midpoint approximation of the integral of 1/t on [tStart, tEnd].
 */
export function integrateReciprocalMidpoint(
  tStart: number,
  tEnd: number,
  slices = 400,
): number {
  if (tStart <= 0 || tEnd <= 0 || tEnd <= tStart) return 0;
  const n = Math.max(1, slices);
  const dt = (tEnd - tStart) / n;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const mid = tStart + (i + 0.5) * dt;
    sum += (1 / mid) * dt;
  }
  return sum;
}
