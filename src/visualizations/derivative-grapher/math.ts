import type { ViewportBounds } from '../shared/plot';

export type DerivativePresetId = 'cubic' | 'sine' | 'quartic' | 'parabola';

export interface DerivativePreset {
  id: DerivativePresetId;
  label: string;
  formulaTex: string;
  derivativeTex: string;
  xMin: number;
  xMax: number;
  fBounds: ViewportBounds;
  dfBounds: ViewportBounds;
  note: string;
}

export interface FunctionEval {
  y: number;
  dy: number;
  ddy: number;
}

export type PointBehavior =
  | 'local-max'
  | 'local-min'
  | 'inflection'
  | 'increasing'
  | 'decreasing';

export const DERIVATIVE_PRESETS: DerivativePreset[] = [
  {
    id: 'cubic',
    label: 'Cubic',
    formulaTex: String.raw`f(x) = 0.25x^3 - 1.2x + 0.5`,
    derivativeTex: String.raw`f'(x) = 0.75x^2 - 1.2`,
    xMin: -2.8,
    xMax: 2.8,
    fBounds: { xMin: -2.8, xMax: 2.8, yMin: -2.4, yMax: 3.2 },
    dfBounds: { xMin: -2.8, xMax: 2.8, yMin: -2.2, yMax: 5.2 },
    note: 'Peaks and valleys on f(x) line up directly with zeros of f′(x).',
  },
  {
    id: 'sine',
    label: 'Sine Wave',
    formulaTex: String.raw`f(x) = 1.5\sin(x)`,
    derivativeTex: String.raw`f'(x) = 1.5\cos(x)`,
    xMin: -3.5,
    xMax: 3.5,
    fBounds: { xMin: -3.5, xMax: 3.5, yMin: -2.1, yMax: 2.1 },
    dfBounds: { xMin: -3.5, xMax: 3.5, yMin: -2.1, yMax: 2.1 },
    note: 'Steepest upward crossing at x = 0 traces the peak of 1.5 cos(x).',
  },
  {
    id: 'quartic',
    label: 'Quartic W',
    formulaTex: String.raw`f(x) = 0.15x^4 - 0.9x^2 + 1`,
    derivativeTex: String.raw`f'(x) = 0.6x^3 - 1.8x`,
    xMin: -2.4,
    xMax: 2.4,
    fBounds: { xMin: -2.4, xMax: 2.4, yMin: -1.0, yMax: 2.2 },
    dfBounds: { xMin: -2.4, xMax: 2.4, yMin: -4.2, yMax: 4.2 },
    note: 'Two valleys, one central peak, and inflection points at x = ±1.',
  },
  {
    id: 'parabola',
    label: 'Parabola',
    formulaTex: String.raw`f(x) = 0.5x^2 - 1`,
    derivativeTex: String.raw`f'(x) = x`,
    xMin: -3.0,
    xMax: 3.0,
    fBounds: { xMin: -3.0, xMax: 3.0, yMin: -1.6, yMax: 4.0 },
    dfBounds: { xMin: -3.0, xMax: 3.0, yMin: -3.6, yMax: 3.6 },
    note: 'Slope increases at a steady unit rate, tracing the straight line f′(x) = x.',
  },
];

export function getDerivativePreset(id: DerivativePresetId): DerivativePreset {
  return DERIVATIVE_PRESETS.find((p) => p.id === id) ?? DERIVATIVE_PRESETS[0];
}

export function evaluateFunction(preset: DerivativePresetId, x: number): FunctionEval {
  switch (preset) {
    case 'cubic': {
      const y = 0.25 * x * x * x - 1.2 * x + 0.5;
      const dy = 0.75 * x * x - 1.2;
      const ddy = 1.5 * x;
      return { y, dy, ddy };
    }
    case 'sine': {
      const y = 1.5 * Math.sin(x);
      const dy = 1.5 * Math.cos(x);
      const ddy = -1.5 * Math.sin(x);
      return { y, dy, ddy };
    }
    case 'quartic': {
      const x2 = x * x;
      const y = 0.15 * x2 * x2 - 0.9 * x2 + 1;
      const dy = 0.6 * x2 * x - 1.8 * x;
      const ddy = 1.8 * x2 - 1.8;
      return { y, dy, ddy };
    }
    case 'parabola': {
      const y = 0.5 * x * x - 1;
      const dy = x;
      const ddy = 1;
      return { y, dy, ddy };
    }
  }
}

export function sampleFunctionCurve(
  preset: DerivativePresetId,
  xMin: number,
  xMax: number,
  steps = 200,
): Array<{ x: number; y: number }> {
  const count = Math.max(8, steps);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= count; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / count;
    pts.push({ x, y: evaluateFunction(preset, x).y });
  }
  return pts;
}

export function sampleDerivativeCurve(
  preset: DerivativePresetId,
  xMin: number,
  xMax: number,
  steps = 200,
): Array<{ x: number; y: number }> {
  const count = Math.max(8, steps);
  const pts: Array<{ x: number; y: number }> = [];
  if (xMax <= xMin) {
    pts.push({ x: xMin, y: evaluateFunction(preset, xMin).dy });
    return pts;
  }
  for (let i = 0; i <= count; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / count;
    pts.push({ x, y: evaluateFunction(preset, x).dy });
  }
  return pts;
}

/** Exact x-locations in the preset domain where f'(x) = 0. */
export function findCriticalPoints(preset: DerivativePresetId): number[] {
  switch (preset) {
    case 'cubic': {
      const root = Math.sqrt(1.6);
      return [-root, root];
    }
    case 'sine': {
      const halfPi = Math.PI / 2;
      return [-halfPi, halfPi];
    }
    case 'quartic': {
      const root = Math.sqrt(3);
      return [-root, 0, root];
    }
    case 'parabola':
      return [0];
  }
}

/** Exact x-locations in the preset domain where f''(x) = 0. */
export function findInflectionPoints(preset: DerivativePresetId): number[] {
  switch (preset) {
    case 'cubic':
      return [0];
    case 'sine':
      return [-Math.PI, 0, Math.PI];
    case 'quartic':
      return [-1, 1];
    case 'parabola':
      return [];
  }
}

export function classifyPointBehavior(
  preset: DerivativePresetId,
  x: number,
  tolerance = 0.08,
): PointBehavior {
  const crit = findCriticalPoints(preset);
  for (const cx of crit) {
    if (Math.abs(x - cx) <= tolerance) {
      const { ddy } = evaluateFunction(preset, cx);
      if (ddy < -1e-6) return 'local-max';
      if (ddy > 1e-6) return 'local-min';
    }
  }

  const inflections = findInflectionPoints(preset);
  for (const ix of inflections) {
    if (Math.abs(x - ix) <= tolerance) {
      return 'inflection';
    }
  }

  const { dy } = evaluateFunction(preset, x);
  return dy >= 0 ? 'increasing' : 'decreasing';
}
