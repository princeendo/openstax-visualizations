import type { ViewportBounds } from '../shared/plot';

export type Axis = 'x' | 'y';

export interface Point {
  x: number;
  y: number;
}

/** A place where a shadow stops. An open end is a value that no point of the curve lands on. */
interface ShadowEnd extends Point {
  closed: boolean;
}

export interface Relation {
  id: string;
  label: string;
  formulaTex: string;
  outputs: (x: number) => number[];
  /** Points along each piece, running far outside the frame because flattening brings them in. */
  branches: Point[][];
  /** Axes on which the shadow is two layers thick. */
  doubled: Record<Axis, boolean>;
  ends: Record<Axis, ShadowEnd[]>;
  /** Edges of the frame where the shadow carries on. */
  continues: { axis: Axis; sign: 1 | -1 }[];
  setTex: Record<Axis, string>;
  /** x-values the probe settles on when dragged close to them. */
  landmarks: number[];
  predict: { axis: Axis; start: number[]; ask: string };
  found: Record<Axis, string>;
}

// Equal scales: the frame is drawn at the same ratio, so the circle is round.
export const BOUNDS: ViewportBounds = { xMin: -4.2, xMax: 4.2, yMin: -2.9, yMax: 2.9 };

const arc = (turns: number): Point[] =>
  Array.from({ length: 240 * turns + 1 }, (_, i) => {
    const angle = (i * Math.PI) / 120;
    // Exact zeros keep the ends of the arc on one layer.
    const exact = (v: number) => (Math.abs(v) < 1e-12 ? 0 : 2 * v);
    return { x: exact(Math.cos(angle)), y: exact(Math.sin(angle)) };
  });

const half = (x: number): number[] => (Math.abs(x) > 2 ? [] : [Math.sqrt(4 - x * x)]);
const at = (x: number, y: number, closed = true): ShadowEnd => ({ x, y, closed });

const hyperbola = (sign: 1 | -1): Point[] =>
  Array.from({ length: 241 }, (_, i) => {
    const u = sign * 300 ** (i / 120 - 1);
    return { x: 0.5 + u, y: 1 / u };
  });

export const RELATIONS: Relation[] = [
  {
    id: 'semicircle',
    label: '√(4 − x²)',
    formulaTex: String.raw`y = \sqrt{4 - x^2}`,
    outputs: half,
    branches: [arc(0.5)],
    doubled: { x: false, y: true },
    ends: { x: [at(-2, 0), at(2, 0)], y: [at(-2, 0), at(2, 0), at(0, 2)] },
    continues: [],
    setTex: { x: '[-2, 2]', y: '[0, 2]' },
    landmarks: [-2, 2],
    predict: {
      axis: 'y',
      start: [-1, 1],
      ask: 'The curve will be flattened sideways onto the y-axis. Move the two marks to where its shadow will begin and end.',
    },
    found: {
      x: 'The shadow on the x-axis runs from −2 to 2: every input that has a point above it. That is the domain. It is one layer thick, so each input has one output, and the curve is a function.',
      y: 'The shadow on the y-axis runs from 0 to 2: every height the curve reaches. That is the range. The inputs go down to −2, but no height is below 0. There are two layers because opposite inputs, such as −1 and 1, land at the same height. The level line joins such a pair. Only 0, at the top, has no partner. Pairs like this are allowed: each input still has one output. But what if you start from a height and want its input? See Section 1.4.',
    },
  },
  {
    id: 'circle',
    label: 'x² + y² = 4',
    formulaTex: 'x^2 + y^2 = 4',
    outputs: (x) => half(x).flatMap((y) => (y === 0 ? [0] : [y, -y])),
    branches: [arc(1)],
    doubled: { x: true, y: true },
    ends: { x: [at(-2, 0), at(2, 0)], y: [at(0, -2), at(0, 2)] },
    continues: [],
    setTex: { x: '[-2, 2]', y: '[-2, 2]' },
    landmarks: [-2, 2],
    predict: {
      axis: 'x',
      start: [-1, 1],
      ask: 'The top half alone casts a shadow from −2 to 2 on the x-axis. Now the bottom half is added. Move the marks to where the new shadow will begin and end. What else will change?',
    },
    found: {
      x: 'The shadow is no wider, but it now has two layers, because the top and bottom halves land on the same inputs. Only the ends, −2 and 2, catch a single point. One input with two outputs is enough: the circle is not a function. A vertical line that hits twice is a close look at one place in this double layer.',
      y: 'The heights run from −2 to 2. Two layers on the y-axis do not decide anything: they only say that two inputs share a height. Flatten onto the x-axis to test for a function.',
    },
  },
  {
    id: 'root',
    label: '√(x + 2)',
    formulaTex: String.raw`y = \sqrt{x + 2}`,
    outputs: (x) => (x < -2 ? [] : [Math.sqrt(x + 2)]),
    branches: [Array.from({ length: 241 }, (_, i) => ({ x: (i / 20) ** 2 - 2, y: i / 20 }))],
    doubled: { x: false, y: false },
    ends: { x: [at(-2, 0)], y: [at(-2, 0)] },
    continues: [
      { axis: 'x', sign: 1 },
      { axis: 'y', sign: 1 },
    ],
    setTex: { x: String.raw`[-2, \infty)`, y: String.raw`[0, \infty)` },
    landmarks: [-2],
    predict: {
      axis: 'y',
      start: [1],
      ask: 'This curve climbs more and more slowly. Mark the top of its shadow on the y-axis, or move the mark to the top edge if there is no top.',
    },
    found: {
      x: 'The shadow starts at −2 and never stops to the right. Left of −2, x + 2 is negative and has no real square root, so nothing lands there.',
      y: 'The shadow has no top. Points far to the right, outside the frame, slid in and landed above the part you could see. To reach a height y, go out to x = y² − 2. Height 10 needs x = 98.',
    },
  },
  {
    id: 'reciprocal',
    label: '1/(x − 0.5)',
    formulaTex: String.raw`y = \frac{1}{x - 0.5}`,
    outputs: (x) => (x === 0.5 ? [] : [1 / (x - 0.5)]),
    branches: [hyperbola(-1), hyperbola(1)],
    doubled: { x: false, y: false },
    ends: { x: [at(0.5, 0, false)], y: [at(0, 0, false)] },
    continues: [
      { axis: 'x', sign: 1 },
      { axis: 'x', sign: -1 },
      { axis: 'y', sign: 1 },
      { axis: 'y', sign: -1 },
    ],
    setTex: {
      x: String.raw`(-\infty, 0.5) \cup (0.5, \infty)`,
      y: String.raw`(-\infty, 0) \cup (0, \infty)`,
    },
    landmarks: [0.5],
    predict: {
      axis: 'y',
      start: [1],
      ask: 'The curve will be flattened sideways onto the y-axis. Will its shadow miss any height? Move the mark to where you expect a gap.',
    },
    found: {
      x: 'The shadow covers every input except 0.5, where the formula would divide by zero. The two pieces close in on that hole but never fill it.',
      y: 'The one missing height is 0. A fraction with 1 on top is never zero. Points far out to the left and right land very close to 0, but never on it.',
    },
  },
];

/**
 * Move a point toward an axis: amount 0 leaves it on the curve and 1 lands it.
 * `layer` is the side of the axis it comes from when the shadow is doubled, and 0 otherwise.
 */
export function flatten(p: Point, relation: Relation, axis: Axis, amount: number): Point & { layer: number } {
  return axis === 'x'
    ? { x: p.x, y: p.y * (1 - amount), layer: relation.doubled.x ? amount * Math.sign(p.y) : 0 }
    : { x: p.x * (1 - amount), y: p.y, layer: relation.doubled.y ? amount * Math.sign(p.x) : 0 };
}
