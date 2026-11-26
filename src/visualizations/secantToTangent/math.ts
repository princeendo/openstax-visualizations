export type CurvePresetId = 'cubic' | 'parabola' | 'sine' | 'corner';

export interface CurvePreset {
  id: CurvePresetId;
  label: string;
  formulaTex: string;
  note: string;
}

export interface CurveEvaluation {
  y: number;
  leftSlope: number;
  rightSlope: number;
  derivative: number | null;
}

export interface ViewportBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export const CURVE_PRESETS: CurvePreset[] = [
  {
    id: 'cubic',
    label: 'Cubic Wave',
    formulaTex: String.raw`f(x) = \tfrac{1}{4}x^3 - x + 0.4`,
    note: 'Smooth curve with peaks, a valley, and an inflection point.',
  },
  {
    id: 'parabola',
    label: 'Parabola',
    formulaTex: String.raw`f(x) = \tfrac{1}{2}x^2 - 0.6`,
    note: 'Slope increases steadily at f\'(x) = x.',
  },
  {
    id: 'sine',
    label: 'Sine Wave',
    formulaTex: String.raw`f(x) = 1.35\sin(x)`,
    note: 'Smooth oscillation—zoom in anywhere to watch the wave turn linear.',
  },
  {
    id: 'corner',
    label: 'Sharp Corner |x|',
    formulaTex: String.raw`f(x) = |x|`,
    note: 'Continuous everywhere, yet zooming in at x = 0 never flattens the corner.',
  },
];

const CORNER_EPSILON = 1e-6;
const H_ZERO_EPSILON = 1e-7;
const BASE_HALF_WIDTH = 3.4;
const BASE_HALF_HEIGHT = 2.3375; // Matches 800x550 SVG aspect ratio
const BASE_CENTER_Y = 0.25;

export function getCurvePreset(id: CurvePresetId): CurvePreset {
  return CURVE_PRESETS.find((p) => p.id === id) ?? CURVE_PRESETS[0];
}

export function evaluateCurve(preset: CurvePresetId, x: number): CurveEvaluation {
  switch (preset) {
    case 'cubic': {
      const y = 0.25 * x * x * x - x + 0.4;
      const slope = 0.75 * x * x - 1;
      return { y, leftSlope: slope, rightSlope: slope, derivative: slope };
    }
    case 'parabola': {
      const y = 0.5 * x * x - 0.6;
      const slope = x;
      return { y, leftSlope: slope, rightSlope: slope, derivative: slope };
    }
    case 'sine': {
      const y = 1.35 * Math.sin(x);
      const slope = 1.35 * Math.cos(x);
      return { y, leftSlope: slope, rightSlope: slope, derivative: slope };
    }
    case 'corner': {
      const y = Math.abs(x);
      if (Math.abs(x) < CORNER_EPSILON) {
        return { y: 0, leftSlope: -1, rightSlope: 1, derivative: null };
      }
      const slope = x > 0 ? 1 : -1;
      return { y, leftSlope: slope, rightSlope: slope, derivative: slope };
    }
  }
}

export function secantSlope(preset: CurvePresetId, x0: number, h: number): number | null {
  if (Math.abs(h) < H_ZERO_EPSILON) {
    return null;
  }
  const p = evaluateCurve(preset, x0);
  const q = evaluateCurve(preset, x0 + h);
  return (q.y - p.y) / h;
}

export function computeViewport(centerX: number, centerY: number, zoom: number): ViewportBounds {
  const safeZoom = Math.max(1, Math.min(40, zoom));
  const blend = Math.min(1, (safeZoom - 1) / 1.5);
  const cx = centerX * blend;
  const cy = BASE_CENTER_Y + (centerY - BASE_CENTER_Y) * blend;
  const halfW = BASE_HALF_WIDTH / safeZoom;
  const halfH = BASE_HALF_HEIGHT / safeZoom;

  return {
    xMin: cx - halfW,
    xMax: cx + halfW,
    yMin: cy - halfH,
    yMax: cy + halfH,
  };
}

export function sampleCurvePoints(
  preset: CurvePresetId,
  xMin: number,
  xMax: number,
  steps = 180,
): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  const count = Math.max(16, steps);
  let insertedZero = false;

  for (let i = 0; i <= count; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / count;
    if (!insertedZero && xMin < 0 && xMax > 0 && x >= 0) {
      if (x > 1e-9) {
        points.push({ x: 0, y: evaluateCurve(preset, 0).y });
      }
      insertedZero = true;
    }
    points.push({ x, y: evaluateCurve(preset, x).y });
  }

  return points;
}

export function chooseGridStep(span: number): number {
  const raw = span / 7;
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / magnitude;
  if (norm < 1.5) return magnitude;
  if (norm < 3.5) return 2 * magnitude;
  if (norm < 7.5) return 5 * magnitude;
  return 10 * magnitude;
}

export function formatTick(value: number, step: number): string {
  if (Math.abs(value) < step * 1e-4) return '0';
  const decimals = step < 0.05 ? 2 : step < 0.5 ? 1 : 0;
  const fixed = value.toFixed(decimals);
  return fixed === '-0' || fixed === '-0.0' || fixed === '-0.00' ? '0' : fixed;
}
