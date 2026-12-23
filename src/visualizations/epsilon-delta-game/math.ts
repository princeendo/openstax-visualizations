/** −1 is the left of a, +1 is the right. */
export type Side = -1 | 1;

export interface Curve {
  id: 'line' | 'quadratic' | 'jump';
  label: string;
  tex: string;
  /** Height of the branch on one side of a. Every branch rises across the window. */
  f: (x: number, side: Side) => number;
  /** The input where that branch reaches a height. */
  inputAt: (y: number, side: Side) => number;
  start: { epsilon: number; delta: number };
}

export const A = 1.5;
export const L_START = 2;
export const SIDES: Side[] = [-1, 1];
export const EPSILON = { min: 0.08, max: 0.9 };
export const DELTA = { min: 0.01, max: 1 };

const jumpShift = (side: Side) => (side < 0 ? 0.65 : 1.85);

export const CURVES: Curve[] = [
  {
    id: 'line',
    label: 'Line',
    tex: 'f(x) = 1.6x - 0.4',
    f: (x) => 1.6 * x - 0.4,
    inputAt: (y) => (y + 0.4) / 1.6,
    // δ = ε is the usual first guess.
    start: { epsilon: 0.64, delta: 0.64 },
  },
  {
    id: 'quadratic',
    label: 'Bending curve',
    tex: 'f(x) = 0.45x^2 + 0.9875',
    f: (x) => 0.45 * x * x + 0.9875,
    inputAt: (y) => Math.sqrt((y - 0.9875) / 0.45),
    // Fits on the left but not on the right.
    start: { epsilon: 0.5, delta: 0.4 },
  },
  {
    id: 'jump',
    label: 'Jump',
    tex: String.raw`f(x) = \begin{cases} 0.5x + 0.65 & x < 1.5 \\ 0.5x + 1.85 & x > 1.5 \end{cases}`,
    f: (x, side) => 0.5 * x + jumpShift(side),
    inputAt: (y, side) => (y - jumpShift(side)) / 0.5,
    // One win, before a smaller ε shows that it proves nothing.
    start: { epsilon: 0.8, delta: 0.3 },
  },
];

/** How far one side can go before it leaves the band. Zero or less means that it starts outside. */
export function reach(curve: Curve, L: number, epsilon: number, side: Side): number {
  return side * (curve.inputAt(L + side * epsilon, side) - A);
}

/** The largest δ for which 0 < |x − a| < δ gives |f(x) − L| < ε, or null when there is none. */
export function largestDelta(curve: Curve, L: number, epsilon: number): number | null {
  const best = Math.min(...SIDES.map((side) => reach(curve, L, epsilon, side)));
  return best > 1e-9 ? best : null;
}

export function wins(curve: Curve, L: number, epsilon: number, delta: number): boolean {
  const best = largestDelta(curve, L, epsilon);
  return best !== null && delta <= best + 1e-9;
}

/**
 * An input inside the window whose output is outside the band, with enough decimals
 * that the printed numbers show both. Only for a side that escapes.
 */
export function escapingInput(curve: Curve, L: number, epsilon: number, delta: number, side: Side): { x: number; y: number } {
  const middle = A + (side * (Math.max(reach(curve, L, epsilon, side), 0) + delta)) / 2;
  for (let digits = 3; ; digits++) {
    const x = Number(middle.toFixed(digits));
    const y = Number(curve.f(x, side).toFixed(digits));
    const near = side * (x - A);
    if (digits === 12 || (near > 0 && near < delta - 1e-9 && Math.abs(y - L) > epsilon + 1e-9)) return { x, y };
  }
}
