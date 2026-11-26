import { clamp, type ViewportBounds } from '../shared/plot';

export type ArcLengthPresetId = 'sine' | 'parabola' | 'semicircle' | 'catenary';

export interface ArcLengthPresetMeta {
  id: ArcLengthPresetId;
  label: string;
  formulaTex: string;
  domainMin: number;
  domainMax: number;
  defaultA: number;
  defaultB: number;
  viewport: ViewportBounds;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface ChordSegment {
  index: number; // 1-based index
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  dx: number;
  dy: number;
  ds: number;
  cumulativeStart: number;
  cumulativeEnd: number;
}

export interface ArcLengthSummary {
  segments: ChordSegment[];
  polygonalLength: number;
  exactLength: number;
  error: number;
  relativeErrorPct: number;
}

export const ARC_LENGTH_PRESETS: ArcLengthPresetMeta[] = [
  {
    id: 'sine',
    label: 'Sine Wave',
    formulaTex: String.raw`f(x) = 1.4\sin(1.3x)`,
    domainMin: -3.0,
    domainMax: 3.0,
    defaultA: -2.4,
    defaultB: 2.4,
    viewport: { xMin: -3.2, xMax: 3.2, yMin: -2.0, yMax: 2.3 },
  },
  {
    id: 'parabola',
    label: 'Parabola',
    formulaTex: String.raw`f(x) = 0.5x^2`,
    domainMin: -2.5,
    domainMax: 2.5,
    defaultA: -2.2,
    defaultB: 2.2,
    viewport: { xMin: -2.8, xMax: 2.8, yMin: -0.5, yMax: 3.4 },
  },
  {
    id: 'semicircle',
    label: 'Semicircle',
    formulaTex: String.raw`f(x) = \sqrt{4 - x^2}`,
    domainMin: -2.0,
    domainMax: 2.0,
    defaultA: -2.0,
    defaultB: 2.0,
    viewport: { xMin: -2.6, xMax: 2.6, yMin: -0.5, yMax: 2.6 },
  },
  {
    id: 'catenary',
    label: 'Catenary',
    formulaTex: String.raw`f(x) = \cosh(x) - 1`,
    domainMin: -2.1,
    domainMax: 2.1,
    defaultA: -1.8,
    defaultB: 1.8,
    viewport: { xMin: -2.4, xMax: 2.4, yMin: -0.5, yMax: 3.3 },
  },
];

export function getArcLengthPreset(id: ArcLengthPresetId): ArcLengthPresetMeta {
  return ARC_LENGTH_PRESETS.find((p) => p.id === id) ?? ARC_LENGTH_PRESETS[0];
}

/**
 * Evaluates f(x) for the selected arc-length preset.
 */
export function evaluateArcFunction(preset: ArcLengthPresetId, x: number): number {
  switch (preset) {
    case 'sine':
      return 1.4 * Math.sin(1.3 * x);
    case 'parabola':
      return 0.5 * x * x;
    case 'semicircle':
      return Math.sqrt(Math.max(0, 4 - x * x));
    case 'catenary':
      return Math.cosh(x) - 1;
  }
}

/**
 * Evaluates f'(x) for the selected arc-length preset.
 */
export function evaluateArcDerivative(preset: ArcLengthPresetId, x: number): number {
  switch (preset) {
    case 'sine':
      return 1.4 * 1.3 * Math.cos(1.3 * x);
    case 'parabola':
      return x;
    case 'semicircle': {
      const under = 4 - x * x;
      if (under <= 1e-12) return x >= 0 ? -Infinity : Infinity;
      return -x / Math.sqrt(under);
    }
    case 'catenary':
      return Math.sinh(x);
  }
}

function parabolaArcAntiderivative(x: number): number {
  return 0.5 * (x * Math.sqrt(1 + x * x) + Math.asinh(x));
}

function simpsonArcLength(preset: ArcLengthPresetId, a: number, b: number, steps = 400): number {
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (b - a) / n;
  let sum = 0;
  for (let i = 0; i <= n; i += 1) {
    const x = a + i * h;
    const fp = evaluateArcDerivative(preset, x);
    const integrand = Math.hypot(1, fp);
    const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += weight * integrand;
  }
  return (h / 3) * sum;
}

/**
 * Computes the exact arc length integral from a to b using closed-form antiderivatives
 * where available (singularity-safe for semicircle) and high-order Simpson's rule otherwise.
 */
export function computeExactArcLength(preset: ArcLengthPresetId, a: number, b: number): number {
  if (b <= a) return 0;
  switch (preset) {
    case 'parabola':
      return parabolaArcAntiderivative(b) - parabolaArcAntiderivative(a);
    case 'semicircle': {
      const lo = clamp(a / 2, -1, 1);
      const hi = clamp(b / 2, -1, 1);
      return 2 * (Math.asin(hi) - Math.asin(lo));
    }
    case 'catenary':
      return Math.sinh(b) - Math.sinh(a);
    case 'sine':
      return simpsonArcLength(preset, a, b, 400);
  }
}

/**
 * Samples the curve cleanly across [xMin, xMax].
 */
export function sampleArcCurve(
  preset: ArcLengthPresetId,
  xMin: number,
  xMax: number,
  samples = 240,
): Point2D[] {
  const meta = getArcLengthPreset(preset);
  const lo = Math.max(xMin, meta.domainMin);
  const hi = Math.min(xMax, meta.domainMax);
  if (hi <= lo) return [];
  const pts: Point2D[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const x = lo + (i / samples) * (hi - lo);
    pts.push({ x, y: evaluateArcFunction(preset, x) });
  }
  return pts;
}

/**
 * Builds the n-segment polygonal chord approximation and compares it against exact arc length.
 */
export function computeArcLengthSummary(
  preset: ArcLengthPresetId,
  aInput: number,
  bInput: number,
  nInput: number,
): ArcLengthSummary {
  const meta = getArcLengthPreset(preset);
  const n = Math.max(1, Math.round(nInput));
  const a = clamp(Math.min(aInput, bInput), meta.domainMin, meta.domainMax);
  const b = clamp(Math.max(aInput, bInput), meta.domainMin, meta.domainMax);
  const dx = (b - a) / n;

  const segments: ChordSegment[] = [];
  let cumulative = 0;

  for (let i = 0; i < n; i += 1) {
    const x0 = a + i * dx;
    const x1 = a + (i + 1) * dx;
    const y0 = evaluateArcFunction(preset, x0);
    const y1 = evaluateArcFunction(preset, x1);
    const segDx = x1 - x0;
    const segDy = y1 - y0;
    const ds = Math.hypot(segDx, segDy);
    segments.push({
      index: i + 1,
      x0,
      y0,
      x1,
      y1,
      dx: segDx,
      dy: segDy,
      ds,
      cumulativeStart: cumulative,
      cumulativeEnd: cumulative + ds,
    });
    cumulative += ds;
  }

  const exactLength = computeExactArcLength(preset, a, b);
  const error = Math.max(0, exactLength - cumulative);
  const relativeErrorPct = exactLength > 1e-9 ? (error / exactLength) * 100 : 0;

  return {
    segments,
    polygonalLength: cumulative,
    exactLength,
    error,
    relativeErrorPct,
  };
}
