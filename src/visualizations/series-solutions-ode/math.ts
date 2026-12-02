import { clamp, type ViewportBounds } from '../shared/plot';

export const SERIES_VIEWPORT: ViewportBounds = {
  xMin: -5.5,
  xMax: 5.5,
  yMin: -3.2,
  yMax: 3.2,
};

export const DEGREE_MIN = 1;
export const DEGREE_MAX = 18;
export const PROBE_X_MIN = -5.0;
export const PROBE_X_MAX = 5.0;

export type SeriesOdePresetId = 'harmonic' | 'airy' | 'gaussian';
export type InitialConditionMode = 'even' | 'odd';

export interface SeriesOdePresetMeta {
  id: SeriesOdePresetId;
  label: string;
  odeTex: string;
  recurrenceTex: string;
  defaultDegree: number;
  defaultProbeX: number;
}

export const SERIES_ODE_PRESETS: SeriesOdePresetMeta[] = [
  {
    id: 'harmonic',
    label: "Harmonic: y'' + y = 0",
    odeTex: String.raw`y'' + y = 0`,
    recurrenceTex: String.raw`a_{n+2} = -\frac{a_n}{(n+2)(n+1)}`,
    defaultDegree: 6,
    defaultProbeX: 3.1,
  },
  {
    id: 'airy',
    label: "Airy: y'' - x y = 0",
    odeTex: String.raw`y'' - x y = 0`,
    recurrenceTex: String.raw`a_{n+3} = \frac{a_n}{(n+3)(n+2)},\; a_2 = 0`,
    defaultDegree: 9,
    defaultProbeX: -2.6,
  },
  {
    id: 'gaussian',
    label: "Gaussian: y'' + 2x y' + 2y = 0",
    odeTex: String.raw`y'' + 2xy' + 2y = 0`,
    recurrenceTex: String.raw`a_{n+2} = -\frac{2\,a_n}{n+2}`,
    defaultDegree: 6,
    defaultProbeX: 1.6,
  },
];

export function getSeriesPresetMeta(id: SeriesOdePresetId): SeriesOdePresetMeta {
  return SERIES_ODE_PRESETS.find((p) => p.id === id) ?? SERIES_ODE_PRESETS[0];
}

export function getInitialConditions(mode: InitialConditionMode): { y0: number; v0: number } {
  return mode === 'even' ? { y0: 1, v0: 0 } : { y0: 0, v0: 1 };
}

/**
 * Generates power series coefficients a_0 .. a_N centered at x = 0.
 */
export function computeSeriesCoefficients(
  preset: SeriesOdePresetId,
  mode: InitialConditionMode,
  degree: number,
): number[] {
  const safeN = clamp(Math.round(degree), DEGREE_MIN, DEGREE_MAX);
  const { y0, v0 } = getInitialConditions(mode);
  const a = new Array<number>(safeN + 1).fill(0);
  a[0] = y0;
  if (safeN >= 1) a[1] = v0;

  if (preset === 'harmonic') {
    for (let n = 0; n + 2 <= safeN; n += 1) {
      a[n + 2] = -a[n] / ((n + 2) * (n + 1));
    }
  } else if (preset === 'airy') {
    if (safeN >= 2) a[2] = 0;
    for (let n = 0; n + 3 <= safeN; n += 1) {
      a[n + 3] = a[n] / ((n + 3) * (n + 2));
    }
  } else {
    // Gaussian: y'' + 2x y' + 2y = 0 => a_{n+2} = -2 a_n / (n + 2)
    for (let n = 0; n + 2 <= safeN; n += 1) {
      a[n + 2] = (-2 * a[n]) / (n + 2);
    }
  }

  return a;
}

/**
 * Evaluates partial sum S_N(x) = sum_{n=0}^N a_n x^n via Horner's method.
 */
export function evaluatePartialSum(coeffs: ReadonlyArray<number>, x: number): number {
  let acc = 0;
  for (let i = coeffs.length - 1; i >= 0; i -= 1) {
    acc = acc * x + coeffs[i];
  }
  return acc;
}

function odeSecondDerivative(
  preset: SeriesOdePresetId,
  x: number,
  y: number,
  yp: number,
): number {
  if (preset === 'harmonic') return -y;
  if (preset === 'airy') return x * y;
  return -2 * x * yp - 2 * y;
}

/**
 * Integrates the ODE with RK4 from x = 0 outward to targetX.
 */
export function evaluateExactODEAt(
  preset: SeriesOdePresetId,
  mode: InitialConditionMode,
  targetX: number,
  stepSize = 0.01,
): number {
  const { y0, v0 } = getInitialConditions(mode);
  if (Math.abs(targetX) < 1e-12) return y0;

  const dir = targetX > 0 ? 1 : -1;
  const dist = Math.abs(targetX);
  const steps = Math.max(1, Math.ceil(dist / stepSize));
  const h = (dir * dist) / steps;

  let x = 0;
  let y = y0;
  let v = v0;

  for (let i = 0; i < steps; i += 1) {
    const k1y = v;
    const k1v = odeSecondDerivative(preset, x, y, v);

    const xMid = x + h * 0.5;
    const y2 = y + k1y * h * 0.5;
    const v2 = v + k1v * h * 0.5;
    const k2y = v2;
    const k2v = odeSecondDerivative(preset, xMid, y2, v2);

    const y3 = y + k2y * h * 0.5;
    const v3 = v + k2v * h * 0.5;
    const k3y = v3;
    const k3v = odeSecondDerivative(preset, xMid, y3, v3);

    const xEnd = x + h;
    const y4 = y + k3y * h;
    const v4 = v + k3v * h;
    const k4y = v4;
    const k4v = odeSecondDerivative(preset, xEnd, y4, v4);

    y += (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    x = xEnd;
  }

  return y;
}

export function sampleExactODECurve(
  preset: SeriesOdePresetId,
  mode: InitialConditionMode,
  bounds: ViewportBounds = SERIES_VIEWPORT,
  stepsPerSide = 140,
): Array<{ x: number; y: number }> {
  const { y0, v0 } = getInitialConditions(mode);

  const march = (limitX: number): Array<{ x: number; y: number }> => {
    const pts: Array<{ x: number; y: number }> = [];
    const h = limitX / stepsPerSide;
    let x = 0;
    let y = y0;
    let v = v0;
    pts.push({ x, y });

    for (let i = 0; i < stepsPerSide; i += 1) {
      const k1y = v;
      const k1v = odeSecondDerivative(preset, x, y, v);
      const xMid = x + h * 0.5;
      const k2y = v + k1v * h * 0.5;
      const k2v = odeSecondDerivative(preset, xMid, y + k1y * h * 0.5, k2y);
      const k3y = v + k2v * h * 0.5;
      const k3v = odeSecondDerivative(preset, xMid, y + k2y * h * 0.5, k3y);
      const xEnd = x + h;
      const k4y = v + k3v * h;
      const k4v = odeSecondDerivative(preset, xEnd, y + k3y * h, k4y);

      y += (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
      v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
      x = xEnd;

      pts.push({
        x,
        y: Math.abs(y) > 60 || !Number.isFinite(y) ? Number.NaN : y,
      });
    }
    return pts;
  };

  const neg = march(bounds.xMin).slice(1).reverse();
  const pos = march(bounds.xMax);
  return [...neg, ...pos];
}

export function sampleSeriesCurve(
  coeffs: ReadonlyArray<number>,
  bounds: ViewportBounds = SERIES_VIEWPORT,
  steps = 280,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = bounds.xMin + (i / steps) * (bounds.xMax - bounds.xMin);
    const y = evaluatePartialSum(coeffs, x);
    pts.push({
      x,
      y: Math.abs(y) > 60 || !Number.isFinite(y) ? Number.NaN : y,
    });
  }
  return pts;
}

export function estimateAgreementHorizon(
  coeffs: ReadonlyArray<number>,
  preset: SeriesOdePresetId,
  mode: InitialConditionMode,
  tolerance = 0.05,
): number {
  const maxCheck = SERIES_VIEWPORT.xMax;
  const step = 0.05;
  for (let r = step; r <= maxCheck; r += step) {
    const errPos = Math.abs(evaluatePartialSum(coeffs, r) - evaluateExactODEAt(preset, mode, r));
    const errNeg = Math.abs(evaluatePartialSum(coeffs, -r) - evaluateExactODEAt(preset, mode, -r));
    if (errPos > tolerance || errNeg > tolerance) {
      return Math.max(0, r - step);
    }
  }
  return maxCheck;
}

export interface NonZeroCoeffItem {
  index: number;
  value: number;
}

export function extractFirstNonZeroCoeffs(
  coeffs: ReadonlyArray<number>,
  maxItems = 6,
): NonZeroCoeffItem[] {
  const items: NonZeroCoeffItem[] = [];
  for (let i = 0; i < coeffs.length; i += 1) {
    if (Math.abs(coeffs[i]) > 1e-12) {
      items.push({ index: i, value: coeffs[i] });
      if (items.length >= maxItems) break;
    }
  }
  return items;
}
