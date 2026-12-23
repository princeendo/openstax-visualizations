export interface Curve {
  tex: string;
  f: (x: number) => number;
  /** An antiderivative. It places the walk, so the walk keeps its place when a and b change roles. */
  F: (x: number) => number;
  /** Where a, b and c can go. */
  range: [number, number];
  /** Roots of f inside the range. The walk turns here. Each one is a multiple of every strip width. */
  roots: number[];
  /** The heights on the graph. */
  heights: [number, number];
  /** The lowest and highest F in the range. */
  walk: [number, number];
}

export const LINE: Curve = {
  tex: 'f(x) = x - 1',
  f: (x) => x - 1,
  F: (x) => (x * x) / 2 - x,
  range: [0, 4],
  roots: [1],
  heights: [-1.3, 3.3],
  walk: [-0.5, 4],
};

export const CUBIC: Curve = {
  tex: String.raw`f(x) = \tfrac12 x^3 - 2x`,
  f: (x) => (x * x * x) / 2 - 2 * x,
  F: (x) => x ** 4 / 8 - x * x,
  range: [-2.25, 2.25],
  roots: [-2, 0, 2],
  heights: [-2.2, 2.2],
  walk: [-2, 0],
};

/** One step from x0 to x1 and the piece of the walk that it adds, from p0 to p1. */
export interface Strip {
  x0: number;
  x1: number;
  height: number;
  p0: number;
  p1: number;
}

export const tidy = (value: number) => Math.round(value * 1e6) / 1e6;

/** The next multiple of dx in one direction. */
export const nextLine = (x: number, dx: number, dir: 1 | -1) =>
  tidy(dx * (dir > 0 ? Math.floor(x / dx + 1e-6) + 1 : Math.ceil(x / dx - 1e-6) - 1));

/** Walks through the stops in order. Strips are cut at multiples of dx and use the height at their middle. */
export function walkThrough({ f, F }: Curve, stops: number[], dx: number): Strip[] {
  const strips: Strip[] = [];
  let p = F(stops[0]);
  for (let i = 1; i < stops.length; i += 1) {
    const dir = stops[i] > stops[i - 1] ? 1 : -1;
    for (let x = stops[i - 1]; Math.abs(stops[i] - x) > 1e-6; ) {
      const line = nextLine(x, dx, dir);
      const x1 = (stops[i] - line) * dir < 0 ? stops[i] : line;
      const height = f((x + x1) / 2);
      const p1 = p + height * (x1 - x);
      strips.push({ x0: x, x1, height, p0: p, p1 });
      [x, p] = [x1, p1];
    }
  }
  return strips;
}

/** Joins neighboring pieces of the walk that go the same way. */
export function legsOf(strips: Strip[]): Strip[][] {
  const legs: Strip[][] = [];
  for (const strip of strips) {
    const leg = legs[legs.length - 1];
    if (leg && (leg[0].p1 - leg[0].p0) * (strip.p1 - strip.p0) > 0) leg.push(strip);
    else legs.push([strip]);
  }
  return legs;
}

/** The bound whose F is closest to `target`. If several fit, the one nearest to `near`, or the right one in a tie. */
export function boundFor({ F, range, roots }: Curve, target: number, near: number): number {
  const ends = [range[0], ...roots, range[1]];
  const fits = ends.slice(1).map((end, i) => {
    let [lo, hi] = [ends[i], end];
    const rises = F(hi) > F(lo);
    for (let k = 0; k < 40; k += 1) {
      const mid = (lo + hi) / 2;
      if (F(mid) < target === rises) lo = mid;
      else hi = mid;
    }
    return { x: lo, miss: Math.abs(F(lo) - target) };
  });
  const best = Math.min(...fits.map((fit) => fit.miss));
  return fits
    .filter((fit) => fit.miss < best + 1e-6)
    .reduce((a, b) => (Math.abs(b.x - near) < Math.abs(a.x - near) + 1e-6 ? b : a)).x;
}
