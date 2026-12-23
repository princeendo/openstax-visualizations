import type { Point } from '../inverse-reflection/math';

export type PresetId = 'square' | 'cubic' | 'sine' | 'cosine';

export interface Preset {
  id: PresetId;
  label: string;
  /** f(a) */
  tex: string;
  /** The inverse, written in b. */
  inverseTex: string;
  /** The slope of the inverse at b. */
  ruleTex: string;
  f: (a: number) => number;
  slope: (a: number) => number;
  /** The inputs that P can reach. */
  aMin: number;
  aMax: number;
  /** The curve is drawn on these inputs, as far as the sheet goes. */
  drawn: [number, number];
  /** Both axes of the sheet run from lo to lo + SPAN, so it can turn over y = x. */
  lo: number;
  /** An input where the tangent is level. */
  level?: number;
  /** Where the unit circle that shares b with this curve is centered on the input axis. */
  circleX?: number;
}

export const SPAN = 6.6;
const CUBIC_MAX = 1.4;

export const PRESETS: Preset[] = [
  {
    id: 'square',
    label: 'a², a ≥ 0',
    tex: String.raw`a^2,\; a \ge 0`,
    inverseTex: String.raw`\sqrt{b}`,
    ruleTex: String.raw`\frac{1}{2a} = \frac{1}{2\sqrt{b}}`,
    f: (a) => a * a,
    slope: (a) => 2 * a,
    aMin: 0,
    aMax: 1.55,
    drawn: [0, 3],
    lo: -0.95,
    level: 0,
  },
  {
    id: 'cubic',
    label: '0.35a³ + 0.5a',
    tex: '0.35a^3 + 0.5a',
    inverseTex: 'f^{-1}(b)',
    ruleTex: String.raw`\frac{1}{1.05a^2 + 0.5}`,
    f: (a) => 0.35 * a ** 3 + 0.5 * a,
    slope: (a) => 1.05 * a * a + 0.5,
    aMin: -CUBIC_MAX,
    aMax: CUBIC_MAX,
    drawn: [-3, 3],
    lo: -2.2,
  },
  {
    id: 'sine',
    label: 'sin a',
    tex: String.raw`\sin a`,
    inverseTex: String.raw`\arcsin b`,
    ruleTex: String.raw`\frac{1}{\cos a} = \frac{1}{\sqrt{1 - b^2}}`,
    f: Math.sin,
    slope: Math.cos,
    aMin: -Math.PI / 2,
    aMax: Math.PI / 2,
    drawn: [-Math.PI / 2, Math.PI / 2],
    lo: -2.2,
    level: Math.PI / 2,
    circleX: 3.3,
  },
  {
    id: 'cosine',
    label: 'cos a',
    tex: String.raw`\cos a`,
    inverseTex: String.raw`\arccos b`,
    ruleTex: String.raw`\frac{1}{-\sin a} = -\frac{1}{\sqrt{1 - b^2}}`,
    f: Math.cos,
    slope: (a) => -Math.sin(a),
    aMin: 0,
    aMax: Math.PI,
    drawn: [0, Math.PI],
    lo: -2.2,
    level: Math.PI,
    circleX: -1.1,
  },
];

/**
 * One tangent, read twice. rise: its change for 1 to the right.
 * across: its change for 1 up, or null when it is level and never gets there.
 */
export function readTangent(preset: Preset, a: number): { b: number; rise: number; across: number | null } {
  const slope = preset.slope(a);
  const rise = Math.abs(slope) < 1e-9 ? 0 : slope;
  return { b: preset.f(a), rise, across: rise === 0 ? null : 1 / rise };
}

/**
 * For a whole-number slope of 2 or more, the staircase beside the tangent over a run of 1:
 * 1 up, then 1/rise to the right, rise times. Each segment is [x0, y0, x1, y1]. Otherwise empty.
 */
export function unitSteps(a: number, b: number, rise: number): [number, number, number, number][] {
  if (rise < 2 || Math.abs(rise - Math.round(rise)) > 1e-9) return [];
  return Array.from({ length: Math.round(rise) }, (_, k): [number, number, number, number][] => {
    const x = a + k / rise;
    const top = b + k + 1;
    return [[x, top - 1, x, top], [x, top, x + 1 / rise, top]];
  }).flat();
}

/** The part of the line through p in direction d that lies on the sheet [lo, hi]². p is on the sheet. */
export function clipToSheet(p: Point, d: Point, lo: number, hi: number): [Point, Point] {
  let from = -Infinity;
  let to = Infinity;
  for (const [start, step] of [[p.x, d.x], [p.y, d.y]]) {
    if (step === 0) continue;
    const ends = [(lo - start) / step, (hi - start) / step];
    from = Math.max(from, Math.min(...ends));
    to = Math.min(to, Math.max(...ends));
  }
  return [from, to].map((t) => ({ x: p.x + t * d.x, y: p.y + t * d.y })) as [Point, Point];
}

/** The input whose mark, as placed on the screen, is closest to the pointer. */
export function closestInput(preset: Preset, place: (a: number) => Point, target: Point): number {
  let best = preset.aMin;
  let bestDistance = Infinity;
  for (let i = 0; i <= 400; i += 1) {
    const a = preset.aMin + ((preset.aMax - preset.aMin) * i) / 400;
    const p = place(a);
    const distance = Math.hypot(p.x - target.x, p.y - target.y);
    if (distance < bestDistance) [best, bestDistance] = [a, distance];
  }
  return best;
}
