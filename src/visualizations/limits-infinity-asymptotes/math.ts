export type CurveId = 'rational' | 'wave' | 'arctan' | 'slant';

export const X_MAX = 1000;
export const POLE = 1.5;

export interface EndCurve {
  id: CurveId;
  label: string;
  tex: string;
  // How much of the slanted line is taken away: 0 for none, 1 for all. Only `slant` uses it.
  f: (x: number, taken: number) => number;
  // The height approached on the side of x, or null when there is none.
  limit: (x: number, taken: number) => number | null;
  start: number;
  y: [number, number];
}

export const slantLine = (x: number) => x + 2.5;

export const CURVES: EndCurve[] = [
  {
    id: 'rational',
    label: 'Rational',
    tex: String.raw`f(x) = \frac{2x^2 + 3x - 2}{x^2 + 1}`,
    f: (x) => (2 * x * x + 3 * x - 2) / (x * x + 1),
    limit: () => 2,
    start: 2,
    y: [-3, 3.4],
  },
  {
    id: 'wave',
    label: 'Wave',
    tex: String.raw`f(x) = 1.2 + \frac{2.5\sin x}{x}`,
    f: (x) => 1.2 + 2.5 * (x === 0 ? 1 : Math.sin(x) / x),
    limit: () => 1.2,
    start: 3,
    y: [-1.5, 4],
  },
  {
    id: 'arctan',
    label: 'Arctan',
    tex: String.raw`f(x) = \arctan x`,
    f: Math.atan,
    limit: (x) => (Math.sign(x) * Math.PI) / 2,
    start: 2,
    y: [-2.2, 2.2],
  },
  {
    id: 'slant',
    label: 'Slanted',
    tex: String.raw`f(x) = \frac{x^2 + x - 2}{x - 1.5}`,
    f: (x, taken) => (1 - taken) * slantLine(x) + 1.75 / (x - POLE),
    limit: (_, taken) => (taken === 1 ? 0 : null),
    start: 4,
    y: [-3.2, 3.4],
  },
];

// Both graphs draw these same inputs: one at x, the other at 1/x. The steps stay
// short enough for the wave, and they crowd together at the vertical asymptote.
export const INPUTS: number[] = (() => {
  const out: number[] = [];
  for (let x = 1; x < 80; x += Math.min(0.15, 0.02 * x)) out.push(x);
  for (let x = 80; x < X_MAX; x *= 1.1) out.push(x);
  out.push(X_MAX);
  const inner = Array.from({ length: 79 }, (_, i) => (i - 39) / 40);
  const pole = Array.from({ length: 20 }, (_, i) => 0.2 * 0.7 ** i).flatMap((d) => [POLE - d, POLE + d]);
  // 3 is the peak of the rational curve, so its shadow reaches the true top.
  return [...out.map((x) => -x), ...inner, ...out, 3, ...pole, POLE].sort((a, b) => a - b);
})();

/** Keeps an input where both graphs have it: 1 ≤ |x| ≤ 1000, to 3 digits, and not at the vertical asymptote. */
export function tidyInput(x: number, id: CurveId): number {
  const size = Number(Math.min(X_MAX, Math.max(1, Math.abs(x))).toPrecision(3));
  const next = x < 0 ? -size : size;
  return id === 'slant' && next === POLE ? POLE + 0.01 : next;
}

// The sizes |x| that x has passed through on the left and on the right.
export type Traced = [[number, number] | null, [number, number] | null];
// From here outward, u is so close to 0 that the rest of the side is less than the width of the ring.
export const FAR = 50;
export const ALL_TRACED: Traced = [[1, X_MAX], [1, X_MAX]];

/** Adds a move to what was passed. A change of side goes through |x| = 1, or through u = 0 when `throughZero`. */
export function trace(traced: Traced, from: number, to: number, throughZero: boolean): Traced {
  const next: Traced = [...traced];
  const middle = throughZero ? X_MAX : 1;
  const crossed = from * to < 0;
  for (const at of crossed ? [from, to] : [to]) {
    const i = at < 0 ? 0 : 1;
    const sizes = [...(next[i] ?? []), Math.abs(at), crossed ? middle : Math.abs(from)];
    const far = Math.max(...sizes);
    next[i] = [Math.min(...sizes), far >= FAR ? X_MAX : far];
  }
  return next;
}

export const beyond = (from: number, x: number) => (from > 0 ? x >= from : x <= from);

/** The lowest and highest heights the curve takes from `from` outward, with the limit as an end. */
export function shadow(curve: EndCurve, from: number, taken: number): [number, number] {
  const limit = curve.limit(from, taken);
  const heights = [from, ...INPUTS.filter((x) => x !== POLE && beyond(from, x))].map((x) => curve.f(x, taken));
  if (limit !== null) heights.push(limit);
  return [Math.min(...heights), Math.max(...heights)];
}

/** Does every input from `from` outward give a height closer than epsilon to the limit? */
export function staysWithin(curve: EndCurve, from: number, taken: number, epsilon: number): boolean {
  const limit = curve.limit(from, taken);
  if (limit === null) return false;
  const [low, high] = shadow(curve, from, taken);
  // The margin keeps a height that is exactly epsilon away from passing by rounding.
  return low > limit - epsilon + 1e-9 && high < limit + epsilon - 1e-9;
}
