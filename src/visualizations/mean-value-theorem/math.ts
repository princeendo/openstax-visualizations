export type CurveId = 'cubic' | 'parabola' | 'tent' | 'bounce' | 'drive' | 'level';

export interface Curve {
  label: string;
  /** The inputs that a and b can take. */
  reach: [number, number];
  /** The heights shown on the upper graph, and on the graph of what is left. */
  heights: [number, number];
  gaps: [number, number];
  /** Smallest move of the chord, and the space between grid lines, in units of height. */
  step: number;
  tick: number;
  /** Pixels for one unit of height divided by pixels for one unit of x. */
  aspect: number;
  corners: number[];
  /** Only the level curve uses `rise`, the height gained by its right end. */
  f: (x: number, rise: number) => number;
  slope: (x: number, rise: number) => number;
}

const plain = { step: 0.01, tick: 1, aspect: 1, corners: [] };

export const CURVES: Record<CurveId, Curve> = {
  cubic: {
    ...plain,
    label: 'Cubic',
    reach: [-2.2, 2.2],
    heights: [-1.5, 2.5],
    gaps: [-1.6, 1.6],
    f: (x) => 0.25 * x ** 3 - 0.9 * x + 0.5,
    slope: (x) => 0.75 * x * x - 0.9,
  },
  parabola: {
    ...plain,
    label: 'Parabola',
    reach: [-2.4, 2.4],
    heights: [-1.3, 1.7],
    gaps: [-2, 0.4],
    f: (x) => 0.3 * x * x - 0.4,
    slope: (x) => 0.6 * x,
  },
  drive: {
    ...plain,
    label: 'A drive',
    reach: [0, 3],
    heights: [-60, 200],
    gaps: [-56, 18],
    step: 1,
    tick: 50,
    aspect: 0.0065,
    f: (t) => 24 * t + 4 * t ** 3,
    slope: (t) => 24 + 12 * t * t,
  },
  tent: {
    ...plain,
    label: 'One corner',
    reach: [-2, 2],
    heights: [-0.7, 2.2],
    gaps: [-0.3, 2.3],
    corners: [0],
    f: (x) => 1.6 - Math.abs(x),
    slope: (x) => (x < 0 ? 1 : -1),
  },
  bounce: {
    ...plain,
    label: 'Two corners',
    reach: [-1.6, 1.6],
    heights: [-1.5, 2.3],
    gaps: [-1.9, 1.3],
    corners: [-1, 1],
    f: (x) => Math.abs(x * x - 1),
    slope: (x) => (Math.abs(x) < 1 ? -2 * x : 2 * x),
  },
  level: {
    ...plain,
    label: 'Level',
    reach: [-2, 2],
    heights: [-0.8, 2.7],
    gaps: [-1.1, 0.4],
    f: (x, rise) => 0.4 + rise * ((x + 2) / 4) ** 3,
    slope: (x, rise) => 0.75 * rise * ((x + 2) / 4) ** 2,
  },
};

/** The inputs in (from, to) where h changes sign. */
export function signChanges(h: (x: number) => number, from: number, to: number, steps = 240): number[] {
  const at = (i: number) => from + ((to - from) * i) / steps;
  const found: number[] = [];
  for (let i = 1; i < steps - 1; i += 1) {
    let [low, high] = [at(i), at(i + 1)];
    const side = h(low) > 0;
    if (side === h(high) > 0) continue;
    for (let n = 0; n < 50; n += 1) {
      const mid = (low + high) / 2;
      if (h(mid) > 0 === side) low = mid;
      else high = mid;
    }
    found.push((low + high) / 2);
  }
  return found;
}

/** A top or bottom of what is left after the chord is taken away: a tangent there, or a corner. */
export interface Stop {
  x: number;
  gap: number;
  /** The slopes just before and just after a corner. Null where the tangent has the chord's slope. */
  sides: [number, number] | null;
}

export interface Chord {
  slope: number;
  at: (x: number) => number;
  gap: (x: number) => number;
  cornersInside: number[];
  stops: Stop[];
  /** How far the chord can slide up and down before it leaves the graph. */
  top: number;
  bottom: number;
  /** The graph is the chord, so every point has its slope. */
  straight: boolean;
}

export function analyzeChord(curve: Curve, a: number, b: number, rise = 0): Chord {
  const f = (x: number) => curve.f(x, rise);
  const slope = (f(b) - f(a)) / (b - a);
  const at = (x: number) => f(a) + slope * (x - a);
  const gap = (x: number) => f(x) - at(x);
  const cornersInside = curve.corners.filter((x) => a < x && x < b);
  const straight = cornersInside.length === 0 && [0.25, 0.5, 0.75].every((t) => Math.abs(gap(a + t * (b - a))) < 1e-9);
  const ends = [a, ...cornersInside, b];
  const tangents = straight ? [] : ends.slice(1).flatMap((end, i) => signChanges((x) => curve.slope(x, rise) - slope, ends[i], end));
  const stops: Stop[] = [
    ...tangents.map((x) => ({ x, gap: gap(x), sides: null })),
    ...cornersInside
      .map((x) => ({ x, gap: gap(x), sides: [curve.slope(x - 1e-9, rise), curve.slope(x + 1e-9, rise)] as [number, number] }))
      .filter(({ sides: [before, after] }) => (before - slope) * (after - slope) < 0),
  ].sort((p, q) => p.x - q.x);
  const gaps = stops.map((stop) => stop.gap);
  return { slope, at, gap, cornersInside, stops, straight, top: Math.max(0, ...gaps), bottom: Math.min(0, ...gaps) };
}

/** The tops, bottoms and corners that the chord touches after a slide of k. */
export const touchesAt = (chord: Chord, k: number) => chord.stops.filter((stop) => Math.abs(stop.gap - k) < 1e-6);

/** Beyond these two slides the chord no longer meets the graph. */
export const isLastTouch = (chord: Chord, k: number) => [chord.top, chord.bottom].some((end) => Math.abs(end - k) < 1e-6);
