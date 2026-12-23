export type CurveId = 'parabola' | 'wave' | 'circle' | 'chain';

export interface Point {
  x: number;
  y: number;
}

export interface Curve {
  from: number;
  to: number;
  f: (x: number) => number;
  slope: (x: number) => number;
}

export const CURVES: Record<CurveId, Curve> = {
  parabola: { from: 0, to: 2, f: (x) => (x * x) / 2, slope: (x) => x },
  wave: { from: 0, to: 2 * Math.PI, f: Math.sin, slope: Math.cos },
  circle: { from: 0, to: 1, f: (x) => Math.sqrt(Math.max(0, 1 - x * x)), slope: (x) => (x >= 1 ? -Infinity : -x / Math.sqrt(1 - x * x)) },
  chain: { from: -1.5, to: 1.5, f: Math.cosh, slope: Math.sinh },
};

const SMOOTH = 400;

/** The corners of n chords over equal strips of floor. n = Infinity gives the curve itself, sampled more finely toward its end, where the circle is vertical. */
export function chordPath({ from, to, f }: Curve, n: number): Point[] {
  const count = Number.isFinite(n) ? n : SMOOTH;
  return Array.from({ length: count + 1 }, (_, i) => {
    const x = from + (to - from) * (count === n ? i / n : Math.sin((Math.PI * i) / (2 * count)));
    return { x, y: f(x) };
  });
}

/** The same corners joined by one level and one upright piece for each chord. */
export function stairPath(chords: Point[]): Point[] {
  return chords.flatMap((p, i) => (i === 0 ? [p] : [{ x: p.x, y: chords[i - 1].y }, p]));
}

export function pathLength(path: Point[]): number {
  return path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.y - path[i].y), 0);
}

/** Turns every piece toward level, without changing its length, while the start goes down to the floor. */
export function unfold(path: Point[], amount: number): Point[] {
  const keep = 1 - amount;
  let at = { x: path[0].x, y: path[0].y * keep };
  return path.map((p, i) => {
    if (i === 0) return at;
    const [dx, dy] = [p.x - path[i - 1].x, p.y - path[i - 1].y];
    const [length, angle] = [Math.hypot(dx, dy), Math.atan2(dy, dx) * keep];
    at = { x: at.x + length * Math.cos(angle), y: at.y + length * Math.sin(angle) };
    return at;
  });
}

export interface Strip {
  from: number;
  to: number;
  /** The middle of the chord, or the point on the curve. */
  x: number;
  y: number;
  slope: number;
  /** Length of path above each unit of floor. */
  stretch: number;
}

/** The strip of floor that holds x. With n = Infinity it has no width. */
export function stripAt(curve: Curve, n: number, x: number): Strip {
  const { from, to, f } = curve;
  if (!Number.isFinite(n)) {
    const slope = curve.slope(x);
    return { from: x, to: x, x, y: f(x), slope, stretch: Math.hypot(1, slope) };
  }
  const width = (to - from) / n;
  const k = Math.min(n - 1, Math.max(0, Math.floor((x - from) / width + 1e-9)));
  const [left, right] = [from + k * width, from + (k + 1) * width];
  const slope = (f(right) - f(left)) / width;
  return { from: left, to: right, x: (left + right) / 2, y: (f(left) + f(right)) / 2, slope, stretch: Math.hypot(1, slope) };
}

/**
 * The bar of a piece with this slope when the path is partly straightened. The piece keeps its length and covers more floor,
 * so the bar gets wider and lower at the same area. `floor` is the part of the height that holds the area of the first strip of floor.
 */
export function barAt(slope: number, amount: number): { top: number; floor: number } {
  const angle = Math.atan(slope);
  const cover = Math.cos(angle * (1 - amount));
  return { top: 1 / cover, floor: Math.cos(angle) / cover };
}

/** The place on `after` of the point that is above x on `before`. The two paths have the same pieces. */
export function carry(before: Point[], after: Point[], x: number): Point {
  const found = before.findIndex((p, k) => k > 0 && p.x >= x);
  const i = found < 0 ? before.length - 1 : found;
  const [a, b, from, to] = [before[i - 1], before[i], after[i - 1], after[i]];
  const share = Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x)));
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

/** Adds the strip that holds x, and everything on the way to it, to the part of the floor already seen. Always whole strips. */
export function cover(curve: Curve, n: number, seen: [number, number] | null, x: number): [number, number] {
  const [low, high] = [Math.min(x, seen?.[0] ?? x), Math.max(x, seen?.[1] ?? x)];
  if (!Number.isFinite(n)) return [low, high];
  return [stripAt(curve, n, low).from, Math.max(stripAt(curve, n, x).to, stripAt(curve, n, high - 1e-6).to)];
}
