import { clamp } from '../shared/plot';

export type PolarPresetId = 'circle' | 'cardioid' | 'limacon' | 'rose-3' | 'rose-4' | 'spiral';

export interface PolarPreset {
  id: PolarPresetId;
  label: string;
  formulaTex: string;
  r: (theta: number) => number;
  thetaMax: number;
  startTheta: number;
  /** Range of r covered by the grid. */
  rLow: number;
  rHigh: number;
  question: string;
  options: [string, string];
  answer: string;
}

export const POLAR_PRESETS: PolarPreset[] = [
  {
    id: 'circle',
    label: 'Constant r',
    formulaTex: 'r = 1',
    r: () => 1,
    thetaMax: 2 * Math.PI,
    startTheta: Math.PI / 3,
    rLow: 0,
    rHigh: 2,
    question: 'Every bar has length 1. What will the straight line of tips become?',
    options: ['A spiral', 'The unit circle'],
    answer:
      'The unit circle: every tip is 1 from the pole. The legs of the triangle are cos θ and sin θ. On any other curve they are r cos θ and r sin θ. Next, let the bars change length: try Cardioid.',
  },
  {
    id: 'cardioid',
    label: 'Cardioid',
    formulaTex: String.raw`r = 1.4(1 + \cos\theta)`,
    r: (t) => 1.4 * (1 + Math.cos(t)),
    thetaMax: 2 * Math.PI,
    startTheta: Math.PI / 3,
    rLow: 0,
    rHigh: 2.8,
    question: 'The bars shrink to 0 at θ = π, then grow again. What will that make at the pole?',
    options: ['A sharp point', 'A small loop'],
    answer:
      'A sharp point. The spokes shrink to 0 and grow back without changing sign, so the curve reaches the pole and turns around. Next, see what negative bars do: try Limaçon.',
  },
  {
    id: 'limacon',
    label: 'Limaçon',
    formulaTex: String.raw`r = 1 + 2\cos\theta`,
    r: (t) => 1 + 2 * Math.cos(t),
    thetaMax: 2 * Math.PI,
    startTheta: Math.PI,
    rLow: -1,
    rHigh: 3,
    question:
      'The dashed red bars have negative r. Near θ = π the ray will point left. Which side of the pole will those bars end up on?',
    options: ['Left', 'Right'],
    answer:
      'Right. The ray points left, but a negative bar runs backward from it, through the pole. Together the red bars draw the inner loop.',
  },
  {
    id: 'rose-3',
    label: 'Rose, cos 3θ',
    formulaTex: String.raw`r = 2.4\cos 3\theta`,
    r: (t) => 2.4 * Math.cos(3 * t),
    thetaMax: 2 * Math.PI,
    startTheta: Math.PI,
    rLow: -2.4,
    rHigh: 2.4,
    question:
      'The graph has three positive humps (the two ends join) and three negative ones. How many petals will you see?',
    options: ['6', '3'],
    answer:
      'Three. Each negative hump lands on a petal made by a positive one. The rose is finished at θ = π. From there to 2π it is drawn again, with the signs swapped.',
  },
  {
    id: 'rose-4',
    label: 'Rose, sin 2θ',
    formulaTex: String.raw`r = 2.4\sin 2\theta`,
    r: (t) => 2.4 * Math.sin(2 * t),
    thetaMax: 2 * Math.PI,
    startTheta: (3 * Math.PI) / 4,
    rLow: -2.4,
    rHigh: 2.4,
    question: 'Two positive humps and two negative ones. How many petals will you see?',
    options: ['4', '2'],
    answer:
      'Four. This time each negative hump lands in a gap, not on a petal. Compare with cos 3θ, where they land on top of each other.',
  },
  {
    id: 'spiral',
    label: 'Spiral',
    formulaTex: String.raw`r = 0.2\,\theta`,
    r: (t) => 0.2 * t,
    thetaMax: 4 * Math.PI,
    startTheta: (7 * Math.PI) / 3,
    rLow: 0,
    rHigh: 0.8 * Math.PI,
    question: 'θ runs through two full turns here. Will the second turn retrace the first?',
    options: ['Yes', 'No'],
    answer:
      'No. After a full turn the ray points the same way, but r has grown by 0.2 · 2π ≈ 1.26, so the second turn lies farther out.',
  },
];

export interface Point {
  x: number;
  y: number;
}

/**
 * Where the graph point (theta, r) sits when the graph is bent by s.
 * s = 0 is the graph on its side: theta up, r to the right. The theta-axis then
 * curls into an arc turning through s * theta while it shortens; at s = 1 it is
 * a single point, the pole, and (theta, r) is the polar point. Bar lengths never change.
 * axisUnit is the length of one radian on the flat axis, in units of r.
 */
export function bendPoint(theta: number, r: number, s: number, axisUnit: number): Point {
  const turn = s * theta;
  const unit = axisUnit * (1 - s);
  const base =
    s < 1e-6
      ? { x: 0, y: unit * theta }
      : { x: (unit * (Math.cos(turn) - 1)) / s, y: (unit * Math.sin(turn)) / s };
  return { x: base.x + r * Math.cos(turn), y: base.y + r * Math.sin(turn) };
}

/**
 * Continues a drag: of all thetas whose bar lies on the line through p, the one nearest
 * `near`. The result is not limited to the graph's range, so a drag past either end
 * holds there until the pointer comes back.
 */
export function dragTheta(p: Point, s: number, axisUnit: number, near: number): number {
  if (s < 1e-6) return p.y / axisUnit;
  const angle = Math.atan2(p.y, p.x + (axisUnit * (1 - s)) / s);
  return (angle + Math.round((s * near - angle) / Math.PI) * Math.PI) / s;
}

/** Starts a drag: the theta whose tip is closest to p, preferring `current` when tips nearly tie. */
export function pressTheta(
  p: Point,
  preset: PolarPreset,
  s: number,
  axisUnit: number,
  current: number,
): number {
  const candidates = [current];
  for (let near = 0; near <= preset.thetaMax + Math.PI; near += Math.PI) {
    candidates.push(clamp(dragTheta(p, s, axisUnit, near), 0, preset.thetaMax));
  }
  const cost = (theta: number) => {
    const tip = bendPoint(theta, preset.r(theta), s, axisUnit);
    return Math.hypot(tip.x - p.x, tip.y - p.y) + 0.02 * Math.abs(theta - current);
  };
  return candidates.reduce((best, theta) => (cost(theta) < cost(best) ? theta : best));
}

/**
 * Other thetas on this graph whose bars end at the same polar point: (r, θ + 2kπ),
 * (−r, θ + odd·π), or every zero of r when the point is the pole.
 */
export function otherNames(preset: PolarPreset, theta: number): number[] {
  const r = preset.r(theta);
  const atPole = Math.abs(r) < 1e-9;
  // Every preset's zeros are multiples of π/12.
  const step = atPole ? Math.PI / 12 : Math.PI;
  const first = -Math.floor(theta / step + 1e-9);
  const names: number[] = [];
  for (let k = first; theta + k * step <= preset.thetaMax + 1e-9; k++) {
    const t = theta + k * step;
    const expected = atPole || k % 2 === 0 ? r : -r;
    if (k !== 0 && Math.abs(preset.r(t) - expected) < 1e-9) names.push(t);
  }
  return names;
}

export interface SignedRun {
  negative: boolean;
  points: { theta: number; r: number }[];
}

/** Samples r on [0, thetaEnd] as runs of one sign that meet exactly at r = 0. */
export function splitBySign(preset: PolarPreset, thetaEnd: number, steps = 360): SignedRun[] {
  const runs: SignedRun[] = [];
  let prev: { theta: number; r: number } | undefined;
  for (let i = 0; i <= steps; i++) {
    const theta = (thetaEnd * i) / steps;
    const point = { theta, r: preset.r(theta) };
    const negative = point.r < -1e-9;
    const run = runs[runs.length - 1];
    if (run && prev && run.negative !== negative) {
      const zero = {
        theta: prev.theta + clamp(-prev.r / (point.r - prev.r), 0, 1) * (theta - prev.theta),
        r: 0,
      };
      run.points.push(zero);
      runs.push({ negative, points: [zero, point] });
    } else if (run) {
      run.points.push(point);
    } else {
      runs.push({ negative, points: [point] });
    }
    prev = point;
  }
  return runs;
}

/** Exact fractions of π at multiples of π/24, otherwise a decimal multiple. */
export function formatPi(theta: number): string {
  const n = Math.round((theta * 24) / Math.PI);
  if (Math.abs(theta - (n * Math.PI) / 24) > 1e-6) return `${(theta / Math.PI).toFixed(2)}π`;
  if (n === 0) return '0';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(n, 24);
  return `${n === d ? '' : n / d}π${d === 24 ? '' : `/${24 / d}`}`;
}
