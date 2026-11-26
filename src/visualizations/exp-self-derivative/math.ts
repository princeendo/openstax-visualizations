import { clamp, type ViewportBounds } from '../shared/plot';

export type ExpModeId = 'exp' | 'ln';

export interface ExpEvalResult {
  x0: number;
  y: number;
  derivative: number;
  ratio: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export const EXP_VIEWPORT: ViewportBounds = {
  xMin: -2.6,
  xMax: 2.6,
  yMin: -0.6,
  yMax: 7.5,
};

export const LN_VIEWPORT: ViewportBounds = {
  xMin: -0.5,
  xMax: 5.5,
  yMin: -2.4,
  yMax: 4.4,
};

export const EXP_BASE_MIN = 1.2;
export const EXP_BASE_MAX = 4.0;
export const EXP_X0_MIN = -2.3;
export const EXP_X0_MAX = 2.1;
export const LN_X0_MIN = 0.25;
export const LN_X0_MAX = 5.0;

/**
 * Evaluates b^x and its derivative (ln b) * b^x at x0.
 */
export function evaluateExponential(base: number, x0: number): ExpEvalResult {
  const safeBase = clamp(base, EXP_BASE_MIN, EXP_BASE_MAX);
  const lnB = Math.log(safeBase);
  const y = Math.pow(safeBase, x0);
  const derivative = lnB * y;
  return {
    x0,
    y,
    derivative,
    ratio: lnB,
  };
}

/**
 * Evaluates ln(x) and its derivative 1/x at x0 > 0.
 */
export function evaluateNaturalLog(x0: number): ExpEvalResult {
  const safeX = Math.max(1e-4, x0);
  const y = Math.log(safeX);
  const derivative = 1 / safeX;
  return {
    x0: safeX,
    y,
    derivative,
    ratio: derivative,
  };
}

/**
 * Checks whether the current base b is snapped to Euler's number e within tolerance.
 */
export function isBaseEuler(base: number, tolerance = 0.008): boolean {
  return Math.abs(base - Math.E) <= tolerance;
}

/**
 * Samples points along y = b^x and y = (ln b) * b^x.
 */
export function sampleExponentialCurves(
  base: number,
  xMin: number,
  xMax: number,
  steps = 200,
): { valuePoints: Point2D[]; derivativePoints: Point2D[] } {
  const safeBase = clamp(base, EXP_BASE_MIN, EXP_BASE_MAX);
  const lnB = Math.log(safeBase);
  const valuePoints: Point2D[] = [];
  const derivativePoints: Point2D[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + (i / steps) * (xMax - xMin);
    const y = Math.pow(safeBase, x);
    valuePoints.push({ x, y });
    derivativePoints.push({ x, y: lnB * y });
  }

  return { valuePoints, derivativePoints };
}

/**
 * Samples points along y = ln(x) and y = 1/x for x > 0.
 */
export function sampleNaturalLogCurves(
  xMin: number,
  xMax: number,
  steps = 220,
): { valuePoints: Point2D[]; derivativePoints: Point2D[] } {
  const start = Math.max(0.06, xMin);
  const end = Math.max(start + 0.1, xMax);
  const valuePoints: Point2D[] = [];
  const derivativePoints: Point2D[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const x = start + (i / steps) * (end - start);
    valuePoints.push({ x, y: Math.log(x) });
    derivativePoints.push({ x, y: 1 / x });
  }

  return { valuePoints, derivativePoints };
}

/**
 * Computes endpoints of the tangent line y = y0 + slope * (x - x0) across [xMin, xMax].
 */
export function computeTangentEndpoints(
  x0: number,
  y0: number,
  slope: number,
  xMin: number,
  xMax: number,
): { x1: number; y1: number; x2: number; y2: number } {
  return {
    x1: xMin,
    y1: y0 + slope * (xMin - x0),
    x2: xMax,
    y2: y0 + slope * (xMax - x0),
  };
}
