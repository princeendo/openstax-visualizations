/** Every strip has this thickness. All ends and all splits below are multiples of it. */
export const DX = 0.2;

/** One way to cut a region: strips at t run from the floor `low` to `high`. */
export interface Cut {
  from: number;
  to: number;
  /** Where the formula or the sign of a strip changes, so that a new integral starts. */
  split?: number;
  low: (t: number) => number;
  high: (t: number) => number;
  /** An antiderivative of high − low. */
  total: (t: number) => number;
}

export type RegionId = 'lens' | 'cross' | 'corner';

/** f = 3 − x² over g = x + 1. */
const LENS: Cut = {
  from: -2,
  to: 1,
  low: (x) => x + 1,
  high: (x) => 3 - x * x,
  total: (x) => 2 * x - x ** 2 / 2 - x ** 3 / 3,
};

/** f = 0.4x³ − 0.8x and g = 0.5x. They also meet at ±√3.25 = ±1.803. */
const CROSS: Cut = {
  from: -1.8,
  to: 1.8,
  split: 0,
  low: (x) => 0.5 * x,
  high: (x) => 0.4 * x ** 3 - 0.8 * x,
  total: (x) => 0.1 * x ** 4 - 0.65 * x ** 2,
};

/** Between y = √x, y = x − 2 and the x-axis, cut upright and cut level. */
const UPRIGHT: Cut = {
  from: 0,
  to: 4,
  split: 2,
  low: (x) => Math.max(0, x - 2),
  high: (x) => Math.sqrt(Math.max(0, x)),
  total: (x) => (2 / 3) * x ** 1.5 - Math.max(0, x - 2) ** 2 / 2,
};
const LEVEL: Cut = {
  from: 0,
  to: 2,
  low: (y) => y * y,
  high: (y) => y + 2,
  total: (y) => y ** 2 / 2 + 2 * y - y ** 3 / 3,
};

export const cutOf = (region: RegionId, level: boolean): Cut =>
  region === 'lens' ? LENS : region === 'cross' ? CROSS : level ? LEVEL : UPRIGHT;

export interface Strip {
  /** The middle of the strip. */
  t: number;
  low: number;
  /** high − low, negative where `high` is the lower curve. */
  size: number;
}

export function stripsOf(cut: Cut): Strip[] {
  return Array.from({ length: Math.round((cut.to - cut.from) / DX) }, (_, i) => {
    const t = Number((cut.from + (i + 0.5) * DX).toFixed(1));
    return { t, low: cut.low(t), size: cut.high(t) - cut.low(t) };
  });
}

/** The signed area of each part that needs its own integral. */
export function piecesOf({ from, to, split, total }: Cut): Array<{ from: number; to: number; area: number }> {
  const ends = split === undefined ? [from, to] : [from, split, to];
  return ends.slice(1).map((end, i) => ({ from: ends[i], to: end, area: total(end) - total(ends[i]) }));
}
