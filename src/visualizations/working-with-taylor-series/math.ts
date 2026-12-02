import { clamp, type ViewportBounds } from '../shared/plot';

export type WorkingTaylorMode = 'tolerance' | 'integrals';
export type ToleranceFnId = 'sine' | 'exp';
export type NonElemIntegralId = 'gaussian' | 'sinc';

export const TOLERANCE_M_MIN = 0.5;
export const TOLERANCE_M_MAX = 3.2;
export const TOLERANCE_EPS_MIN = 0.001;
export const TOLERANCE_EPS_MAX = 0.5;
export const TOLERANCE_MAX_N = 25;

export const INTEGRAL_X_MIN = -2.8;
export const INTEGRAL_X_MAX = 2.8;
export const INTEGRAL_MIN_TERMS = 1;
export const INTEGRAL_MAX_TERMS = 8;

export interface ToleranceEvaluation {
  fnId: ToleranceFnId;
  m: number;
  epsilon: number;
  minActualN: number;
  minLagrangeN: number;
  activeN: number;
  actualMaxError: number;
  lagrangeBound: number;
  prevMaxError: number;
}

export function evalTargetFn(fnId: ToleranceFnId, x: number): number {
  return fnId === 'sine' ? Math.sin(x) : Math.exp(x);
}

/**
 * Evaluates Maclaurin polynomial T_n(x) for sin(x) or e^x at a = 0.
 */
export function evalMaclaurin(fnId: ToleranceFnId, degree: number, x: number): number {
  const n = Math.max(0, Math.floor(degree));
  if (fnId === 'exp') {
    let sum = 1;
    let term = 1;
    for (let k = 1; k <= n; k++) {
      term = (term * x) / k;
      sum += term;
    }
    return sum;
  }

  // sin(x): x - x^3/3! + x^5/5! - ...
  if (n === 0) return 0;
  let sum = x;
  let term = x;
  for (let k = 3; k <= n; k += 2) {
    term = (-term * x * x) / ((k - 1) * k);
    sum += term;
  }
  return sum;
}

/**
 * Upper bound on |f(x) - T_n(x)| over [-M, M] from Taylor's Inequality:
 * R_n(M) <= max|f^(n+1)| * M^(n+1) / (n+1)!.
 */
export function computeLagrangeBound(
  fnId: ToleranceFnId,
  m: number,
  degree: number,
): number {
  const n = Math.max(0, Math.floor(degree));
  const safeM = Math.max(0, m);
  let term = 1;
  for (let k = 1; k <= n + 1; k++) {
    term = (term * safeM) / k;
  }
  const derivBound = fnId === 'sine' ? 1 : Math.exp(safeM);
  return derivBound * term;
}

/**
 * Numerically finds max_{x in [-M, M]} |f(x) - T_n(x)|.
 */
export function computeActualMaxError(
  fnId: ToleranceFnId,
  m: number,
  degree: number,
  samples = 160,
): number {
  const safeM = Math.max(0, m);
  let maxErr = 0;
  for (let i = 0; i <= samples; i++) {
    const x = -safeM + (2 * safeM * i) / samples;
    const err = Math.abs(evalTargetFn(fnId, x) - evalMaclaurin(fnId, degree, x));
    if (err > maxErr) maxErr = err;
  }
  return maxErr;
}

export function evaluateToleranceDesign(
  fnId: ToleranceFnId,
  rawM: number,
  rawEpsilon: number,
  manualDegree?: number | null,
): ToleranceEvaluation {
  const m = clamp(rawM, TOLERANCE_M_MIN, TOLERANCE_M_MAX);
  const epsilon = clamp(rawEpsilon, TOLERANCE_EPS_MIN, TOLERANCE_EPS_MAX);

  let minActualN = TOLERANCE_MAX_N;
  for (let n = 0; n <= TOLERANCE_MAX_N; n++) {
    if (computeActualMaxError(fnId, m, n) <= epsilon) {
      minActualN = n;
      break;
    }
  }

  let minLagrangeN = TOLERANCE_MAX_N;
  for (let n = 0; n <= TOLERANCE_MAX_N; n++) {
    if (computeLagrangeBound(fnId, m, n) <= epsilon) {
      minLagrangeN = n;
      break;
    }
  }

  const activeN =
    manualDegree != null
      ? Math.round(clamp(manualDegree, 0, TOLERANCE_MAX_N))
      : minActualN;

  const actualMaxError = computeActualMaxError(fnId, m, activeN);
  const lagrangeBound = computeLagrangeBound(fnId, m, activeN);
  const prevMaxError =
    activeN > 0 ? computeActualMaxError(fnId, m, activeN - 1) : actualMaxError;

  return {
    fnId,
    m,
    epsilon,
    minActualN,
    minLagrangeN,
    activeN,
    actualMaxError,
    lagrangeBound,
    prevMaxError,
  };
}

export function getTolerancePlotViewport(epsilon: number): ViewportBounds {
  const yHalf = Math.max(epsilon * 1.85, 0.004);
  return {
    xMin: -3.5,
    xMax: 3.5,
    yMin: -yHalf,
    yMax: yHalf,
  };
}

export function sampleErrorCurves(
  fnId: ToleranceFnId,
  degree: number,
  xMin: number,
  xMax: number,
  samples = 240,
): {
  absPoints: Array<{ x: number; y: number }>;
  signedPoints: Array<{ x: number; y: number }>;
} {
  const absPoints: Array<{ x: number; y: number }> = [];
  const signedPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i++) {
    const x = xMin + ((xMax - xMin) * i) / samples;
    const diff = evalTargetFn(fnId, x) - evalMaclaurin(fnId, degree, x);
    absPoints.push({ x, y: Math.abs(diff) });
    signedPoints.push({ x, y: diff });
  }
  return { absPoints, signedPoints };
}

// --- Mode 2: Non-elementary integrals ---

export function evalNonElemIntegrand(id: NonElemIntegralId, t: number): number {
  if (id === 'gaussian') {
    return Math.exp(-t * t);
  }
  return Math.abs(t) < 1e-6 ? 1 - (t * t) / 6 + (t * t * t * t) / 120 : Math.sin(t) / t;
}

/**
 * Evaluates the K-term Maclaurin polynomial of the integrand (powers t^0 .. t^(2K-2)).
 */
export function evalIntegrandTaylor(
  id: NonElemIntegralId,
  terms: number,
  t: number,
): number {
  const K = Math.round(clamp(terms, INTEGRAL_MIN_TERMS, INTEGRAL_MAX_TERMS));
  const t2 = t * t;
  let sum = 0;

  if (id === 'gaussian') {
    let term = 1;
    for (let k = 0; k < K; k++) {
      if (k > 0) term = (-term * t2) / k;
      sum += term;
    }
    return sum;
  }

  // sin(t)/t = sum_{k=0}^{K-1} (-1)^k t^(2k) / (2k+1)!
  let term = 1;
  for (let k = 0; k < K; k++) {
    if (k > 0) term = (-term * t2) / (2 * k * (2 * k + 1));
    sum += term;
  }
  return sum;
}

/**
 * Evaluates exact definite integral \int_0^x g(t) dt via composite Simpson's rule.
 */
export function evalExactIntegral(id: NonElemIntegralId, x: number): number {
  if (Math.abs(x) < 1e-12) return 0;
  const steps = 180; // even
  const h = x / steps;
  let sum = evalNonElemIntegrand(id, 0) + evalNonElemIntegrand(id, x);
  for (let i = 1; i < steps; i++) {
    const t = i * h;
    sum += (i % 2 === 0 ? 2 : 4) * evalNonElemIntegrand(id, t);
  }
  return (sum * h) / 3;
}

/**
 * Evaluates term-by-term integrated Taylor polynomial \int_0^x T(t) dt (K terms).
 */
export function evalIntegralTaylor(
  id: NonElemIntegralId,
  terms: number,
  x: number,
): number {
  const K = Math.round(clamp(terms, INTEGRAL_MIN_TERMS, INTEGRAL_MAX_TERMS));
  const x2 = x * x;
  let sum = 0;

  if (id === 'gaussian') {
    let base = x; // (-1)^k x^(2k+1) / k!
    for (let k = 0; k < K; k++) {
      if (k > 0) base = (-base * x2) / k;
      sum += base / (2 * k + 1);
    }
    return sum;
  }

  // \int_0^x sin(t)/t dt = sum_{k=0}^{K-1} (-1)^k x^(2k+1) / ((2k+1)*(2k+1)!)
  let base = x; // (-1)^k x^(2k+1) / (2k+1)!
  for (let k = 0; k < K; k++) {
    if (k > 0) base = (-base * x2) / (2 * k * (2 * k + 1));
    sum += base / (2 * k + 1);
  }
  return sum;
}

export function getIntegralViewports(id: NonElemIntegralId): {
  integrand: ViewportBounds;
  integral: ViewportBounds;
} {
  if (id === 'gaussian') {
    return {
      integrand: { xMin: -3.0, xMax: 3.0, yMin: -0.35, yMax: 1.25 },
      integral: { xMin: -3.0, xMax: 3.0, yMin: -1.15, yMax: 1.15 },
    };
  }
  return {
    integrand: { xMin: -3.0, xMax: 3.0, yMin: -0.35, yMax: 1.25 },
    integral: { xMin: -3.0, xMax: 3.0, yMin: -2.15, yMax: 2.15 },
  };
}
