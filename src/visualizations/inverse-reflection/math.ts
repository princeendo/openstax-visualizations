import { formatNum } from '../shared/plot';

export type InversePresetId = 'cubic' | 'quadratic' | 'sine';

export interface Point {
  x: number;
  y: number;
}

export interface InversePreset {
  id: InversePresetId;
  label: string;
  f: (x: number) => number;
  /** All real x with f(x) = b. Only those inside the window matter. */
  solve: (b: number) => number[];
  /** The window shows inputs from −aMax to aMax. */
  aMax: number;
  bMin: number;
  bMax: number;
  /** Intervals on which f only rises or only falls, principal piece first. */
  pieces: [number, number][];
  /** f(a) */
  tex: string;
  /** The inverse with every input kept, if there is one, written in the variable v. */
  inverse?: (v: string) => string;
  /** Pieces the student may keep, and the inverse each one gives. */
  keeps: { label: string; piece: number; tex: string; inverse: (v: string) => string }[];
}

const H = Math.PI / 2;
const SINE_MAX = (13 * Math.PI) / 12;
const CUBIC_MAX = 1.5;
const QUADRATIC_MAX = 2.1;

export const INVERSE_PRESETS: InversePreset[] = [
  {
    id: 'cubic',
    label: 'a³',
    f: (x) => x ** 3,
    solve: (b) => [Math.cbrt(b)],
    aMax: CUBIC_MAX,
    bMin: -(CUBIC_MAX ** 3),
    bMax: CUBIC_MAX ** 3,
    pieces: [[-CUBIC_MAX, CUBIC_MAX]],
    tex: 'a^3',
    inverse: (v) => `\\sqrt[3]{${v}}`,
    keeps: [],
  },
  {
    id: 'quadratic',
    label: 'a² − 1',
    f: (x) => x * x - 1,
    solve: (b) => {
      if (b < -1) return [];
      const root = Math.sqrt(b + 1);
      return root === 0 ? [0] : [root, -root];
    },
    aMax: QUADRATIC_MAX,
    bMin: -1,
    bMax: QUADRATIC_MAX ** 2 - 1,
    pieces: [
      [0, QUADRATIC_MAX],
      [-QUADRATIC_MAX, 0],
    ],
    tex: 'a^2 - 1',
    keeps: [
      { label: 'a ≥ 0', piece: 0, tex: String.raw`a \ge 0`, inverse: (v) => `\\sqrt{${v} + 1}` },
      { label: 'a ≤ 0', piece: 1, tex: String.raw`a \le 0`, inverse: (v) => `-\\sqrt{${v} + 1}` },
    ],
  },
  {
    id: 'sine',
    label: 'sin a',
    f: Math.sin,
    solve: (b) => {
      if (Math.abs(b) > 1) return [];
      const s = Math.asin(b);
      const near = Math.abs(b) === 1 ? [s] : [s, Math.PI - s];
      return [0, -2 * Math.PI, 2 * Math.PI].flatMap((turn) => near.map((x) => x + turn));
    },
    aMax: SINE_MAX,
    bMin: -1,
    bMax: 1,
    pieces: [
      [-H, H],
      [H, SINE_MAX],
      [-SINE_MAX, -H],
    ],
    tex: String.raw`\sin a`,
    keeps: [
      {
        label: '−π/2 ≤ a ≤ π/2',
        piece: 0,
        tex: String.raw`-\tfrac{\pi}{2} \le a \le \tfrac{\pi}{2}`,
        inverse: (v) => `\\arcsin ${v}`,
      },
    ],
  },
];

/** The kept inputs, in the window, whose output is b. `piece` null keeps every input. */
export function inputsFor(preset: InversePreset, b: number, piece: number | null): number[] {
  const [lo, hi] = piece === null ? [-preset.aMax, preset.aMax] : preset.pieces[piece];
  return preset.solve(b).filter((x) => x >= lo - 1e-6 && x <= hi + 1e-6);
}

/**
 * Two decimals, or more where two would hide how far b is from a whole number. The graphs
 * are flat at 0 and ±1, so different inputs there would otherwise print the same output.
 */
export function formatOutput(b: number): string {
  const gap = Math.abs(b - Math.round(b));
  const digits = gap < 1e-9 ? 2 : Math.max(2, 1 - Math.floor(Math.log10(gap)));
  return formatNum(b, digits).replace(/(\.\d\d\d*?)0+$/, '$1').replace('-', '−');
}

export function nearest(values: number[], target: number): number {
  return values.reduce((best, v) => (Math.abs(v - target) < Math.abs(best - target) ? v : best));
}

/**
 * Turns the sheet about the line y = x and views it from straight ahead. The part of a
 * point along the line stays; the part across it shrinks by cos(π·turn).
 * turn = 0 is the front, 0.5 is edge-on, and 1 sends (x, y) to (y, x).
 */
export function turnPoint({ x, y }: Point, turn: number): Point {
  const along = (x + y) / 2;
  const across = ((x - y) / 2) * Math.cos(Math.PI * turn);
  return { x: along + across, y: along - across };
}

/** How far a pointer movement carries a mark along one axis of the turned sheet. */
export function moveAlongAxis(move: Point, axis: Point, turn: number): number {
  const e = turnPoint(axis, turn);
  return (move.x * e.x + move.y * e.y) / (e.x * e.x + e.y * e.y);
}
