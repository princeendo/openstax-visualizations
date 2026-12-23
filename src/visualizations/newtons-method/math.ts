import type { ViewportBounds } from '../shared/plot';

export interface NewtonCase {
  id: 'square' | 'cubic';
  tex: string;
  f: (x: number) => number;
  df: (x: number) => number;
  roots: number[];
  rootName: string;
  /** The places where the tangent is level. */
  flat: number[];
  start: number;
  range: [number, number];
  home: ViewportBounds;
}

export const SQUARE: NewtonCase = {
  id: 'square',
  tex: 'f(x) = x^2 - 2',
  f: (x) => x * x - 2,
  df: (x) => 2 * x,
  roots: [-Math.SQRT2, Math.SQRT2],
  rootName: '√2',
  flat: [0],
  start: 2.6,
  range: [-3, 3],
  home: { xMin: -3.2, xMax: 4, yMin: -3.2, yMax: 7.6 },
};

export const CUBIC: NewtonCase = {
  id: 'cubic',
  tex: 'f(x) = x^3 - 2x + 2',
  f: (x) => x ** 3 - 2 * x + 2,
  df: (x) => 3 * x * x - 2,
  roots: [-1.7692923542386314],
  rootName: '−1.77',
  flat: [-Math.sqrt(2 / 3), Math.sqrt(2 / 3)],
  start: 0.5,
  range: [-2.5, 1.8],
  home: { xMin: -3, xMax: 2.9, yMin: -9.6, yMax: 5.6 },
};

export const CASES = [SQUARE, CUBIC];

/** The most guesses that can follow the start. */
export const MAX_STEPS = 17;

export function nextGuess(item: NewtonCase, x: number): number | null {
  const slope = item.df(x);
  return Math.abs(slope) < 1e-9 ? null : x - item.f(x) / slope;
}

/** The start and up to `count` guesses after it. Stops at a level tangent. */
export function guesses(item: NewtonCase, start: number, count: number): number[] {
  const all = [start];
  while (all.length <= count) {
    const next = nextGuess(item, all[all.length - 1]);
    if (next === null) break;
    all.push(next);
  }
  return all;
}

/** After more steps than this, rounding errors can grow enough to change where a start ends. */
const TRUSTED_STEPS = 40;

export type Ending = 'root' | 'cycle' | 'level' | 'long';

/** Where a start of the cubic ends, and the first guess within 0.001 of that ending. */
export function ending(start: number): { kind: Ending; steps: number } {
  const path = guesses(CUBIC, start, TRUSTED_STEPS);
  for (const [steps, x] of path.entries()) {
    if (Math.abs(x - CUBIC.roots[0]) < 0.001) return { kind: 'root', steps };
    if (Math.abs(x) < 0.001) return { kind: 'cycle', steps };
  }
  return { kind: path.length <= TRUSTED_STEPS ? 'level' : 'long', steps: path.length - 1 };
}

/** How far the tangent at x is from the curve at the root, where the curve has height 0. */
export const gapAtRoot = (item: NewtonCase, x: number, root: number) =>
  Math.abs(item.f(x) + item.df(x) * (root - x));

/** Neighboring starts of the cubic with the same ending, joined into pieces. */
export function endings(samples = 1500): { from: number; to: number; kind: Ending }[] {
  const [lo, hi] = CUBIC.range;
  const width = (hi - lo) / samples;
  const pieces: { from: number; to: number; kind: Ending }[] = [];
  for (let i = 0; i < samples; i++) {
    const { kind } = ending(lo + (i + 0.5) * width);
    const to = lo + (i + 1) * width;
    const last = pieces[pieces.length - 1];
    if (last?.kind === kind) last.to = to;
    else pieces.push({ from: lo + i * width, to, kind });
  }
  return pieces;
}

/** A frame around the root that shows the guess x at a readable size. It keeps the shape of the opening frame. */
export function lens(item: NewtonCase, x: number, root: number): ViewportBounds {
  const { home } = item;
  const w = home.xMax - home.xMin;
  const h = home.yMax - home.yMin;
  const scale = Math.max(Math.abs(x - root) / (0.36 * w), Math.abs(item.f(x)) / (0.6 * h));
  if (scale > 0.6) return home;
  const below = item.f(x) > 0 ? 0.3 : 0.7;
  return {
    xMin: root - 0.5 * w * scale,
    xMax: root + 0.5 * w * scale,
    yMin: -below * h * scale,
    yMax: (1 - below) * h * scale,
  };
}

/** The frame at time t of a steady zoom from a to b. */
export function zoomBetween(a: ViewportBounds, b: ViewportBounds, t: number): ViewportBounds {
  const q = (b.xMax - b.xMin) / (a.xMax - a.xMin);
  const s = Math.abs(q - 1) < 1e-9 ? t : (1 - q ** t) / (1 - q);
  const mix = (key: keyof ViewportBounds) => a[key] + (b[key] - a[key]) * s;
  return { xMin: mix('xMin'), xMax: mix('xMax'), yMin: mix('yMin'), yMax: mix('yMax') };
}
