import type { ViewportBounds } from '../shared/plot';

export const BASE_MIN = 0.25;
export const BASE_MAX = 4.0;
export const BASE_ONE_GUARD = 0.05;

// Exact 1:1 world-to-pixel aspect ratio for an 800x550 SVG containing [-3.8, 5.2] x [-3.2, 4.2].
const CENTER_X = 0.7;
const HALF_SPAN_X = ((4.2 - -3.2) * 800) / (2 * 550);

export const EXP_LOG_VIEWPORT: ViewportBounds = {
  xMin: CENTER_X - HALF_SPAN_X,
  xMax: CENTER_X + HALF_SPAN_X,
  yMin: -3.2,
  yMax: 4.2,
};

/**
 * Clamps base b to [0.25, 4.0] and skips smoothly across the degenerate zone |b - 1| < 0.05.
 */
export function sanitizeBase(rawB: number, prevB?: number): number {
  const clamped = Math.min(BASE_MAX, Math.max(BASE_MIN, rawB));
  if (Math.abs(clamped - 1) >= BASE_ONE_GUARD) {
    return clamped;
  }
  if (prevB !== undefined) {
    if (prevB < 1 && clamped > prevB) {
      return 1 + BASE_ONE_GUARD;
    }
    if (prevB > 1 && clamped < prevB) {
      return 1 - BASE_ONE_GUARD;
    }
  }
  return clamped >= 1 ? 1 + BASE_ONE_GUARD : 1 - BASE_ONE_GUARD;
}

export function evaluateExp(b: number, x: number): number | null {
  if (!Number.isFinite(b) || !Number.isFinite(x) || b <= 0) {
    return null;
  }
  return Math.pow(b, x);
}

export function evaluateLog(b: number, x: number): number | null {
  if (
    !Number.isFinite(b) ||
    !Number.isFinite(x) ||
    b <= 0 ||
    Math.abs(b - 1) < 1e-6 ||
    x <= 0
  ) {
    return null;
  }
  return Math.log(x) / Math.log(b);
}

/**
 * Returns the slope of y = b^x at (0, 1), which equals ln(b).
 */
export function tangentSlopeAtZero(b: number): number | null {
  if (!Number.isFinite(b) || b <= 0) {
    return null;
  }
  return Math.log(b);
}

export function isNaturalBase(b: number, tolerance = 0.015): boolean {
  return Math.abs(b - Math.E) <= tolerance;
}

export function sampleExpPoints(
  b: number,
  xMin: number,
  xMax: number,
  steps = 220,
): Array<{ x: number; y: number }> {
  const count = Math.max(24, steps);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= count; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / count;
    const y = evaluateExp(b, x);
    if (y !== null && Number.isFinite(y)) {
      pts.push({ x, y });
    }
  }
  return pts;
}

/**
 * Samples y = log_b(x) parametrically via x = b^y over [yMin, yMax],
 * preserving dense curve resolution along the vertical asymptote x = 0.
 */
export function sampleLogPoints(
  b: number,
  xMax: number,
  yMin: number,
  yMax: number,
  steps = 220,
): Array<{ x: number; y: number }> {
  if (b <= 0 || Math.abs(b - 1) < 1e-6) return [];
  const count = Math.max(24, steps);
  const yStart = yMin - 0.5;
  const yEnd = yMax + 0.5;
  const pts: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= count; i += 1) {
    const y = yStart + ((yEnd - yStart) * i) / count;
    const x = Math.pow(b, y);
    if (Number.isFinite(x) && x > 0 && x <= xMax + 1.5) {
      pts.push({ x, y });
    }
  }
  return pts;
}
