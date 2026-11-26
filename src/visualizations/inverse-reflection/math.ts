import type { ViewportBounds } from '../shared/plot';

export type InversePresetId = 'cubic' | 'quadratic' | 'sqrt';

export interface InversePreset {
  id: InversePresetId;
  label: string;
  formulaTex: string;
  restrictedFormulaTex?: string;
  inverseTex: string;
  restrictedInverseTex?: string;
  supportsRestriction: boolean;
}

export const INVERSE_PRESETS: InversePreset[] = [
  {
    id: 'cubic',
    label: 'Cubic (1-to-1)',
    formulaTex: String.raw`f(x) = \tfrac{1}{2}x^3 + \tfrac{1}{2}x`,
    inverseTex: String.raw`f^{-1}(x) \text{ (always 1-to-1)}`,
    supportsRestriction: false,
  },
  {
    id: 'quadratic',
    label: 'Parabola x² − 1',
    formulaTex: String.raw`f(x) = x^2 - 1`,
    restrictedFormulaTex: String.raw`f(x) = x^2 - 1,\; x \ge 0`,
    inverseTex: String.raw`y = \pm\sqrt{x + 1}\text{ (not a function)}`,
    restrictedInverseTex: String.raw`f^{-1}(x) = \sqrt{x + 1},\; x \ge -1`,
    supportsRestriction: true,
  },
  {
    id: 'sqrt',
    label: 'Square Root √(x + 2)',
    formulaTex: String.raw`f(x) = \sqrt{x + 2},\; x \ge -2`,
    inverseTex: String.raw`f^{-1}(x) = x^2 - 2,\; x \ge 0`,
    supportsRestriction: false,
  },
];

// Exact 1:1 aspect ratio for an 800x550 SVG covering [-4, 4] x [-3.2, 3.2],
// ensuring y = x sits at a true 45° angle and reflection segments look perpendicular.
export const INVERSE_VIEWPORT: ViewportBounds = {
  xMin: (-3.2 * 800) / 550,
  xMax: (3.2 * 800) / 550,
  yMin: -3.2,
  yMax: 3.2,
};

export function getInversePreset(id: InversePresetId): InversePreset {
  return INVERSE_PRESETS.find((p) => p.id === id) ?? INVERSE_PRESETS[0];
}

/**
 * Solves 0.5 * y^3 + 0.5 * y = x uniquely on ℝ via bisection + Newton-Raphson.
 */
function solveCubicInverse(x: number): number {
  let lo = -20;
  let hi = 20;
  while (0.5 * lo * lo * lo + 0.5 * lo > x) lo *= 2;
  while (0.5 * hi * hi * hi + 0.5 * hi < x) hi *= 2;

  for (let i = 0; i < 40; i += 1) {
    const mid = 0.5 * (lo + hi);
    const val = 0.5 * mid * mid * mid + 0.5 * mid;
    if (val < x) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  let y = 0.5 * (lo + hi);
  for (let i = 0; i < 6; i += 1) {
    const f = 0.5 * y * y * y + 0.5 * y - x;
    const df = 1.5 * y * y + 0.5;
    y -= f / df;
  }
  return y;
}

export function evaluateFunction(
  preset: InversePresetId,
  x: number,
  restrictDomain = false,
): number | null {
  switch (preset) {
    case 'cubic':
      return 0.5 * x * x * x + 0.5 * x;
    case 'quadratic':
      if (restrictDomain && x < -1e-9) return null;
      return x * x - 1;
    case 'sqrt':
      if (x < -2 - 1e-9) return null;
      return Math.sqrt(Math.max(0, x + 2));
  }
}

/**
 * Returns all y values on the reflected relation x = f(y) (equivalently all x where f(x) = val).
 */
export function evaluateInverseBranches(
  preset: InversePresetId,
  x: number,
  restrictDomain = false,
): number[] {
  switch (preset) {
    case 'cubic':
      return [solveCubicInverse(x)];
    case 'quadratic': {
      if (x < -1 - 1e-9) return [];
      const root = Math.sqrt(Math.max(0, x + 1));
      if (root < 1e-9) return [0];
      return restrictDomain ? [root] : [root, -root];
    }
    case 'sqrt': {
      if (x < -1e-9) return [];
      const safeX = Math.max(0, x);
      return [safeX * safeX - 2];
    }
  }
}

export function horizontalLineIntersections(
  preset: InversePresetId,
  yLine: number,
  restrictDomain = false,
): number[] {
  return evaluateInverseBranches(preset, yLine, restrictDomain);
}

export function isInverseAFunction(preset: InversePresetId, restrictDomain: boolean): boolean {
  return !(preset === 'quadratic' && !restrictDomain);
}

export function clampAnchorX(
  preset: InversePresetId,
  a: number,
  restrictDomain: boolean,
  minX = -3.4,
  maxX = 3.4,
): number {
  let lo = minX;
  if (preset === 'quadratic' && restrictDomain) {
    lo = Math.max(lo, 0);
  } else if (preset === 'sqrt') {
    lo = Math.max(lo, -2);
  }
  return Math.min(maxX, Math.max(lo, a));
}

export function sampleFunctionPoints(
  preset: InversePresetId,
  xMin: number,
  xMax: number,
  restrictDomain: boolean,
  steps = 220,
): Array<{ x: number; y: number }> {
  let start = xMin;
  if (preset === 'quadratic' && restrictDomain) {
    start = Math.max(start, 0);
  } else if (preset === 'sqrt') {
    start = Math.max(start, -2);
  }
  if (start > xMax) return [];

  const count = Math.max(16, steps);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= count; i += 1) {
    const x = start + ((xMax - start) * i) / count;
    const y = evaluateFunction(preset, x, restrictDomain);
    if (y !== null) {
      pts.push({ x, y });
    }
  }
  return pts;
}

/**
 * Samples the reflected curve(s) of f across y = x over [xMin, xMax].
 * Uses parameter t near square-root vertices so the vertical tangent at the vertex renders smoothly.
 */
export function sampleReflectedBranches(
  preset: InversePresetId,
  xMin: number,
  xMax: number,
  restrictDomain: boolean,
  steps = 220,
): Array<Array<{ x: number; y: number }>> {
  const count = Math.max(24, steps);

  if (preset === 'cubic') {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= count; i += 1) {
      const x = xMin + ((xMax - xMin) * i) / count;
      pts.push({ x, y: solveCubicInverse(x) });
    }
    return [pts];
  }

  if (preset === 'quadratic') {
    const maxR = Math.sqrt(Math.max(0, xMax + 1));
    if (maxR <= 0) return [];
    const upper: Array<{ x: number; y: number }> = [];
    const lower: Array<{ x: number; y: number }> = [];

    for (let i = 0; i <= count; i += 1) {
      const y = (maxR * i) / count;
      const x = y * y - 1;
      if (x >= xMin - 0.05 && x <= xMax + 0.05) {
        upper.push({ x, y });
        if (!restrictDomain) {
          lower.push({ x, y: y === 0 ? 0 : -y });
        }
      }
    }
    return restrictDomain ? [upper] : [upper, lower];
  }

  // preset === 'sqrt' -> inverse is x^2 - 2 on x >= 0
  const start = Math.max(0, xMin);
  if (start > xMax) return [];
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= count; i += 1) {
    const x = start + ((xMax - start) * i) / count;
    pts.push({ x, y: x * x - 2 });
  }
  return [pts];
}
