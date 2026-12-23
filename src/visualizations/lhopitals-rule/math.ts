export type PairId = 'sine' | 'filled' | 'flat' | 'again';

/** A numerator f and a denominator g near x = 0, with their slopes and the window that shows them. */
export interface Pair {
  f: (x: number) => number;
  g: (x: number) => number;
  df: (x: number) => number;
  dg: (x: number) => number;
  /** The pair of slopes, when the rule must be used again. */
  next?: PairId;
  /** Inputs the student can reach at zoom 1. */
  lo: number;
  hi: number;
  /** Edges of the two pictures. Both use one unit, so the top follows from the width. */
  window: { xMin: number; xMax: number; gMin: number; gMax: number; yMin: number };
}

const sine: Pair = {
  f: Math.sin,
  g: (x) => x / 2,
  df: Math.cos,
  dg: () => 0.5,
  lo: -0.9,
  hi: 2,
  window: { xMin: -1, xMax: 2.1, gMin: -0.6, gMax: 2.1, yMin: -0.95 },
};

const flat: Pair = {
  f: (x) => 1 - Math.cos(x),
  g: (x) => (x * x) / 4,
  df: Math.sin,
  dg: (x) => x / 2,
  next: 'again',
  lo: -0.9,
  hi: 2,
  // Room for a slope triangle that starts at x = 2.
  window: { xMin: -1, xMax: 3.1, gMin: -0.6, gMax: 2.25, yMin: -1 },
};

export const PAIRS: Record<PairId, Pair> = {
  sine,
  filled: {
    f: (x) => 1 + x,
    g: (x) => 2 + x,
    df: () => 1,
    dg: () => 1,
    lo: -1,
    hi: 1,
    window: { xMin: -1.2, xMax: 1.4, gMin: -0.5, gMax: 3.4, yMin: -0.6 },
  },
  flat,
  // The slopes of "flat" are the first pair. The window stays, so its slope bars can become the new heights.
  again: { ...sine, window: flat.window },
};

/** The limit of f/g at 0: divide if the denominator is not 0, else divide the slopes, else use the next pair. */
export function limitAtZero({ f, g, df, dg, next }: Pair): number {
  if (g(0) !== 0) return f(0) / g(0);
  if (dg(0) !== 0) return df(0) / dg(0);
  return next ? limitAtZero(PAIRS[next]) : NaN;
}

/** Two decimals, or as many as it takes to show that a ratio near the limit is not the limit. */
export function ratioText(ratio: number, limit: number): string {
  let digits = 2;
  while (ratio !== limit && digits < 9 && Number(ratio.toFixed(digits)) === limit) digits += 1;
  return String(Number(ratio.toFixed(digits)));
}

/** Input whose path point (g, f) is nearest to the pointer. Of two equal ones, the input nearer to `current` wins. */
export function nearestInput(
  { f, g }: Pair,
  pointer: { x: number; y: number },
  current: number,
  lo: number,
  hi: number,
): number {
  let best = current;
  let least = Infinity;
  for (let i = 0; i <= 400; i += 1) {
    const x = lo + ((hi - lo) * i) / 400;
    const d = Math.hypot(g(x) - pointer.x, f(x) - pointer.y) + 1e-6 * Math.abs(x - current);
    if (d < least) {
      least = d;
      best = x;
    }
  }
  return best;
}
