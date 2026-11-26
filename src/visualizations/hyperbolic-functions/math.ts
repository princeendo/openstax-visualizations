import { clamp, type ViewportBounds } from '../shared/plot';

export interface Point2D {
  x: number;
  y: number;
}

export interface HyperbolicEval {
  t: number;
  cosh: number;
  sinh: number;
  tanh: number;
  halfExpPos: number;
  halfExpNeg: number;
  sectorAreaSigned: number;
  sectorAreaAbs: number;
  identityResidual: number;
}

export const HYPERBOLA_T_MIN = -1.8;
export const HYPERBOLA_T_MAX = 1.8;

export const PANE_WIDTH = 385;
export const PANE_HEIGHT = 520;
export const RIGHT_PANE_OFFSET_X = 415;

// Isotropic 1:1 viewport for the left pane so x^2 + y^2 = 1 renders as a true circle
const LEFT_X_SPAN = 4.8;
const LEFT_Y_HALF = (LEFT_X_SPAN * (PANE_HEIGHT / PANE_WIDTH)) / 2;

export const LEFT_HYPERBOLA_VIEWPORT: ViewportBounds = {
  xMin: -1.35,
  xMax: 3.45,
  yMin: -LEFT_Y_HALF,
  yMax: LEFT_Y_HALF,
};

export const RIGHT_GRAPH_VIEWPORT: ViewportBounds = {
  xMin: -2.15,
  xMax: 2.15,
  yMin: -2.6,
  yMax: 3.6,
};

/**
 * Evaluates cosh(t), sinh(t), tanh(t), catenary exponentials, and sector area t/2.
 */
export function evaluateHyperbolic(t: number): HyperbolicEval {
  const safeT = clamp(t, HYPERBOLA_T_MIN, HYPERBOLA_T_MAX);
  const cosh = Math.cosh(safeT);
  const sinh = Math.sinh(safeT);
  const tanh = Math.tanh(safeT);
  const halfExpPos = 0.5 * Math.exp(safeT);
  const halfExpNeg = 0.5 * Math.exp(-safeT);

  return {
    t: safeT,
    cosh,
    sinh,
    tanh,
    halfExpPos,
    halfExpNeg,
    sectorAreaSigned: safeT / 2,
    sectorAreaAbs: Math.abs(safeT) / 2,
    identityResidual: cosh * cosh - sinh * sinh - 1,
  };
}

/**
 * Samples the right branch of the unit hyperbola x^2 - y^2 = 1 via (cosh u, sinh u).
 */
export function sampleUnitHyperbola(
  uMin = -1.88,
  uMax = 1.88,
  steps = 160,
): Point2D[] {
  const count = Math.max(2, steps);
  const pts: Point2D[] = [];
  for (let i = 0; i <= count; i += 1) {
    const u = uMin + (i / count) * (uMax - uMin);
    pts.push({ x: Math.cosh(u), y: Math.sinh(u) });
  }
  return pts;
}

/**
 * Samples the comparison unit circle x^2 + y^2 = 1.
 */
export function sampleUnitCircle(steps = 140): Point2D[] {
  const count = Math.max(8, steps);
  const pts: Point2D[] = [];
  for (let i = 0; i <= count; i += 1) {
    const theta = (i / count) * Math.PI * 2;
    pts.push({ x: Math.cos(theta), y: Math.sin(theta) });
  }
  return pts;
}

/**
 * Builds polygon vertices for the hyperbolic sector from origin to (1, 0) and P = (cosh t, sinh t).
 */
export function buildHyperbolicSectorPolygon(t: number, steps = 64): Point2D[] {
  const safeT = clamp(t, HYPERBOLA_T_MIN, HYPERBOLA_T_MAX);
  const count = Math.max(2, steps);
  const pts: Point2D[] = [{ x: 0, y: 0 }];
  for (let i = 0; i <= count; i += 1) {
    const u = (i / count) * safeT;
    pts.push({ x: Math.cosh(u), y: Math.sinh(u) });
  }
  return pts;
}

/**
 * Computes signed polygon area via the shoelace formula (positive for t > 0).
 */
export function computePolygonSignedArea(points: ReadonlyArray<Point2D>): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    sum += p1.x * p2.y - p2.x * p1.y;
  }
  return 0.5 * sum;
}

/**
 * Samples a single-variable function across [tMin, tMax].
 */
export function sampleFunctionCurve(
  fn: (t: number) => number,
  tMin: number,
  tMax: number,
  steps = 200,
): Point2D[] {
  const count = Math.max(2, steps);
  const pts: Point2D[] = [];
  for (let i = 0; i <= count; i += 1) {
    const t = tMin + (i / count) * (tMax - tMin);
    pts.push({ x: t, y: fn(t) });
  }
  return pts;
}

/**
 * Maps a y-coordinate on the unit hyperbola back to parameter t = asinh(y), clamped.
 */
export function hyperbolaYToParamT(wy: number): number {
  return clamp(Math.asinh(wy), HYPERBOLA_T_MIN, HYPERBOLA_T_MAX);
}
