import { clamp } from '../shared/plot';

export type PolarAreaPresetId = 'cardioid' | 'rose' | 'limacon';

/** Angles that bound the region are whole multiples of π/24, so every landmark is reachable exactly. */
export const ANGLE_UNIT = Math.PI / 24;
export const FULL_TURN = 48;

/** r(θ) = a + b cos(mθ) */
export interface PolarAreaPreset {
  id: PolarAreaPresetId;
  label: string;
  formulaTex: string;
  a: number;
  b: number;
  m: number;
  /** First angle of the one full turn on offer, and the opening interval, in angle units. */
  first: number;
  alpha: number;
  beta: number;
}

export const POLAR_AREA_PRESETS: PolarAreaPreset[] = [
  {
    id: 'cardioid', label: 'Cardioid', formulaTex: String.raw`r = 1 + \cos\theta`,
    a: 1, b: 1, m: 1, first: 0, alpha: 0, beta: 48,
  },
  {
    id: 'rose', label: 'Three-petal rose', formulaTex: String.raw`r = 2\cos 3\theta`,
    a: 0, b: 2, m: 3, first: -4, alpha: -4, beta: 4,
  },
  {
    id: 'limacon', label: 'Limaçon with a loop', formulaTex: String.raw`r = 1 + 2\cos\theta`,
    a: 1, b: 2, m: 1, first: -16, alpha: -16, beta: 16,
  },
];

export const radiusAt = ({ a, b, m }: PolarAreaPreset, theta: number) => a + b * Math.cos(m * theta);
export const maxRadius = ({ a, b }: PolarAreaPreset) => a + b;

/** Direction in which the point is drawn: negative r points backward. */
export const directionAt = (preset: PolarAreaPreset, theta: number) =>
  theta + (radiusAt(preset, theta) < 0 ? Math.PI : 0);

/** Exact ½∫r²dθ. */
export function sweptArea({ a, b, m }: PolarAreaPreset, from: number, to: number): number {
  const F = (t: number) =>
    0.5 * (a * a * t + (2 * a * b * Math.sin(m * t)) / m + b * b * (t / 2 + Math.sin(2 * m * t) / (4 * m)));
  return F(to) - F(from);
}

export interface Slice {
  start: number;
  end: number;
  /** Smallest and largest |r| on the slice. */
  inner: number;
  outer: number;
  /** r is negative where |r| is largest, so the wedge is drawn backward. */
  negative: boolean;
}

/**
 * Cuts [alpha, beta] (angle units) along a fixed grid. The grid starts where the turn starts, so
 * slices stay put while α and β move, and every zero of r falls on a cut when width divides 4.
 */
export function buildSlices(preset: PolarAreaPreset, alpha: number, beta: number, width: number): Slice[] {
  const cell = (unit: number) => (unit - preset.first) / width;
  const firstCell = Math.floor(cell(alpha));
  const n = Math.ceil(cell(beta)) - firstCell;
  const turn = Math.PI / preset.m;
  return Array.from({ length: n }, (_, i) => {
    const edge = preset.first + (firstCell + i) * width;
    const start = Math.max(alpha, edge) * ANGLE_UNIT;
    const end = Math.min(beta, edge + width) * ANGLE_UNIT;
    // r is monotone between its turning points kπ/m, so these samples hold every extreme.
    const rs = [radiusAt(preset, start), radiusAt(preset, end)];
    for (let k = Math.ceil(start / turn); k * turn < end; k++) rs.push(radiusAt(preset, k * turn));
    const lo = Math.min(...rs);
    const hi = Math.max(...rs);
    return {
      start,
      end,
      inner: Math.min(Math.abs(lo), Math.abs(hi)),
      outer: Math.max(Math.abs(lo), Math.abs(hi)),
      negative: -lo > hi,
    };
  });
}

/** Angle a slice spans, in angle units. Less than Δθ when α or β cuts the slice short. */
export const sliceSpan = (s: Slice) => Math.round(((s.end - s.start) / ANGLE_UNIT) * 2) / 2;

export const sliceSum = (slices: Slice[], key: 'inner' | 'outer') =>
  slices.reduce((sum, s) => sum + 0.5 * s[key] ** 2 * (s.end - s.start), 0);

/** How much of the spoke at each θ lies on ground an earlier spoke already covered. */
export function sampleRepeats(preset: PolarAreaPreset, alpha: number, beta: number) {
  const step = ANGLE_UNIT / 10;
  const samples: Array<{ theta: number; repeat: number }> = [];
  let area = 0;
  // Midpoints of a grid aligned with α keep the jump at α + π between samples.
  for (let i = 0; i < (beta - alpha) * 10; i++) {
    const theta = alpha * ANGLE_UNIT + (i + 0.5) * step;
    const r = radiusAt(preset, theta);
    let reach = 0;
    for (let k = 1; theta - k * Math.PI >= alpha * ANGLE_UNIT; k++) {
      const earlier = radiusAt(preset, theta - k * Math.PI);
      const sameDirection = k % 2 === 0 ? earlier * r > 0 : earlier * r < 0;
      if (sameDirection) reach = Math.max(reach, Math.abs(earlier));
    }
    const repeat = Math.min(Math.abs(r), reach);
    area += 0.5 * repeat * repeat * step;
    samples.push({ theta, repeat });
  }
  return { samples, area };
}

export const TRIANGLE_FROM = 0.3;
export const TRIANGLE_TO = 0.42;

/** 0 while the slice is still at the pole, 1 when it has become a bar. */
export function travel(t: number): number {
  const u = clamp((t - TRIANGLE_TO) / (1 - TRIANGLE_TO), 0, 1);
  return u * u * (3 - 2 * u);
}

/** Progress of slice i of n when all are carried together: they leave and land in θ order. */
export const staggered = (t: number, i: number, n: number) => clamp(2.5 * t - (1.5 * i) / Math.max(1, n - 1), 0, 1);

/**
 * Outline of a slice on its way from wedge (t = 0) through triangle to bar (t = 1), tip at the
 * origin and pointing up. The enclosed area is ½r²·dTheta at every t.
 */
export function sliceOutline(r: number, dTheta: number, barWidth: number, t: number): Array<[number, number]> {
  const arc = r * dTheta;
  const area = 0.5 * r * arc;
  const bend = dTheta * (1 - clamp(t / TRIANGLE_FROM, 0, 1));
  if (bend > 1e-3) {
    // Same arc length, less curvature; the height is solved to hold the area.
    const radius = arc / bend;
    const chord = 2 * radius * Math.sin(bend / 2);
    const sagitta = radius * (1 - Math.cos(bend / 2));
    const height = sagitta + (2 * area - radius * radius * (bend - Math.sin(bend))) / chord;
    const points: Array<[number, number]> = [[0, 0]];
    for (let i = 0; i <= 32; i++) {
      const phi = bend * (i / 32 - 0.5);
      points.push([radius * Math.sin(phi), height - radius * (1 - Math.cos(phi))]);
    }
    return points;
  }
  const s = travel(t);
  const tip = barWidth * s;
  const top = arc + (barWidth - arc) * s;
  const height = tip + top > 0 ? (2 * area) / (tip + top) : 0;
  return [[-tip / 2, 0], [-top / 2, height], [top / 2, height], [tip / 2, 0]];
}

/** Nearest whole angle unit to a screen direction, on the same turn as the current value. */
export function unwrapUnit(angle: number, current: number): number {
  const unit = Math.round(angle / ANGLE_UNIT);
  return unit + FULL_TURN * Math.round((current - unit) / FULL_TURN);
}

export function formatPiUnits(unit: number): string {
  if (unit === 0) return '0';
  const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
  const halves = Math.abs(unit) * 2;
  const d = gcd(halves, 48);
  const top = halves / d;
  return `${unit < 0 ? '−' : ''}${top === 1 ? '' : top}π${d === 48 ? '' : `/${48 / d}`}`;
}
