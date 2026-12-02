import { clamp, formatNum, type ViewportBounds } from '../shared/plot';

export type TaylorPresetId = 'sine' | 'cosine' | 'exp' | 'runge';

export interface TaylorPresetMeta {
  id: TaylorPresetId;
  label: string;
  formulaTex: string;
  defaultA: number;
  defaultX: number;
  defaultDegree: number;
  fn: (x: number) => number;
}

export const TAYLOR_VIEWPORT: ViewportBounds = {
  xMin: -4.2,
  xMax: 4.2,
  yMin: -2.6,
  yMax: 3.0,
};

export const TAYLOR_MAX_DEGREE = 11;
export const TAYLOR_A_MIN = -3.0;
export const TAYLOR_A_MAX = 3.0;
export const TAYLOR_X_MIN = -3.8;
export const TAYLOR_X_MAX = 3.8;

export const TAYLOR_PRESETS: TaylorPresetMeta[] = [
  {
    id: 'sine',
    label: 'sin(x)',
    formulaTex: String.raw`f(x) = \sin(x)`,
    defaultA: 0,
    defaultX: 2.2,
    defaultDegree: 3,
    fn: (x) => Math.sin(x),
  },
  {
    id: 'cosine',
    label: 'cos(x)',
    formulaTex: String.raw`f(x) = \cos(x)`,
    defaultA: 0,
    defaultX: 2.0,
    defaultDegree: 4,
    fn: (x) => Math.cos(x),
  },
  {
    id: 'exp',
    label: 'e^(0.7x)',
    formulaTex: String.raw`f(x) = e^{0.7x}`,
    defaultA: 0,
    defaultX: 1.8,
    defaultDegree: 3,
    fn: (x) => Math.exp(0.7 * x),
  },
  {
    id: 'runge',
    label: '1/(1 + x²)',
    formulaTex: String.raw`f(x) = \frac{1}{1 + x^2}`,
    defaultA: 0,
    defaultX: 1.35,
    defaultDegree: 6,
    fn: (x) => 1 / (1 + x * x),
  },
];

export function getTaylorPreset(id: TaylorPresetId): TaylorPresetMeta {
  return TAYLOR_PRESETS.find((p) => p.id === id) ?? TAYLOR_PRESETS[0];
}

export function clampTaylorInputs(a: number, degree: number, x: number) {
  return {
    a: clamp(a, TAYLOR_A_MIN, TAYLOR_A_MAX),
    degree: Math.round(clamp(degree, 0, TAYLOR_MAX_DEGREE)),
    x: clamp(x, TAYLOR_X_MIN, TAYLOR_X_MAX),
  };
}

/**
 * Computes exact Taylor coefficients c_k = f^(k)(a) / k! for k = 0..maxDegree.
 */
export function computeTaylorCoefficients(
  preset: TaylorPresetId,
  a: number,
  maxDegree = TAYLOR_MAX_DEGREE,
): number[] {
  const safeDegree = Math.max(0, Math.floor(maxDegree));
  const coeffs: number[] = new Array(safeDegree + 1).fill(0);

  if (preset === 'sine' || preset === 'cosine') {
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    let fact = 1;
    for (let k = 0; k <= safeDegree; k++) {
      if (k > 1) fact *= k;
      const mod = k % 4;
      let deriv: number;
      if (preset === 'sine') {
        deriv = mod === 0 ? sinA : mod === 1 ? cosA : mod === 2 ? -sinA : -cosA;
      } else {
        deriv = mod === 0 ? cosA : mod === 1 ? -sinA : mod === 2 ? -cosA : sinA;
      }
      coeffs[k] = deriv / fact;
    }
    return coeffs;
  }

  if (preset === 'exp') {
    const rate = 0.7;
    const base = Math.exp(rate * a);
    let term = base;
    coeffs[0] = term;
    for (let k = 1; k <= safeDegree; k++) {
      term = (term * rate) / k;
      coeffs[k] = term;
    }
    return coeffs;
  }

  // Runge function f(a + h) = 1 / ((1 + a^2) + 2*a*h + h^2)
  // Matching powers of h yields an exact linear recurrence for c_k.
  const denom = 1 + a * a;
  coeffs[0] = 1 / denom;
  if (safeDegree >= 1) {
    coeffs[1] = (-2 * a * coeffs[0]) / denom;
  }
  for (let k = 2; k <= safeDegree; k++) {
    coeffs[k] = -(2 * a * coeffs[k - 1] + coeffs[k - 2]) / denom;
  }
  return coeffs;
}

/**
 * Evaluates T_n(x; a) = sum_{k=0}^n c_k (x - a)^k via Horner's method.
 */
export function evaluateTaylorPolynomial(
  coeffs: ReadonlyArray<number>,
  a: number,
  degree: number,
  x: number,
): number {
  const n = Math.min(Math.max(0, Math.floor(degree)), coeffs.length - 1);
  if (n < 0) return 0;
  const h = x - a;
  let acc = coeffs[n];
  for (let k = n - 1; k >= 0; k--) {
    acc = acc * h + coeffs[k];
  }
  return acc;
}

/**
 * Radius of convergence around center a (Infinity for entire functions,
 * sqrt(1 + a^2) for 1/(1+x^2) due to complex poles at +-i).
 */
export function getConvergenceRadius(preset: TaylorPresetId, a: number): number {
  if (preset === 'runge') {
    return Math.hypot(1, a);
  }
  return Infinity;
}

export interface TaylorEvaluation {
  preset: TaylorPresetId;
  a: number;
  degree: number;
  x: number;
  fa: number;
  fx: number;
  tnx: number;
  error: number;
  lastCoeff: number;
  lastTermValue: number;
  isZeroTerm: boolean;
  convergenceRadius: number;
  insideConvergence: boolean;
  coeffs: number[];
}

export function evaluateTaylorComparison(
  preset: TaylorPresetId,
  rawA: number,
  rawDegree: number,
  rawX: number,
): TaylorEvaluation {
  const { a, degree, x } = clampTaylorInputs(rawA, rawDegree, rawX);
  const meta = getTaylorPreset(preset);
  const coeffs = computeTaylorCoefficients(preset, a, TAYLOR_MAX_DEGREE);
  const fa = meta.fn(a);
  const fx = meta.fn(x);
  const tnx = evaluateTaylorPolynomial(coeffs, a, degree, x);
  const error = Math.abs(fx - tnx);
  const lastCoeff = coeffs[degree] ?? 0;
  const lastTermValue = lastCoeff * Math.pow(x - a, degree);
  const isZeroTerm = Math.abs(lastCoeff) < 1e-12;
  const convergenceRadius = getConvergenceRadius(preset, a);
  const insideConvergence =
    !Number.isFinite(convergenceRadius) || Math.abs(x - a) < convergenceRadius - 1e-9;

  return {
    preset,
    a,
    degree,
    x,
    fa,
    fx,
    tnx,
    error,
    lastCoeff,
    lastTermValue,
    isZeroTerm,
    convergenceRadius,
    insideConvergence,
    coeffs,
  };
}

export function sampleTargetCurve(
  preset: TaylorPresetId,
  bounds: ViewportBounds = TAYLOR_VIEWPORT,
  samples = 240,
): Array<{ x: number; y: number }> {
  const meta = getTaylorPreset(preset);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i++) {
    const x = bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / samples;
    pts.push({ x, y: meta.fn(x) });
  }
  return pts;
}

export function sampleTaylorCurve(
  coeffs: ReadonlyArray<number>,
  a: number,
  degree: number,
  bounds: ViewportBounds = TAYLOR_VIEWPORT,
  samples = 240,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i++) {
    const x = bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / samples;
    const y = evaluateTaylorPolynomial(coeffs, a, degree, x);
    // Guard extreme values outside the canvas so SVG path coordinates remain bounded
    pts.push({ x, y: Math.abs(y) > 40 ? Number.NaN : y });
  }
  return pts;
}

/**
 * Formats the first few nonzero terms of T_n(x; a) as a concise KaTeX string.
 */
export function buildTaylorPolynomialTex(
  coeffs: ReadonlyArray<number>,
  a: number,
  degree: number,
): string {
  const maxShown = 3;
  const terms: string[] = [];
  let nonzeroCount = 0;
  const aZero = Math.abs(a) < 0.015;
  const factor = aZero
    ? 'x'
    : a > 0
      ? `(x - ${formatNum(a, 2)})`
      : `(x + ${formatNum(-a, 2)})`;

  for (let k = 0; k <= degree; k++) {
    const c = coeffs[k] ?? 0;
    if (Math.abs(c) < 1e-6) continue;
    nonzeroCount++;
    if (terms.length >= maxShown) continue;

    const absC = Math.abs(c);
    const sign = c >= 0 ? (terms.length === 0 ? '' : ' + ') : terms.length === 0 ? '-' : ' - ';
    const coeffStr =
      k > 0 && Math.abs(absC - 1) < 1e-4 ? '' : formatNum(absC, absC < 0.05 ? 3 : 2);
    const powStr = k === 0 ? '' : k === 1 ? factor : `${factor}^{${k}}`;
    terms.push(`${sign}${coeffStr}${powStr}`);
  }

  if (terms.length === 0) return `T_{${degree}}(x) = 0`;
  const suffix = nonzeroCount > maxShown ? String.raw` + \cdots` : '';
  return `T_{${degree}}(x) = ${terms.join('')}${suffix}`;
}
