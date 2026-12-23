export type CurveId = 'square' | 'sine' | 'corner';

export interface Curve {
  id: CurveId;
  label: string;
  f: (x: number) => number;
  /** What the slope graph closes on from the left and from the right of h = 0. */
  sides: (a: number) => [number, number];
}

export const CURVES: Record<CurveId, Curve> = {
  square: { id: 'square', label: 'x²', f: (x) => x * x, sides: (a) => [2 * a, 2 * a] },
  sine: { id: 'sine', label: 'sin x', f: Math.sin, sides: (a) => [Math.cos(a), Math.cos(a)] },
  corner: { id: 'corner', label: '|x|', f: Math.abs, sides: (a) => (a === 0 ? [-1, 1] : [Math.sign(a), Math.sign(a)]) },
};

/** Rise ÷ run from P = (a, f(a)) to Q = (a + h, f(a + h)). There is no slope at h = 0. */
export function secantSlope({ f }: Curve, a: number, h: number): number | null {
  return h === 0 ? null : (f(a + h) - f(a)) / h;
}

/** The slope of the tangent at a, or null when the two sides disagree. */
export function tangentSlope(curve: Curve, a: number): number | null {
  const [left, right] = curve.sides(a);
  return left === right ? left : null;
}

/** An answer is a slope, or 'none' for "no single slope". */
export function isRight(curve: Curve, a: number, answer: number | 'none'): boolean {
  const slope = tangentSlope(curve, a);
  if (slope === null || answer === 'none') return slope === null && answer === 'none';
  return Math.abs(answer - slope) < 0.06;
}

/** Decimals that keep a slope near h = 0 from printing as its limit. On the 0.01 grid of h, x² is exact with 2, and so is |x| unless Q and P are on opposite sides of the corner. */
export function slopeDigits({ id }: Curve, a: number, h: number): number {
  if (id !== 'sine') return 2;
  return a === 0 && Math.abs(h) < 0.015 ? 5 : 4;
}

/** Magnification around P. `amount` 0 leaves the piece alone; 1 stretches its run |h| to exactly 1. */
export function lensScale(h: number, amount: number): number {
  return h === 0 ? 1 : Math.abs(h) ** -amount;
}
