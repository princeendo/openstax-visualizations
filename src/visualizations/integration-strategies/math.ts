import { formatNum } from '../shared/plot';

export type ProblemId = 'plain' | 'withX' | 'minus' | 'stretchExp' | 'partsExp' | 'bell';
export type MoveId = 'stretch' | 'angle' | 'split' | 'parts';
type Fn = (x: number) => number;

/** Part of each strip's height, and the place where that part lands. */
export interface Piece {
  part: Fn;
  to: Fn;
}

export interface Move {
  /** The new axis, and how it is made. */
  axis: string;
  ruleTex: string;
  pieces: Piece[];
  /** What the new axis does to a width, and how the height answers: before and after it is simplified. */
  trade?: { op: '×' | '÷'; by: string; height: [string, string] };
  /** The graph where the strips arrive, and the input at which it starts. */
  shape: Fn;
  from: number;
  shapeTex: string;
  known: boolean;
  why: string;
}

export interface Problem {
  tex: string;
  name: string;
  f: Fn;
  b: number;
  wall?: number;
  /** A string says why the move cannot start. */
  moves: Record<MoveId, Move | string>;
  wrong: { name: string; G: Fn; slope: Fn; note: string };
  /** The name of the area from 0 to x. */
  right: { name: string; note: string };
}

/** Every area is cut into the same number of strips. */
export const STRIPS = 10;

/** Simpson's rule. All integrands here are smooth on the interval. */
export function integrate(fn: Fn, a: number, b: number, n = 40): number {
  const h = (b - a) / n;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < n; i += 1) sum += (i % 2 ? 4 : 2) * fn(a + i * h);
  return (sum * h) / 3;
}

/** Two values that the student reads as the same number. */
export const looksEqual = (a: number, b: number) => formatNum(a, 2) === formatNum(b, 2);

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

export interface Block {
  x: number;
  w: number;
  y: number;
  h: number;
}

/** Strip k on its way from the x-axis (t = 0) to the new axis (t = 1). Each block has the same area at every t. */
export function carry(problem: Problem, pieces: Piece[], k: number, t: number): Block[] {
  const dx = problem.b / STRIPS;
  const x0 = k * dx;
  let below = 0;
  return pieces.map(({ part, to }) => {
    const area = integrate(part, x0, x0 + dx);
    const w = mix(dx, Math.abs(to(x0 + dx) - to(x0)), t);
    const block = { x: mix(2 * x0 + dx, to(x0) + to(x0 + dx), t) / 2 - w / 2, w, y: below * (1 - t), h: area / w };
    below += area / dx;
    return block;
  });
}

const square: Fn = (x) => x * x;
const same: Fn = (x) => x;
const gauss: Fn = (x) => Math.exp(-x * x);
const plain: Fn = (x) => 1 / (1 + x * x);
const withX: Fn = (x) => x / (1 + x * x);
const minus: Fn = (x) => 1 / (1 - x * x);
const stretchExp: Fn = (x) => x * gauss(x);
const partsExp: Fn = (x) => x * Math.exp(-x);

const NO_FACTORS = '1 + x² is never 0. It has no wall and no real factors, so there is nothing to split.';
const NO_FRACTION = 'This is not a fraction, so there is nothing to split.';
const NO_TRIANGLE = 'There is no 1 + x², no 1 − x² and no root here, so there is no triangle to use.';
const PASSES = 'The slope is the height of f at every x. You can test an answer from a table or a computer in the same way.';

/** With v = x, the strips keep their shape and only the other pile is new. If u falls, du is negative. */
const partsWithX = (f: Fn, uTex: string, why: string): Move => ({
  axis: 'v', ruleTex: `u=${uTex},\\; v=x`, pieces: [{ part: f, to: same }], shape: f, from: 0, shapeTex: f(0) > f(0.5) ? '-\\int v\\,du' : '\\int v\\,du', known: false, why,
});

export const PROBLEMS: Record<ProblemId, Problem> = {
  plain: {
    tex: '\\int_0^1 \\frac{1}{1+x^2}\\,dx',
    name: '1/(1 + x²)',
    f: plain,
    b: 1,
    moves: {
      stretch: {
        axis: 'u', ruleTex: 'u=1+x^2', pieces: [{ part: plain, to: (x) => 1 + x * x }],
        trade: { op: '×', by: '2x', height: ['\\frac{1}{1+x^2}\\div 2x', '\\frac{1}{2x\\,(1+x^2)}'] },
        shape: (u) => 1 / (2 * u * Math.sqrt(u - 1)), from: 1, shapeTex: '\\frac{1}{2u\\sqrt{u-1}}', known: false,
        why: 'A root is left in the height. The stretch divides each height by 2x, and there is no x on top to pay for it.',
      },
      angle: {
        axis: 'θ', ruleTex: 'x=\\tan\\theta', pieces: [{ part: plain, to: Math.atan }],
        trade: { op: '÷', by: '(1+x^2)', height: ['\\frac{1}{\\cancel{1+x^2}}\\times(\\cancel{1+x^2})', '1'] },
        shape: () => 1, from: 0, shapeTex: '1', known: true,
        why: 'It is a rectangle with height 1 and width π/4. The area is the angle itself: π/4 ≈ 0.785. This is the wall of Volume 1, §5.7.',
      },
      split: NO_FACTORS,
      parts: partsWithX(plain, '\\tfrac{1}{1+x^2}', 'The strips did not change. Above the box, the rest of the same hill is cut into level strips. Their length is x = √(1/y − 1), so a root is left.'),
    },
    wrong: {
      name: 'ln(1 + x²)', G: (x) => Math.log(1 + x * x), slope: (x) => 2 * x * plain(x),
      note: 'No. The slope is 2x times f, and 2x changes.',
    },
    right: { name: 'arctan x', note: PASSES },
  },
  withX: {
    tex: '\\int_0^1 \\frac{x}{1+x^2}\\,dx',
    name: 'x/(1 + x²)',
    f: withX,
    b: 1,
    moves: {
      stretch: {
        axis: 'u', ruleTex: 'u=1+x^2', pieces: [{ part: withX, to: (x) => 1 + x * x }],
        trade: { op: '×', by: '2x', height: ['\\frac{\\cancel{x}}{1+x^2}\\div 2\\cancel{x}', '\\frac{1}{2(1+x^2)}'] },
        shape: (u) => 1 / (2 * u), from: 0.1, shapeTex: '\\frac{1}{2u}', known: true,
        why: 'The x on top paid for the stretch, so no root is left. It is half of the area under 1/u from 1 to 2: ½ ln 2 ≈ 0.347.',
      },
      angle: {
        axis: 'θ', ruleTex: 'x=\\tan\\theta', pieces: [{ part: withX, to: Math.atan }],
        trade: { op: '÷', by: '(1+x^2)', height: ['\\frac{x}{\\cancel{1+x^2}}\\times(\\cancel{1+x^2})', 'x'] },
        shape: Math.tan, from: 0, shapeTex: '\\tan\\theta', known: true,
        why: 'It works if you remember that the area under tan θ is −ln(cos θ). It gives ½ ln 2 ≈ 0.347. The stretch needs less.',
      },
      split: NO_FACTORS,
      parts: partsWithX(withX, '\\tfrac{x}{1+x^2}', 'The strips did not change. Now you must take the level strips away from the box, and their length x still needs a root.'),
    },
    wrong: {
      name: 'ln(1 + x²)', G: (x) => Math.log(1 + x * x), slope: (x) => 2 * withX(x),
      note: 'Yes. The slope is 2 times f at every x, so half of this answer passes.',
    },
    right: { name: '½ ln(1 + x²)', note: PASSES },
  },
  minus: {
    tex: '\\int_0^{1/2} \\frac{1}{1-x^2}\\,dx',
    name: '1/(1 − x²)',
    f: minus,
    b: 0.5,
    wall: 1,
    moves: {
      stretch: {
        axis: 'u', ruleTex: 'u=x^2', pieces: [{ part: minus, to: square }],
        trade: { op: '×', by: '2x', height: ['\\frac{1}{1-x^2}\\div 2x', '\\frac{1}{2x\\,(1-x^2)}'] },
        shape: (u) => 1 / (2 * Math.sqrt(u) * (1 - u)), from: 0, shapeTex: '\\frac{1}{2\\sqrt{u}\\,(1-u)}', known: false,
        why: 'A root is left in the height. There is no x on top to pay for the stretch.',
      },
      angle: {
        axis: 'θ', ruleTex: 'x=\\sin\\theta', pieces: [{ part: minus, to: Math.asin }],
        trade: { op: '÷', by: '\\sqrt{1-x^2}', height: ['\\frac{1}{1-x^2}\\times\\sqrt{1-x^2}', '\\frac{1}{\\sqrt{1-x^2}}'] },
        shape: (a) => 1 / Math.cos(a), from: 0, shapeTex: '\\sec\\theta', known: true,
        why: 'It works if you remember that the area under sec θ is ln(sec θ + tan θ). It gives ½ ln 3 ≈ 0.549. The top is not level this time.',
      },
      split: {
        axis: 't', ruleTex: '\\frac{1/2}{1+x}+\\frac{1/2}{1-x}',
        pieces: [{ part: (x) => 0.5 / (1 + x), to: (x) => 1 + x }, { part: (x) => 0.5 / (1 - x), to: (x) => 1 - x }],
        shape: (d) => 1 / (2 * d), from: 0.1, shapeTex: '\\frac{1}{2t}', known: true,
        why: 'Each strip is two blocks, one for each factor. t is the distance to that block’s wall, x = −1 or x = 1. Together they fill half of 1/t from ½ to 3/2: ½ ln 3 ≈ 0.549.',
      },
      parts: partsWithX(minus, '\\tfrac{1}{1-x^2}', 'The strips did not change. Now you must take the level strips away from the box, and their length x still needs a root.'),
    },
    wrong: {
      name: 'arcsin x', G: Math.asin, slope: (x) => 1 / Math.sqrt(1 - x * x),
      note: 'No. The slope is close to f near x = 0, and then f gets ahead. The test must pass at every x.',
    },
    right: { name: '½ ln((1 + x)/(1 − x))', note: PASSES },
  },
  stretchExp: {
    tex: '\\int_0^1 x\\,e^{-x^2}\\,dx',
    name: 'x e^(−x²)',
    f: stretchExp,
    b: 1,
    moves: {
      stretch: {
        axis: 'u', ruleTex: 'u=x^2', pieces: [{ part: stretchExp, to: square }],
        trade: { op: '×', by: '2x', height: ['\\cancel{x}\\,e^{-x^2}\\div 2\\cancel{x}', '\\tfrac12 e^{-x^2}'] },
        shape: (u) => Math.exp(-u) / 2, from: 0, shapeTex: '\\tfrac12 e^{-u}', known: true,
        why: 'The x in front paid for the stretch. It is half of the area under e^(−u) from 0 to 1: ½(1 − 1/e) ≈ 0.316.',
      },
      angle: NO_TRIANGLE,
      split: NO_FRACTION,
      parts: 'With u = x, you first need the area under e^(−x²). That is another integral in this set. With v = ½x², the other pile is x³ e^(−x²), which is longer than the question.',
    },
    wrong: {
      name: '1 − e^(−x²)', G: (x) => 1 - gauss(x), slope: (x) => 2 * stretchExp(x),
      note: 'Yes. The slope is 2 times f at every x, so half of this answer passes.',
    },
    right: { name: '½(1 − e^(−x²))', note: PASSES },
  },
  partsExp: {
    tex: '\\int_0^1 x\\,e^{-x}\\,dx',
    name: 'x e^(−x)',
    f: partsExp,
    b: 1,
    moves: {
      stretch: {
        axis: 'u', ruleTex: 'u=x^2', pieces: [{ part: partsExp, to: square }],
        trade: { op: '×', by: '2x', height: ['\\cancel{x}\\,e^{-x}\\div 2\\cancel{x}', '\\tfrac12 e^{-x}'] },
        shape: (u) => Math.exp(-Math.sqrt(u)) / 2, from: 0, shapeTex: '\\tfrac12 e^{-\\sqrt{u}}', known: false,
        why: 'The x in front paid for the stretch, but the exponent was −x and not −x². So a root is left in the exponent.',
      },
      angle: NO_TRIANGLE,
      split: NO_FRACTION,
      parts: {
        axis: 'v', ruleTex: 'u=x,\\; v=1-e^{-x}', pieces: [{ part: partsExp, to: (x) => 1 - Math.exp(-x) }],
        trade: { op: '×', by: 'e^{-x}', height: ['x\\,\\cancel{e^{-x}}\\div\\cancel{e^{-x}}', 'x'] },
        shape: (v) => -Math.log(1 - v), from: 0, shapeTex: '\\int v\\,du=\\int_0^1 (1-e^{-x})\\,dx', known: true,
        why: 'The x became a height, so only 1 − e^(−x) is left in the level strips. Their area is 1/e. Take it from the box, 1 − 1/e, and 1 − 2/e ≈ 0.264 is left.',
      },
    },
    wrong: {
      name: '½x²(1 − e^(−x))', G: (x) => (x * x * (1 - Math.exp(-x))) / 2, slope: (x) => x * (1 - Math.exp(-x)) + (x * x * Math.exp(-x)) / 2,
      note: 'No. This multiplies an area for x by an area for e^(−x). The slope of a product has two parts, and neither is f.',
    },
    right: { name: '1 − (1 + x)e^(−x)', note: PASSES },
  },
  bell: {
    tex: '\\int_0^1 e^{-x^2}\\,dx',
    name: 'e^(−x²)',
    f: gauss,
    b: 1,
    moves: {
      stretch: {
        axis: 'u', ruleTex: 'u=x^2', pieces: [{ part: gauss, to: square }],
        trade: { op: '×', by: '2x', height: ['e^{-x^2}\\div 2x', '\\frac{e^{-x^2}}{2x}'] },
        shape: (u) => Math.exp(-u) / (2 * Math.sqrt(u)), from: 0, shapeTex: '\\frac{e^{-u}}{2\\sqrt{u}}', known: false,
        why: 'A root is left in the height. There is no x in front to pay for the stretch.',
      },
      angle: NO_TRIANGLE,
      split: NO_FRACTION,
      parts: partsWithX(gauss, 'e^{-x^2}', 'The strips did not change. Above the box, the rest of the same hill is cut into level strips. Their length is x = √(−ln y), so a root is left.'),
    },
    wrong: {
      name: '1 − e^(−x²)', G: (x) => 1 - gauss(x), slope: (x) => 2 * x * gauss(x),
      note: 'No. The slope is 2x times f, and 2x changes.',
    },
    right: { name: '½√π erf(x)', note: 'This is the answer from a computer. It passes, but erf is only a name for this area. It is not built from ordinary functions.' },
  },
};
