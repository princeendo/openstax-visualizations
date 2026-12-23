export type CurveId = 'cubic' | 'quartic' | 'flat' | 'fourth' | 'bell';
/** 1 is up or rising, −1 is down or falling. */
export type Sign = 1 | -1;

export interface Curve {
  id: CurveId;
  label: string;
  tex: string;
  heights: [number, number];
  f: (x: number) => number;
  slope: (x: number) => number;
  second: (x: number) => number;
  /** Where f′ = 0 and where f″ = 0. */
  levels: number[];
  flats: number[];
}

export const REACH = 2.5;

const TURN = Math.sqrt(1.2);
const VALLEY = Math.sqrt(1.7 / 0.56);
const SHOULDER = Math.sqrt(1.7 / 1.68);
const BELL_SHOULDER = Math.sqrt(1.2 / 1.44);

export const CURVES: Record<CurveId, Curve> = {
  cubic: {
    id: 'cubic',
    label: 'Cubic',
    tex: '0.25x^3 - 0.9x + 0.4',
    heights: [-1.4, 2.2],
    f: (x) => 0.25 * x ** 3 - 0.9 * x + 0.4,
    slope: (x) => 0.75 * x * x - 0.9,
    second: (x) => 1.5 * x,
    levels: [-TURN, TURN],
    flats: [0],
  },
  quartic: {
    id: 'quartic',
    label: 'Quartic',
    tex: '0.14x^4 - 0.85x^2 + 0.8',
    heights: [-1.2, 1.8],
    f: (x) => 0.14 * x ** 4 - 0.85 * x * x + 0.8,
    slope: (x) => 0.56 * x ** 3 - 1.7 * x,
    second: (x) => 1.68 * x * x - 1.7,
    levels: [-VALLEY, 0, VALLEY],
    flats: [-SHOULDER, SHOULDER],
  },
  flat: {
    id: 'flat',
    label: '0.15x³',
    tex: '0.15x^3',
    heights: [-2.4, 2.4],
    f: (x) => 0.15 * x ** 3,
    slope: (x) => 0.45 * x * x,
    second: (x) => 0.9 * x,
    levels: [0],
    flats: [0],
  },
  fourth: {
    id: 'fourth',
    label: '0.06x⁴',
    tex: '0.06x^4',
    heights: [-0.8, 2.4],
    f: (x) => 0.06 * x ** 4,
    slope: (x) => 0.24 * x ** 3,
    second: (x) => 0.72 * x * x,
    levels: [0],
    flats: [0],
  },
  bell: {
    id: 'bell',
    label: 'Bell',
    tex: '2.2e^{-0.6x^2}',
    heights: [-0.6, 2.6],
    f: (x) => 2.2 * Math.exp(-0.6 * x * x),
    slope: (x) => -2.64 * x * Math.exp(-0.6 * x * x),
    second: (x) => 2.2 * (1.44 * x * x - 1.2) * Math.exp(-0.6 * x * x),
    levels: [0],
    flats: [-BELL_SHOULDER, BELL_SHOULDER],
  },
};

export interface Piece {
  from: number;
  to: number;
  rise: Sign;
  bend: Sign;
}

/** Cut the graph wherever f′ or f″ is 0. Each piece is one stretched quarter of a circle. */
export function pieces({ levels, flats, slope, second }: Curve): Piece[] {
  const cuts = [...new Set([-REACH, ...levels, ...flats, REACH])].sort((a, b) => a - b);
  return cuts.slice(1).map((to, i) => {
    const from = cuts[i];
    const mid = (from + to) / 2;
    return { from, to, rise: slope(mid) > 0 ? 1 : -1, bend: second(mid) > 0 ? 1 : -1 };
  });
}

/** The bend just left and just right of x. They differ only at an inflection. */
export function bendsAt(parts: Piece[], x: number): Sign[] {
  return [...new Set(parts.filter((p) => p.from <= x && x <= p.to).map((p) => p.bend))];
}

/** The place on the unit circle with this tangent slope: top arc for bending down, bottom arc for bending up. */
export function onCircle(slope: number, bend: Sign): [number, number] {
  const length = Math.hypot(1, slope);
  return [(bend * slope) / length, -bend / length];
}

/** The input whose slope and bend best match the direction (u, v) from the circle's center. Prefers one near `near`. */
export function matchInput(curve: Curve, parts: Piece[], u: number, v: number, near: number): number {
  const bend: Sign = v > 0 ? -1 : 1;
  const tilt = Math.atan2(bend * u, Math.abs(v));
  let best = near;
  let least = Infinity;
  for (const part of parts) {
    if (part.bend !== bend) continue;
    const steps = Math.ceil((part.to - part.from) / 0.005);
    for (let i = 0; i <= steps; i += 1) {
      const x = part.from + ((part.to - part.from) * i) / steps;
      const cost = Math.abs(Math.atan(curve.slope(x)) - tilt) + 0.01 * Math.abs(x - near);
      if (cost < least) [least, best] = [cost, x];
    }
  }
  return best;
}

export function snap({ levels, flats }: Curve, x: number, within: number): number {
  return [...levels, ...flats].find((at) => Math.abs(at - x) <= within) ?? x;
}

/** Joint heights of pieces laid end to end from `start`, squeezed only if they would leave the frame. */
export function chain(rises: number[], start: number, [low, high]: [number, number]): number[] {
  const joints = rises.reduce((all, rise) => [...all, all[all.length - 1] + rise], [start]);
  const [min, max] = [Math.min(...joints), Math.max(...joints)];
  const scale = Math.min(1, (high - low) / (max - min || 1));
  const shift = Math.max(low, Math.min(min, high - (max - min) * scale));
  return joints.map((y) => shift + (y - min) * scale);
}

/**
 * How much of its quarter a placed piece uses, in radians from the level end. The other end gets a finite slope,
 * the same for both neighbors, so correct pieces meet at an inflection without a corner.
 */
export function share({ f }: Curve, parts: Piece[], i: number, { rise, bend }: Pick<Piece, 'rise' | 'bend'>): number {
  const mean = (p?: Piece) => (p ? Math.abs(f(p.to) - f(p.from)) / (p.to - p.from) : 0);
  const steep = 2.2 * Math.max(mean(parts[i]), mean(parts[i + rise * bend]));
  // An arc of this angle, stretched to the piece, ends with slope mean · (1 + 1 / cos angle).
  return Math.acos(1 / (steep / mean(parts[i]) - 1));
}
