import type { ViewportBounds } from '../shared/plot';

export type PresetId = 'rising' | 'turning' | 'crossing';
export type Rule = 'left' | 'right' | 'midpoint' | 'trapezoid';
export type Total = Rule | 'lower' | 'upper';

/** A stretch where the curve goes one way. Its light pieces stack into one tower, with one side at `edge`. */
export interface Part {
  from: number;
  to: number;
  edge: number;
}

export interface Preset {
  id: PresetId;
  label: string;
  formulaTex: string;
  f: (x: number) => number;
  area: number;
  a: number;
  b: number;
  parts: Part[];
  minN: number;
  /** 2 keeps a divider on the turning point, so every slice goes one way. */
  stepN: number;
  bounds: ViewportBounds;
}

export interface Slice {
  x0: number;
  x1: number;
  left: number;
  right: number;
  part: Part;
}

export const MAX_N = 64;

const valley = (x: number) => 0.35 * x * x + 0.5;
const valleyTex = 'f(x) = 0.35x^2 + 0.5';

export const PRESETS: Preset[] = [
  {
    id: 'rising', label: 'Rising', formulaTex: valleyTex, f: valley,
    area: (0.35 * 2.5 ** 3) / 3 + 1.25, a: 0, b: 2.5,
    parts: [{ from: 0, to: 2.5, edge: 2.9 }],
    minN: 2, stepN: 1, bounds: { xMin: -0.5, xMax: 4.7, yMin: -0.45, yMax: 3.15 },
  },
  {
    id: 'turning', label: 'Down, then up', formulaTex: valleyTex, f: valley,
    area: (0.7 * 2 ** 3) / 3 + 2, a: -2, b: 2,
    parts: [{ from: -2, to: 0, edge: -2.3 }, { from: 0, to: 2, edge: 2.3 }],
    minN: 4, stepN: 2, bounds: { xMin: -3.8, xMax: 3.8, yMin: -0.6, yMax: 2.6 },
  },
  {
    id: 'crossing', label: 'Falling below zero', formulaTex: 'f(x) = 2 - 0.35x^2', f: (x) => 2 - 0.35 * x * x,
    area: 6 - (0.35 * 3 ** 3) / 3, a: 0, b: 3,
    parts: [{ from: 0, to: 3, edge: -0.3 }],
    minN: 4, stepN: 1, bounds: { xMin: -2, xMax: 3.6, yMin: -1.7, yMax: 2.45 },
  },
];

export function slices({ f, a, b, parts }: Preset, n: number): Slice[] {
  const dx = (b - a) / n;
  return Array.from({ length: n }, (_, i) => {
    const x0 = a + i * dx;
    const middle = x0 + dx / 2;
    return { x0, x1: x0 + dx, left: f(x0), right: f(x0 + dx), part: parts.find((p) => middle < p.to)! };
  });
}

/** Height of one slice's rectangle. A trapezoid counts at its mean height. */
export function heightOf(preset: Preset, slice: Slice, total: Total): number {
  const { left, right, x0, x1 } = slice;
  switch (total) {
    case 'left': return left;
    case 'right': return right;
    case 'midpoint': return preset.f((x0 + x1) / 2);
    case 'trapezoid': return (left + right) / 2;
    case 'lower': return Math.min(left, right);
    case 'upper': return Math.max(left, right);
  }
}

export function sum(preset: Preset, n: number, total: Total): number {
  const dx = (preset.b - preset.a) / n;
  return slices(preset, n).reduce((acc, slice) => acc + heightOf(preset, slice, total) * dx, 0);
}

/** The part of a slice that both rectangles cover, as a signed height from the axis. */
export function sharedHeight({ left, right }: Slice): number {
  if (left * right <= 0) return 0;
  return left > 0 ? Math.min(left, right) : Math.max(left, right);
}

/** The lower total split by sign: `above` − `below`. `belowShared` is the part of `below` that both rectangles cover. */
export function signedParts(preset: Preset, n: number) {
  const dx = (preset.b - preset.a) / n;
  const parts = { above: 0, below: 0, belowShared: 0 };
  for (const slice of slices(preset, n)) {
    const low = heightOf(preset, slice, 'lower');
    parts.above += Math.max(low, 0) * dx;
    parts.below += Math.max(-low, 0) * dx;
    parts.belowShared += Math.max(-sharedHeight(slice), 0) * dx;
  }
  return parts;
}

export function towerHeight({ f }: Preset, { from, to }: Part): number {
  return Math.abs(f(to) - f(from));
}

/** The slice count whose first divider is nearest to x. */
export function sliceCountAt({ a, b, minN, stepN }: Preset, x: number): number {
  const n = (b - a) / Math.max(x - a, 1e-6);
  return Math.min(MAX_N, Math.max(minN, Math.round(n / stepN) * stepN));
}
