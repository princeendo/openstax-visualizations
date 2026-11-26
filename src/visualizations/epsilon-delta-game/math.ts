import type { ViewportBounds } from '../shared/plot';

export type CorridorPresetId = 'linear' | 'curved' | 'steep' | 'jump';

export interface CorridorPresetMeta {
  id: CorridorPresetId;
  label: string;
  formulaTex: string;
  description: string;
}

export interface CorridorValidation {
  isValid: boolean;
  leftEscapes: boolean;
  rightEscapes: boolean;
  maxValidDelta: number | null;
  inBoundsSegments: Array<Array<{ x: number; y: number }>>;
  escapingSegments: Array<Array<{ x: number; y: number }>>;
}

export const CORRIDOR_A = 1.5;
export const CORRIDOR_L = 2.0;
export const EPSILON_MIN = 0.08;
export const EPSILON_MAX = 1.2;
export const DELTA_MIN = 0.04;
export const DELTA_MAX = 1.1;

export const CORRIDOR_VIEWPORT: ViewportBounds = {
  xMin: -0.5,
  xMax: 3.5,
  yMin: 0,
  yMax: 4.2,
};

export const CORRIDOR_PRESETS: CorridorPresetMeta[] = [
  {
    id: 'linear',
    label: 'Linear (1.6x − 0.4)',
    formulaTex: String.raw`f(x) = 1.6x - 0.4`,
    description: 'Constant slope 1.6 gives an exact proportional target: δ ≤ ε / 1.6.',
  },
  {
    id: 'curved',
    label: 'Quadratic (0.45x² + …)',
    formulaTex: String.raw`f(x) = 0.45x^2 + 0.9875`,
    description: 'Steeper slope to the right of a = 1.5 means the right edge escapes first!',
  },
  {
    id: 'steep',
    label: 'Cubic (0.35x³ + …)',
    formulaTex: String.raw`f(x) = 0.35x^3 + 0.81875`,
    description: 'Rapidly increasing slope near 1.5 demands a much tighter δ corridor.',
  },
  {
    id: 'jump',
    label: 'Jump at x = 1.5',
    formulaTex: String.raw`f(x) = \begin{cases} 0.5x + 0.65 & x < 1.5 \\ 0.5x + 1.85 & x \ge 1.5 \end{cases}`,
    description: 'Branches sit 0.60 above and below L = 2.0—for ε ≤ 0.60, NO δ > 0 can ever succeed!',
  },
];

export function getCorridorPreset(id: CorridorPresetId): CorridorPresetMeta {
  return CORRIDOR_PRESETS.find((preset) => preset.id === id) ?? CORRIDOR_PRESETS[0];
}

/** Evaluates f(x) for the selected ε-δ preset around a = 1.5. */
export function evaluateCorridorFunction(preset: CorridorPresetId, x: number): number {
  switch (preset) {
    case 'linear':
      return 1.6 * x - 0.4;
    case 'curved':
      return 0.45 * x * x + 0.9875;
    case 'steep':
      return 0.35 * x * x * x + 0.81875;
    case 'jump':
      return x < CORRIDOR_A ? 0.5 * x + 0.65 : 0.5 * x + 1.85;
  }
}

/** Samples full curve branches for plotting across the viewport. */
export function sampleCorridorBranches(
  preset: CorridorPresetId,
  xMin = CORRIDOR_VIEWPORT.xMin,
  xMax = CORRIDOR_VIEWPORT.xMax,
  steps = 160,
): Array<Array<{ x: number; y: number }>> {
  if (preset !== 'jump') {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i += 1) {
      const x = xMin + ((xMax - xMin) * i) / steps;
      pts.push({ x, y: evaluateCorridorFunction(preset, x) });
    }
    return [pts];
  }

  const half = Math.max(40, Math.floor(steps / 2));
  const leftPts: Array<{ x: number; y: number }> = [];
  const rightPts: Array<{ x: number; y: number }> = [];
  const leftEnd = CORRIDOR_A - 1e-4;
  const rightStart = CORRIDOR_A + 1e-4;

  for (let i = 0; i <= half; i += 1) {
    const x = xMin + ((leftEnd - xMin) * i) / half;
    leftPts.push({ x, y: evaluateCorridorFunction(preset, x) });
  }
  for (let i = 0; i <= half; i += 1) {
    const x = rightStart + ((xMax - rightStart) * i) / half;
    rightPts.push({ x, y: evaluateCorridorFunction(preset, x) });
  }
  return [leftPts, rightPts];
}

function isPointInsideEpsilon(y: number, epsilon: number): boolean {
  return Math.abs(y - CORRIDOR_L) < epsilon - 1e-9;
}

/** Computes the supremum δ > 0 (capped at DELTA_MAX) that keeps f((a-δ, a+δ)\{a}) inside (L-ε, L+ε). */
export function findMaxValidDelta(preset: CorridorPresetId, epsilon: number): number | null {
  if (epsilon <= 0) return null;

  switch (preset) {
    case 'linear':
      return Math.min(DELTA_MAX, epsilon / 1.6);
    case 'jump': {
      // One-sided limits are 1.40 and 2.60 (each 0.60 away from L = 2.0)
      if (epsilon <= 0.6 + 1e-9) return null;
      return Math.min(DELTA_MAX, (epsilon - 0.6) / 0.5);
    }
    case 'curved':
    case 'steep': {
      // Strictly increasing on [a - DELTA_MAX, a + DELTA_MAX]; right side is steepest
      let lo = 0;
      let hi = DELTA_MAX;
      for (let iter = 0; iter < 42; iter += 1) {
        const mid = 0.5 * (lo + hi);
        const yLeft = evaluateCorridorFunction(preset, CORRIDOR_A - mid);
        const yRight = evaluateCorridorFunction(preset, CORRIDOR_A + mid);
        const ok =
          Math.abs(yLeft - CORRIDOR_L) <= epsilon &&
          Math.abs(yRight - CORRIDOR_L) <= epsilon;
        if (ok) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      return lo > 1e-6 ? lo : null;
    }
  }
}

function splitSideSegments(
  preset: CorridorPresetId,
  start: number,
  end: number,
  epsilon: number,
  steps = 70,
): {
  inBounds: Array<Array<{ x: number; y: number }>>;
  escaping: Array<Array<{ x: number; y: number }>>;
  anyEscape: boolean;
} {
  const inBounds: Array<Array<{ x: number; y: number }>> = [];
  const escaping: Array<Array<{ x: number; y: number }>> = [];
  let anyEscape = false;

  let currentList: Array<{ x: number; y: number }> = [];
  let currentIn: boolean | null = null;

  for (let i = 0; i <= steps; i += 1) {
    const x = start + ((end - start) * i) / steps;
    const y = evaluateCorridorFunction(preset, x);
    // Treat exact open endpoints (i === 0 or i === steps away from anchor) strictly for interior validity
    const isOpenBoundary = i === 0 || i === steps;
    const inside = isOpenBoundary
      ? Math.abs(y - CORRIDOR_L) <= epsilon + 1e-9
      : isPointInsideEpsilon(y, epsilon);

    if (!isOpenBoundary && !inside) {
      anyEscape = true;
    }

    if (currentIn === null) {
      currentIn = inside;
      currentList = [{ x, y }];
    } else if (currentIn === inside) {
      currentList.push({ x, y });
    } else {
      currentList.push({ x, y });
      if (currentIn) {
        inBounds.push(currentList);
      } else {
        escaping.push(currentList);
      }
      currentIn = inside;
      currentList = [{ x, y }];
    }
  }

  if (currentList.length >= 2 && currentIn !== null) {
    if (currentIn) {
      inBounds.push(currentList);
    } else {
      escaping.push(currentList);
    }
  }

  return { inBounds, escaping, anyEscape };
}

/** Validates whether 0 < |x - a| < δ guarantees |f(x) - L| < ε and segments the curve inside the δ-window. */
export function validateDeltaCorridor(
  preset: CorridorPresetId,
  epsilon: number,
  delta: number,
): CorridorValidation {
  const leftStart = CORRIDOR_A - delta;
  const leftEnd = CORRIDOR_A - 1e-4;
  const rightStart = CORRIDOR_A + 1e-4;
  const rightEnd = CORRIDOR_A + delta;

  const leftSegs = splitSideSegments(preset, leftStart, leftEnd, epsilon);
  const rightSegs = splitSideSegments(preset, rightStart, rightEnd, epsilon);

  // Also explicitly verify limiting heights right next to a
  const nearLeftOk = isPointInsideEpsilon(
    evaluateCorridorFunction(preset, CORRIDOR_A - 1e-5),
    epsilon,
  );
  const nearRightOk = isPointInsideEpsilon(
    evaluateCorridorFunction(preset, CORRIDOR_A + 1e-5),
    epsilon,
  );

  const leftEscapes = leftSegs.anyEscape || !nearLeftOk;
  const rightEscapes = rightSegs.anyEscape || !nearRightOk;

  return {
    isValid: !leftEscapes && !rightEscapes,
    leftEscapes,
    rightEscapes,
    maxValidDelta: findMaxValidDelta(preset, epsilon),
    inBoundsSegments: [...leftSegs.inBounds, ...rightSegs.inBounds],
    escapingSegments: [...leftSegs.escaping, ...rightSegs.escaping],
  };
}
