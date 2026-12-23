import { clamp } from '../shared/plot';

export type PolarArcPresetId = 'circle' | 'circle-rim' | 'cardioid' | 'spiral';

export interface PolarArcPreset {
  id: PolarArcPresetId;
  label: string;
  formulaTex: string;
  r: (theta: number) => number;
  dr: (theta: number) => number;
  thetaMin: number;
  thetaMax: number;
  defaultTheta: number;
  /** Middle of the curve in the plane. */
  center: { x: number; y: number };
  /** Largest sideways extent of the magnified step. */
  stepReach: number;
  /** Shown once the whole curve has been traced. */
  finding: string;
}

export interface Point {
  x: number;
  y: number;
}

export const POLAR_ARC_PRESETS: PolarArcPreset[] = [
  {
    id: 'circle',
    label: 'Circle, pole at center',
    formulaTex: String.raw`r = 1.3`,
    r: () => 1.3,
    dr: () => 0,
    thetaMin: 0,
    thetaMax: 2 * Math.PI,
    defaultTheta: 1,
    center: { x: 0, y: 0 },
    stepReach: 1.4,
    finding:
      'Width 2π times height 1.3 is the circumference, 2πr. No step had a radial leg, so r dθ missed nothing.',
  },
  {
    id: 'circle-rim',
    label: 'Circle, pole on rim',
    formulaTex: String.raw`r = 2.6\cos\theta`,
    r: (t) => 2.6 * Math.cos(t),
    dr: (t) => -2.6 * Math.sin(t),
    thetaMin: -Math.PI / 2,
    thetaMax: Math.PI / 2,
    defaultTheta: -Math.PI / 2,
    center: { x: 1.3, y: 0 },
    stepReach: 2.65,
    finding:
      'The top edge is flat at 2.6: twice the height of the centered circle over half the angle, so the same length, 8.17. r dθ alone finds only 5.20.',
  },
  {
    id: 'cardioid',
    label: 'Cardioid',
    formulaTex: String.raw`r = 1.3(1 + \cos\theta)`,
    r: (t) => 1.3 * (1 + Math.cos(t)),
    dr: (t) => -1.3 * Math.sin(t),
    thetaMin: 0,
    thetaMax: 2 * Math.PI,
    defaultTheta: 1.5,
    center: { x: 1.13, y: 0 },
    stepReach: 1.4,
    finding:
      'r dθ alone finds 8.17 of the 10.40. It misses most near 2π/3 and 4π/3, on the way into and out of the pole.',
  },
  {
    id: 'spiral',
    label: 'Spiral',
    formulaTex: String.raw`r = 0.5 + 0.35\,\theta`,
    r: (t) => 0.5 + 0.35 * t,
    dr: () => 0.35,
    thetaMin: 0,
    thetaMax: 2 * Math.PI,
    defaultTheta: 2.4,
    center: { x: 0.55, y: -0.58 },
    stepReach: 1.4,
    finding:
      'dr/dθ stays at 0.35 while r grows. The missed band is widest near the pole and thins out as the spiral opens.',
  },
];

export function getPolarArcPreset(id: PolarArcPresetId): PolarArcPreset {
  return POLAR_ARC_PRESETS.find((item) => item.id === id) ?? POLAR_ARC_PRESETS[0];
}

export function polarPoint(r: number, theta: number): Point {
  return { x: r * Math.cos(theta), y: r * Math.sin(theta) };
}

export function sampleRange<T>(a: number, b: number, steps: number, f: (t: number) => T): T[] {
  return Array.from({ length: steps + 1 }, (_, i) => f(a + ((b - a) * i) / steps));
}

/** Curve length per radian, which is the arc length integrand. */
export function lengthRate(preset: PolarArcPreset, theta: number): number {
  return Math.hypot(preset.r(theta), preset.dr(theta));
}

/**
 * The step from theta to theta + dTheta, enlarged by 1/dTheta and turned so that
 * x points away from the pole and y points along increasing theta.
 * At this size the circular leg is exactly r long and `height` is chord / dTheta.
 */
export function magnifiedStep(preset: PolarArcPreset, theta: number, dTheta: number) {
  const r1 = preset.r(theta);
  const place = (r: number, turn: number): Point => {
    const p = polarPoint(r, turn);
    return { x: (p.x - r1) / dTheta, y: p.y / dTheta };
  };
  const p2 = place(preset.r(theta + dTheta), dTheta);
  return {
    arc: sampleRange(0, dTheta, 24, (s) => place(r1, s)),
    curve: sampleRange(0, dTheta, 24, (s) => place(preset.r(theta + s), s)),
    q: place(r1, dTheta),
    p2,
    height: Math.hypot(p2.x, p2.y),
  };
}

/**
 * The drawn legs per radian (r dθ is the circular arc, dr the actual change in r)
 * and their shares of the hypotenuse, whose squares add to 1.
 */
export function stepShares(preset: PolarArcPreset, theta: number, dTheta: number) {
  const r = preset.r(theta);
  const dr = Math.abs(preset.r(theta + dTheta) - r) / dTheta;
  const size = Math.hypot(r, dr);
  return { size, around: r / size, away: dr / size };
}

/** Composite Simpson's rule. */
export function integrate(f: (t: number) => number, a: number, b: number, n = 400): number {
  const h = (b - a) / n;
  let sum = f(a) + f(b);
  for (let i = 1; i < n; i++) sum += (i % 2 === 1 ? 4 : 2) * f(a + i * h);
  return (sum * h) / 3;
}

export function unwrapArcThetaNear(
  rawAngle: number,
  referenceTheta: number,
  thetaMin: number,
  thetaMax: number,
): number {
  const twoPi = 2 * Math.PI;
  const k = Math.round((referenceTheta - rawAngle) / twoPi);
  return clamp(rawAngle + k * twoPi, thetaMin, thetaMax);
}
