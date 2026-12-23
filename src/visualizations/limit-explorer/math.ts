/** The input that the window leaves out. */
export const A = 1;
/** Narrowest window that still shows a piece of graph on each side of 1 on a phone. */
export const MIN_REACH = 0.05;
export const MAX_REACH = 0.8;

export type Side = 0 | 1; // 0 is from the left, 1 is from the right
export type Answer = number | 'none';

export interface LimitCase {
  id: string;
  label: string;
  /** Rows of the rule for x ≠ 1. The value at 1 is chosen separately. */
  rowsTex: string[];
  f: (x: number) => number;
  /** f(1) when the card is lifted. */
  dot: number;
  /** One-sided limits. null: f takes every value in [−1, 1] in every window. */
  limits: [number, number] | null;
}

export const CASES: LimitCase[] = [
  {
    id: 'hole',
    label: 'Hole',
    rowsTex: [String.raw`\frac{x^2 - 1}{x - 1} & x \neq 1`],
    f: (x) => (x * x - 1) / (x - 1),
    dot: 3.5,
    limits: [2, 2],
  },
  {
    id: 'jump',
    label: 'Jump',
    rowsTex: ['0.8x + 0.5 & x < 1', '0.4x + 2.4 & x > 1'],
    f: (x) => (x < A ? 0.8 * x + 0.5 : 0.4 * x + 2.4),
    dot: 2.05,
    limits: [1.3, 2.8],
  },
  {
    id: 'runaway',
    label: 'Runaway',
    rowsTex: [String.raw`\frac{0.6}{x - 1} + 1 & x \neq 1`],
    f: (x) => 0.6 / (x - A) + 1,
    dot: 1,
    limits: [-Infinity, Infinity],
  },
  {
    id: 'wave',
    label: 'Endless wave',
    rowsTex: [String.raw`\sin\!\left(\frac{1}{x - 1}\right) & x \neq 1`],
    f: (x) => Math.sin(1 / (x - A)),
    dot: 0,
    limits: null,
  },
];

/** Edges stop at hundredths, so the x that is shown is the x that is used. */
export const roundReach = (reach: number) => Math.min(MAX_REACH, Math.max(MIN_REACH, Math.round(reach * 100) / 100));

export const edge = (side: Side, reach: number) => (side ? A + reach : A - reach);

/** Lowest and highest output over the window on one side of 1, with 1 left out. */
export function shadow(item: LimitCase, side: Side, reach: number): [number, number] {
  if (!item.limits) return [-1, 1];
  const ends = [item.f(edge(side, reach)), item.limits[side]];
  return [Math.min(...ends), Math.max(...ends)];
}

export function twoSidedLimit({ limits }: LimitCase): number | null {
  return limits && limits[0] === limits[1] ? limits[0] : null;
}

/** Points on one side, evenly spaced in 1/(x − 1) so the wave stays resolved near 1. */
export function branch(item: LimitCase, side: Side, xFar: number) {
  const points: Array<{ x: number; y: number }> = [];
  for (let u = 1 / Math.abs(xFar - A); u <= 100; u += 0.06) {
    const x = edge(side, 1 / u);
    points.push({ x, y: item.f(x) });
  }
  return points;
}
