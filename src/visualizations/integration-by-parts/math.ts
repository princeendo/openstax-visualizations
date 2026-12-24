import { clamp } from '../shared/plot';

export type ExampleId = 'ln' | 'lnLate' | 'xcos' | 'swap';

export interface Example {
  id: ExampleId;
  label: string;
  /** Width and height of the box at x. */
  v: (x: number) => number;
  u: (x: number) => number;
  /** An antiderivative of v · u′. */
  other: (x: number) => number;
  /** The usual graph u · v′ against x, when v is not x itself. */
  graph?: (x: number) => number;
  min: number;
  max: number;
  a: number;
  b: number;
  /** The step of x that makes one strip. */
  dx: number;
  vMax: number;
  uMax: number;
}

const HALF_PI = Math.PI / 2;
const xcosx = (x: number) => x * Math.cos(x);

export const EXAMPLES: Record<ExampleId, Example> = {
  ln: {
    id: 'ln', label: 'ln x from 1',
    v: (x) => x, u: Math.log, other: (x) => x,
    min: 1, max: Math.E, a: 1, b: 1.6, dx: (Math.E - 1) / 8, vMax: Math.E, uMax: 1,
  },
  lnLate: {
    id: 'lnLate', label: 'ln x from 2',
    v: (x) => x, u: Math.log, other: (x) => x,
    min: 1, max: 4, a: 2, b: 2.5, dx: 0.25, vMax: 4, uMax: Math.log(4),
  },
  xcos: {
    id: 'xcos', label: 'x cos x, u = x',
    v: Math.sin, u: (x) => x, other: (x) => -Math.cos(x), graph: xcosx,
    min: 0, max: HALF_PI, a: 0, b: HALF_PI / 2, dx: HALF_PI / 10, vMax: 1, uMax: HALF_PI,
  },
  swap: {
    id: 'swap', label: 'x cos x, u = cos x',
    v: (x) => (x * x) / 2, u: Math.cos, other: (x) => (x * x * Math.cos(x)) / 2 - x * Math.sin(x) - Math.cos(x), graph: xcosx,
    min: 0, max: HALF_PI, a: 0, b: HALF_PI / 2, dx: HALF_PI / 10, vMax: (HALF_PI * HALF_PI) / 2, uMax: 1,
  },
};

export const GAP = 0.05;

/** Steps of 0.01, with the exact end of the range (e or π/2) in place of the last step. */
export const snap = (ex: Example, x: number) => {
  const rounded = Math.round(x * 100) / 100;
  return ex.max - rounded < 0.006 ? ex.max : Math.max(ex.min, rounded);
};

/** The last box is the first box plus the two piles. `other` is negative when u falls. */
export function piles(ex: Example, a: number, b: number) {
  const first = ex.u(a) * ex.v(a);
  const last = ex.u(b) * ex.v(b);
  const other = ex.other(b) - ex.other(a);
  return { first, last, other, wanted: last - first - other };
}

/** Edges of the strips: whole steps from a, then what is left up to b. */
export function edges(ex: Example, a: number, b: number): number[] {
  const count = Math.max(1, Math.ceil((b - a) / ex.dx - 1e-6));
  return Array.from({ length: count + 1 }, (_, i) => (i === count ? b : a + i * ex.dx));
}

/** The x whose corner is nearest to the point (v, u). */
export function nearest(ex: Example, v: number, u: number, from: number, to: number): number {
  let best = from;
  let miss = Infinity;
  for (let i = 0; i <= 400; i += 1) {
    const x = clamp(from + ((to - from) * i) / 400, from, to);
    const d = Math.hypot(ex.v(x) - v, ex.u(x) - u);
    if (d < miss) [best, miss] = [x, d];
  }
  return best;
}
