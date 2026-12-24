export type CurveId = 'sine' | 'cubic' | 'bell';

export interface Curve {
  id: CurveId;
  label: string;
  f: (x: number) => number;
  slope: (x: number) => number;
  /** Second derivative: its sign says which way the curve bends. */
  bend: (x: number) => number;
  a: number;
  width: number;
  /** Largest left end, when the interval can slide. */
  aMax?: number;
  /** Where the bend changes, when that is worth marking. */
  bendChange?: number;
  yMax: number;
}

export const CURVES: Record<CurveId, Curve> = {
  sine: {
    id: 'sine',
    label: '1.6 sin x + 1.8',
    f: (x) => 1.6 * Math.sin(x) + 1.8,
    slope: (x) => 1.6 * Math.cos(x),
    bend: (x) => -1.6 * Math.sin(x),
    a: 0,
    width: 1.6,
    yMax: 3.9,
  },
  cubic: {
    id: 'cubic',
    label: '0.35x³ − 0.8x + 2',
    f: (x) => 0.35 * x ** 3 - 0.8 * x + 2,
    slope: (x) => 1.05 * x * x - 0.8,
    bend: (x) => 2.1 * x,
    a: -1.5,
    width: 4,
    yMax: 6.2,
  },
  bell: {
    id: 'bell',
    label: 'e^(−x²)',
    f: (x) => Math.exp(-x * x),
    slope: (x) => -2 * x * Math.exp(-x * x),
    bend: (x) => (4 * x * x - 2) * Math.exp(-x * x),
    a: 0,
    width: 0.5,
    aMax: 1,
    bendChange: Math.SQRT1_2,
    yMax: 1.15,
  },
};

export interface Panel {
  x0: number;
  mid: number;
  x1: number;
  y0: number;
  y1: number;
  yMid: number;
  /** Slope of the curve in the middle. */
  slope: number;
  /** Height of the curve above the chord in the middle. Negative when the curve hangs below. */
  rise: number;
}

export interface Rules {
  panels: Panel[];
  trapezoid: number;
  midpoint: number;
  /** Two thirds of the way from the trapezoid to the midpoint. OpenStax calls this S with n = 2 × panels. */
  simpson: number;
}

export function rules(curve: Curve, a: number, count: number): Rules {
  const w = curve.width / count;
  const panels = Array.from({ length: count }, (_, i): Panel => {
    const x0 = a + i * w;
    const mid = x0 + w / 2;
    const x1 = x0 + w;
    const [y0, yMid, y1] = [x0, mid, x1].map(curve.f);
    return { x0, mid, x1, y0, y1, yMid, slope: curve.slope(mid), rise: yMid - (y0 + y1) / 2 };
  });
  const sum = (height: (p: Panel) => number) => panels.reduce((total, p) => total + height(p) * w, 0);
  const trapezoid = sum((p) => (p.y0 + p.y1) / 2);
  const midpoint = sum((p) => p.yMid);
  return { panels, trapezoid, midpoint, simpson: (trapezoid + 2 * midpoint) / 3 };
}

/** The true area. Simpson with 256 panels is right to about 11 digits on these curves. */
export const trueArea = (curve: Curve, a: number) => rules(curve, a, 256).simpson;

export const chordAt = (p: Panel, x: number) => p.y0 + ((p.y1 - p.y0) * (x - p.x0)) / (p.x1 - p.x0);

/** The parabola through the two ends and the middle of the panel. */
export function parabolaAt(p: Panel, x: number): number {
  const u = (2 * (x - p.mid)) / (p.x1 - p.x0);
  return chordAt(p, x) + p.rise * (1 - u * u);
}

export const tangentAt = (p: Panel, x: number) => p.yMid + p.slope * (x - p.mid);

export const SAMPLES = 48;
export const sample = (p: Panel) => Array.from({ length: SAMPLES + 1 }, (_, i) => p.x0 + ((p.x1 - p.x0) * i) / SAMPLES);

/** True when the curve stays between its chord and its tangent in every panel. */
export const enclosed = (curve: Curve, panels: Panel[]) =>
  panels.every((p) => sample(p).every((x) => (curve.f(x) - chordAt(p, x)) * (curve.f(x) - tangentAt(p, x)) <= 1e-12));

export interface Mark {
  x: number;
  y: number;
  /** 1 where f is above g, −1 where it is below. */
  sign: number;
}

/**
 * One place for a + or − sign inside each region between two graphs in a panel.
 * Two corners that join where the gap is smallest count as two regions.
 * A region without room for a sign of size `w` by `h` at a distance `inset` from the panel sides gets none.
 */
export function marksBetween(p: Panel, f: (x: number) => number, g: (x: number) => number, w: number, h: number, inset: number): Mark[] {
  const out: (Mark & { room: number })[] = [];
  let sign = 0;
  let size = 0;
  let shrinking = false;
  for (const x of sample(p)) {
    const d = f(x) - g(x);
    const nextSign = Math.abs(d) < 1e-9 ? 0 : Math.sign(d);
    const nextSize = Math.abs(d);
    if (nextSign !== sign || (shrinking && nextSize > size)) out.push({ x, y: 0, sign: nextSign, room: 0 });
    shrinking = nextSign === sign && nextSize < size;
    sign = nextSign;
    size = nextSize;
    if (sign === 0 || Math.min(x - p.x0, p.x1 - x) < inset) continue;
    const across = [x - w / 2, x, x + w / 2];
    const [upper, lower] = sign > 0 ? [f, g] : [g, f];
    const ceiling = Math.min(...across.map(upper));
    const floor = Math.max(...across.map(lower));
    const best = out[out.length - 1];
    if (ceiling - floor > best.room) Object.assign(best, { x, y: (ceiling + floor) / 2, room: ceiling - floor });
  }
  return out.filter(({ room }) => room >= h).map(({ x, y, sign }) => ({ x, y, sign }));
}

export function bendOf(curve: Curve, a: number): 'down' | 'up' | 'mixed' {
  const ends = [curve.bend(a), curve.bend(a + curve.width)];
  if (ends.every((v) => v <= 0)) return 'down';
  return ends.every((v) => v >= 0) ? 'up' : 'mixed';
}

/** Moves label positions apart to at least `gap`, keeping their order and their common center. */
export function spread(positions: number[], gap: number): number[] {
  const order = positions.map((_, i) => i).sort((i, j) => positions[i] - positions[j]);
  const out = [...positions];
  order.forEach((i, k) => {
    if (k > 0) out[i] = Math.max(out[i], out[order[k - 1]] + gap);
  });
  const shift = out.reduce((sum, y, i) => sum + y - positions[i], 0) / out.length;
  return out.map((y) => y - shift);
}
