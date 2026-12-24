import { clamp } from '../shared/plot';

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
  minSampleN: number;
  minLagrangeN: number;
  activeN: number;
  sampleMax: number;
  lagrangeBound: number;
  prevMaxError: number;
}

/**
 * Upper bound on |f(x) - T_n(x)| over [-M, M] from Taylor's Inequality:
 * R_n(M) <= max|f^(n+1)| * M^(n+1) / (n+1)!.
 */
export function computeLagrangeBound(fnId: ToleranceFnId, m: number, degree: number): number {
  const n = Math.max(0, Math.floor(degree));
  const safeM = Math.max(0, m);
  let term = 1;
  for (let k = 1; k <= n + 1; k++) {
    term = (term * safeM) / k;
  }
  const derivBound = fnId === 'sine' ? 1 : Math.exp(safeM);
  return derivBound * term;
}

// Sum the omitted Taylor terms directly. Subtracting nearly equal floating-point
// values of f and T_n would bury tiny remainders in rounding noise.
export function sampleErrors(fnId: ToleranceFnId, m: number, n: number) {
  return Array.from({ length: 161 }, (_, i) => {
    const x = m * ((i - 80) / 80);
    let term = 1;
    let sum = 0;
    for (let j = 1; j <= 64; j++) {
      term *= x / j;
      if (j <= n) continue;
      if (fnId === 'exp') sum += term;
      else if (j % 2 === 1) sum += j % 4 === 1 ? term : -term;
    }
    return { x, error: Math.abs(sum) };
  });
}

export function largestSampledError(fnId: ToleranceFnId, m: number, n: number) {
  return Math.max(...sampleErrors(fnId, m, n).map((v) => v.error));
}
// A decimal slider equality such as 0.8²/2 = 0.32 can differ by one
// floating-point step. Keep the comparison relative to the requested tolerance.
export function meetsBound(bound: number, epsilon: number) {
  return bound <= epsilon || bound - epsilon <= 8 * Number.EPSILON * epsilon;
}

export function evaluateToleranceDesign(
  fnId: ToleranceFnId,
  rawM: number,
  rawEpsilon: number,
  manualDegree?: number | null,
): ToleranceEvaluation {
  const m = clamp(rawM, TOLERANCE_M_MIN, TOLERANCE_M_MAX);
  const epsilon = clamp(rawEpsilon, TOLERANCE_EPS_MIN, TOLERANCE_EPS_MAX);

  let minSampleN = TOLERANCE_MAX_N;
  for (let n = 0; n <= TOLERANCE_MAX_N; n++) {
    if (largestSampledError(fnId, m, n) <= epsilon) {
      minSampleN = n;
      break;
    }
  }

  let minLagrangeN = TOLERANCE_MAX_N;
  for (let n = 0; n <= TOLERANCE_MAX_N; n++) {
    if (meetsBound(computeLagrangeBound(fnId, m, n), epsilon)) {
      minLagrangeN = n;
      break;
    }
  }

  const activeN =
    manualDegree != null ? Math.round(clamp(manualDegree, 0, TOLERANCE_MAX_N)) : minSampleN;

  const sampleMax = largestSampledError(fnId, m, activeN);
  const lagrangeBound = computeLagrangeBound(fnId, m, activeN);
  const prevMaxError = activeN > 0 ? largestSampledError(fnId, m, activeN - 1) : sampleMax;

  return {
    fnId,
    m,
    epsilon,
    minSampleN,
    minLagrangeN,
    activeN,
    sampleMax,
    lagrangeBound,
    prevMaxError,
  };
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
export function evalIntegrandTaylor(id: NonElemIntegralId, terms: number, t: number): number {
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
 * Estimates the definite integral \int_0^x g(t) dt via composite Simpson's rule.
 */
export function numericalIntegral(id: NonElemIntegralId, x: number): number {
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
export function evalIntegralTaylor(id: NonElemIntegralId, terms: number, x: number): number {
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
