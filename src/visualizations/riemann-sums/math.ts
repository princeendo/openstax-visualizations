import { clamp, type ViewportBounds } from '../shared/plot';

export type RiemannPresetId = 'parabola' | 'cubic' | 'sine' | 'semicircle';
export type RiemannMethod = 'left' | 'right' | 'midpoint' | 'trapezoid';

export interface RiemannPresetMeta {
  id: RiemannPresetId;
  label: string;
  formulaTex: string;
  defaultA: number;
  defaultB: number;
}

export interface RiemannPartition {
  x0: number;
  x1: number;
  sampleX: number;
  y0: number;
  y1: number;
  sampleY: number;
  area: number;
}

export interface RiemannSummary {
  partitions: RiemannPartition[];
  approximation: number;
  exact: number;
  error: number;
  dx: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export const RIEMANN_VIEWPORT: ViewportBounds = {
  xMin: -3.6,
  xMax: 3.6,
  yMin: -2.5,
  yMax: 3.8,
};

export const RIEMANN_PRESETS: RiemannPresetMeta[] = [
  {
    id: 'parabola',
    label: 'Parabola',
    formulaTex: String.raw`f(x) = 0.35x^2 + 0.5`,
    defaultA: 0,
    defaultB: 2.5,
  },
  {
    id: 'cubic',
    label: 'Cubic (Signed)',
    formulaTex: String.raw`f(x) = 0.25x^3 - 1.1x + 0.3`,
    defaultA: -2.3,
    defaultB: 2.3,
  },
  {
    id: 'sine',
    label: 'Sine Wave',
    formulaTex: String.raw`f(x) = 1.6\sin(x) + 0.4`,
    defaultA: -2.8,
    defaultB: 2.2,
  },
  {
    id: 'semicircle',
    label: 'Semicircle',
    formulaTex: String.raw`f(x) = \sqrt{9 - x^2}`,
    defaultA: -3,
    defaultB: 3,
  },
];

export const RIEMANN_METHODS: Array<{ id: RiemannMethod; label: string }> = [
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'midpoint', label: 'Midpoint' },
  { id: 'trapezoid', label: 'Trapezoid' },
];

export function getRiemannPreset(id: RiemannPresetId): RiemannPresetMeta {
  return RIEMANN_PRESETS.find((p) => p.id === id) ?? RIEMANN_PRESETS[0];
}

/**
 * Evaluates f(x) for the chosen preset.
 */
export function evaluateRiemannFunction(preset: RiemannPresetId, x: number): number {
  switch (preset) {
    case 'parabola':
      return 0.35 * x * x + 0.5;
    case 'cubic':
      return 0.25 * x * x * x - 1.1 * x + 0.3;
    case 'sine':
      return 1.6 * Math.sin(x) + 0.4;
    case 'semicircle':
      return Math.sqrt(Math.max(0, 9 - x * x));
  }
}

/**
 * Evaluates an exact antiderivative F(x) so ∫_a^b f(x) dx = F(b) - F(a).
 */
export function evaluateAntiderivative(preset: RiemannPresetId, x: number): number {
  switch (preset) {
    case 'parabola':
      return (0.35 / 3) * x * x * x + 0.5 * x;
    case 'cubic':
      return (0.25 / 4) * Math.pow(x, 4) - 0.55 * x * x + 0.3 * x;
    case 'sine':
      return -1.6 * Math.cos(x) + 0.4 * x;
    case 'semicircle': {
      const clamped = clamp(x, -3, 3);
      return 0.5 * (clamped * Math.sqrt(Math.max(0, 9 - clamped * clamped)) + 9 * Math.asin(clamped / 3));
    }
  }
}

/**
 * Computes exact signed definite integral ∫_a^b f(x) dx.
 */
export function exactIntegral(preset: RiemannPresetId, a: number, b: number): number {
  return evaluateAntiderivative(preset, b) - evaluateAntiderivative(preset, a);
}

/**
 * Computes Riemann partitions, approximation, exact integral, and absolute error.
 */
export function computeRiemannSum(
  preset: RiemannPresetId,
  a: number,
  b: number,
  n: number,
  method: RiemannMethod,
): RiemannSummary {
  const safeN = Math.max(1, Math.round(n));
  const dx = (b - a) / safeN;
  const partitions: RiemannPartition[] = [];
  let approximation = 0;

  for (let i = 0; i < safeN; i += 1) {
    const x0 = a + i * dx;
    const x1 = a + (i + 1) * dx;
    const y0 = evaluateRiemannFunction(preset, x0);
    const y1 = evaluateRiemannFunction(preset, x1);

    let sampleX = x0;
    let sampleY = y0;
    let area = 0;

    switch (method) {
      case 'left':
        sampleX = x0;
        sampleY = y0;
        area = y0 * dx;
        break;
      case 'right':
        sampleX = x1;
        sampleY = y1;
        area = y1 * dx;
        break;
      case 'midpoint':
        sampleX = 0.5 * (x0 + x1);
        sampleY = evaluateRiemannFunction(preset, sampleX);
        area = sampleY * dx;
        break;
      case 'trapezoid':
        sampleX = 0.5 * (x0 + x1);
        sampleY = 0.5 * (y0 + y1);
        area = sampleY * dx;
        break;
    }

    approximation += area;
    partitions.push({ x0, x1, sampleX, y0, y1, sampleY, area });
  }

  const exact = exactIntegral(preset, a, b);
  return {
    partitions,
    approximation,
    exact,
    error: Math.abs(approximation - exact),
    dx,
  };
}

/**
 * Samples points along f(x) across [xMin, xMax].
 */
export function sampleRiemannCurve(
  preset: RiemannPresetId,
  xMin: number,
  xMax: number,
  steps = 220,
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + (i / steps) * (xMax - xMin);
    pts.push({ x, y: evaluateRiemannFunction(preset, x) });
  }
  return pts;
}
