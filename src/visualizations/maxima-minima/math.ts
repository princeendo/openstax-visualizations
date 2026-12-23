export type CurveId = 'cubic' | 'flat' | 'wells' | 'corner';
export type SpotKind = 'level' | 'corner' | 'end';

export interface Spot {
  x: number;
  kind: SpotKind;
}

export interface Curve {
  tex: string;
  f: (x: number) => number;
  /** null where the graph has no tangent */
  df: (x: number) => number | null;
  critical: Spot[];
  /** a and b stay within ±reach, so the piece stays inside the picture */
  reach: number;
}

const HILL = Math.sqrt(1.2);
const WELL = Math.sqrt(1.8 / 0.64);
const level = (x: number): Spot => ({ x, kind: 'level' });

export const CURVES: Record<CurveId, Curve> = {
  cubic: {
    tex: 'f(x) = 0.25x^3 - 0.9x + 0.6',
    f: (x) => 0.25 * x ** 3 - 0.9 * x + 0.6,
    df: (x) => 0.75 * x * x - 0.9,
    critical: [level(-HILL), level(HILL)],
    reach: 2.7,
  },
  flat: {
    tex: 'f(x) = 0.25x^3 + 0.6',
    f: (x) => 0.25 * x ** 3 + 0.6,
    df: (x) => 0.75 * x * x,
    critical: [level(0)],
    reach: 2.2,
  },
  wells: {
    tex: 'f(x) = 0.16x^4 - 0.9x^2 + 1.2',
    f: (x) => 0.16 * x ** 4 - 0.9 * x * x + 1.2,
    df: (x) => 0.64 * x ** 3 - 1.8 * x,
    critical: [level(-WELL), level(0), level(WELL)],
    reach: 2.7,
  },
  corner: {
    tex: 'f(x) = |x - 0.5| - 0.4x',
    f: (x) => Math.abs(x - 0.5) - 0.4 * x,
    df: (x) => (x === 0.5 ? null : x > 0.5 ? 0.6 : -1.4),
    critical: [{ x: 0.5, kind: 'corner' }],
    reach: 2,
  },
};

const EPS = 1e-9;

/** The only places where a ceiling or a floor can rest, from left to right. */
export function candidates(curve: Curve, a: number, b: number, open: boolean): Spot[] {
  const inside = curve.critical.filter((c) => c.x > a + EPS && c.x < b - EPS);
  return open ? inside : [{ x: a, kind: 'end' }, ...inside, { x: b, kind: 'end' }];
}

/**
 * Where a ceiling (side 1) or a floor (side −1) stops. On an open interval it can stop at a
 * height that no point has: then `spots` is empty and `missing` holds the removed ends.
 */
export function rest(curve: Curve, a: number, b: number, open: boolean, side: 1 | -1) {
  const closed = candidates(curve, a, b, false);
  const height = side * Math.max(...closed.map((s) => side * curve.f(s.x)));
  const touches = (s: Spot) => Math.abs(curve.f(s.x) - height) < EPS;
  const spots = candidates(curve, a, b, open).filter(touches);
  return { height, spots, missing: spots.length ? [] : closed.filter(touches).map((s) => s.x) };
}

/** Whether one small step from x to that side is higher (1) or lower (−1). */
export function stepSign(curve: Curve, x: number, side: 1 | -1): number {
  return Math.sign(curve.f(x + side * 1e-3) - curve.f(x));
}

/**
 * Halve the way from p to a removed end that no point can match, again and again.
 * `x` is the first stop higher than p (lower for side −1). `always` is true when every halving gains.
 */
export function approach(curve: Curve, p: number, end: number, side: 1 | -1) {
  const stops = [p];
  // Stop before rounding makes neighbors equal or puts a stop on the removed end.
  while (Math.abs(end - stops[stops.length - 1]) > 1e-5) stops.push((stops[stops.length - 1] + end) / 2);
  const gains = (x: number, from: number) => side * (curve.f(x) - curve.f(from)) > 0;
  return { x: stops.find((x) => gains(x, p)) ?? p, always: stops.every((x, i) => !i || gains(x, stops[i - 1])) };
}

interface Point {
  x: number;
  y: number;
}

/** Top-left corner for a box inside the frame that covers the fewest marks, and then is nearest to `near`. */
export function placeBox(frame: Point & { w: number; h: number }, size: { w: number; h: number }, marks: Point[], near: Point): Point {
  let best = { x: frame.x, y: frame.y, cost: Infinity };
  for (let x = frame.x; x <= frame.x + frame.w - size.w; x += 8)
    for (let y = frame.y; y <= frame.y + frame.h - size.h; y += 8) {
      const covered = marks.filter((m) => m.x > x - 6 && m.x < x + size.w + 6 && m.y > y - 6 && m.y < y + size.h + 6).length;
      const cost = covered * 1e4 + Math.hypot(x + size.w / 2 - near.x, y + size.h / 2 - near.y);
      if (cost < best.cost) best = { x, y, cost };
    }
  return { x: best.x, y: best.y };
}
