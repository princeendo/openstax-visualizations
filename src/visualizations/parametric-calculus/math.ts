import { clamp, formatNum } from '../shared/plot';

export type CurveId = 'loop' | 'astroid' | 'cycloid';

export interface CurveMeta {
  id: CurveId;
  label: string;
  formulaTex: string;
  tMin: number;
  tMax: number;
  defaultT: number;
  tTicks: Array<{ t: number; label: string }>;
  /** Times where each rate's label sits clear of the other rate. */
  labelT: { dx: number; dy: number };
  /** World-space width and height the plane must show, and its center. */
  frame: { width: number; height: number; cx: number; cy: number };
}

const PI = Math.PI;
const PI_TICKS = [
  { t: 0, label: '0' },
  { t: PI / 2, label: 'π/2' },
  { t: PI, label: 'π' },
  { t: (3 * PI) / 2, label: '3π/2' },
  { t: 2 * PI, label: '2π' },
];

export const CURVES: CurveMeta[] = [
  {
    id: 'loop',
    label: 'Loop',
    formulaTex: String.raw`x = t^2 - 2,\; y = \tfrac12(t^3 - 3t)`,
    tMin: -2,
    tMax: 2,
    defaultT: 1.5,
    tTicks: [-2, -1, 0, 1, 2].map((t) => ({ t, label: String(t).replace('-', '−') })),
    labelT: { dx: -1.5, dy: -1.7 },
    frame: { width: 6, height: 3.6, cx: 0.7, cy: 0 },
  },
  {
    id: 'astroid',
    label: 'Astroid',
    formulaTex: String.raw`x = 2\cos^3 t,\; y = 2\sin^3 t`,
    tMin: 0,
    tMax: 2 * PI,
    defaultT: PI / 5,
    tTicks: PI_TICKS,
    labelT: { dx: 3.76, dy: 0.95 },
    frame: { width: 6.4, height: 4.7, cx: 0, cy: 0 },
  },
  {
    id: 'cycloid',
    label: 'Cycloid',
    formulaTex: String.raw`x = t - \sin t,\; y = 1 - \cos t`,
    tMin: 0,
    tMax: 2 * PI,
    defaultT: (2 * PI) / 3,
    tTicks: PI_TICKS,
    labelT: { dx: 1.2 * PI, dy: (3 * PI) / 2 },
    frame: { width: 8.6, height: 4.8, cx: PI, cy: 1 },
  },
];

export function getCurve(id: CurveId): CurveMeta {
  return CURVES.find((c) => c.id === id) ?? CURVES[0];
}

/** Both visits of the loop to (1, 0) are at t = ±LOOP_CROSSING_T. */
export const LOOP_CROSSING_T = Math.sqrt(3);

/** Slider, drag and landmarks share this grid, so every landmark can be reached exactly. */
export const T_STEPS = 240;
/** Equal time slices, used to match bands on the curve with columns under the graph. */
const SLICES = 16;

export interface CurvePoint {
  t: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  speed: number;
  /** y · dx/dt, the rate at which signed area is swept. */
  areaRate: number;
}

export function evaluate(id: CurveId, rawT: number): CurvePoint {
  const { tMin, tMax } = getCurve(id);
  const t = clamp(rawT, tMin, tMax);
  const c = Math.cos(t);
  const s = Math.sin(t);
  const [x, y, dx, dy] =
    id === 'loop'
      ? [t * t - 2, (t * t * t - 3 * t) / 2, 2 * t, (3 * t * t - 3) / 2]
      : id === 'astroid'
        ? [2 * c ** 3, 2 * s ** 3, -6 * c * c * s, 6 * s * s * c]
        : [t - s, 1 - c, 1 - c, s];
  return { t, x, y, dx, dy, speed: Math.hypot(dx, dy), areaRate: y * dx };
}

export type TangentState = 'horizontal' | 'vertical' | 'stopped' | 'oblique';

export function tangentState({ dx, dy }: CurvePoint): TangentState {
  const noX = Math.abs(dx) < 1e-6;
  const noY = Math.abs(dy) < 1e-6;
  return noX && noY ? 'stopped' : noX ? 'vertical' : noY ? 'horizontal' : 'oblique';
}

/** Unit tangent. Where the point stops, use the limiting direction from just inside the interval. */
export function tangentDirection(id: CurveId, p: CurvePoint): { x: number; y: number } {
  if (p.speed > 1e-6) return { x: p.dx / p.speed, y: p.dy / p.speed };
  const { tMax } = getCurve(id);
  const near = evaluate(id, p.t < tMax ? p.t + 1e-4 : p.t - 1e-4);
  return { x: Math.round(near.dx / near.speed), y: Math.round(near.dy / near.speed) };
}

export function landmarks(id: CurveId): CurvePoint[] {
  const ts =
    id === 'loop' ? [-1, 0, 1] : id === 'astroid' ? PI_TICKS.map((k) => k.t) : [0, PI, 2 * PI];
  return ts.map((t) => evaluate(id, t));
}

/** Three significant digits below 1, so only a true zero prints as 0.00. */
export function formatRate(value: number): string {
  const size = Number(Math.abs(value).toPrecision(3));
  const digits = size < 1e-6 || size >= 1 ? 2 : 2 - Math.floor(Math.log10(size));
  return formatNum(value, digits).replace('-', '−');
}

export function sampleCurve(id: CurveId, from: number, to: number, n = 320): CurvePoint[] {
  return Array.from({ length: n + 1 }, (_, i) => evaluate(id, from + ((to - from) * i) / n));
}

/** Distance or signed area gathered from tMin to t (Simpson's rule). */
export function accumulate(id: CurveId, rate: 'speed' | 'areaRate', t: number): number {
  const { tMin } = getCurve(id);
  const n = 480;
  const sum = sampleCurve(id, tMin, t, n).reduce(
    (acc, p, i) => acc + p[rate] * (i === 0 || i === n ? 1 : i % 2 ? 4 : 2),
    0,
  );
  return (sum * (t - tMin)) / (3 * n);
}

/** The dt after t: one full slice, or whatever is left of the interval. */
export function timeStep(id: CurveId, t: number): number {
  const { tMin, tMax } = getCurve(id);
  return Math.min((tMax - tMin) / SLICES, tMax - t);
}

export interface TimeSlice {
  from: number;
  to: number;
  /** Position in the equal-time sequence; alternates the shade. */
  index: number;
  negative: boolean;
}

/** Equal time slices up to t, cut again wherever y · dx/dt changes sign on the loop. */
export function timeSlices(id: CurveId, t: number): TimeSlice[] {
  const { tMin, tMax } = getCurve(id);
  const dt = (tMax - tMin) / SLICES;
  const cuts = Array.from({ length: SLICES + 1 }, (_, i) => tMin + i * dt);
  if (id === 'loop') cuts.push(-LOOP_CROSSING_T, LOOP_CROSSING_T);
  const edges = [...cuts.filter((c) => c < t - 1e-9).sort((a, b) => a - b), t];
  return edges.slice(1).map((to, i) => {
    const mid = (edges[i] + to) / 2;
    return {
      from: edges[i],
      to,
      index: Math.floor((mid - tMin) / dt),
      negative: evaluate(id, mid).areaRate < 0,
    };
  });
}

export function snapT(id: CurveId, t: number): number {
  const { tMin, tMax } = getCurve(id);
  const step = (tMax - tMin) / T_STEPS;
  return clamp(tMin + Math.round((t - tMin) / step) * step, tMin, tMax);
}

/**
 * Nearest grid time to a dragged point; the small time penalty keeps the drag on its own branch.
 * Near a stopping point that penalty would outweigh the tiny distances, so land on it within `snap` world units.
 */
export function nearestT(id: CurveId, x: number, y: number, currentT: number, snap: number): number {
  const [stop] = landmarks(id)
    .filter((l) => tangentState(l) === 'stopped' && Math.hypot(l.x - x, l.y - y) < snap)
    .sort((a, b) => Math.abs(a.t - currentT) - Math.abs(b.t - currentT));
  if (stop) return stop.t;
  const { tMin, tMax } = getCurve(id);
  const score = (p: CurvePoint) =>
    (p.x - x) ** 2 + (p.y - y) ** 2 + 0.3 * ((p.t - currentT) / (tMax - tMin)) ** 2;
  return sampleCurve(id, tMin, tMax, T_STEPS).reduce((best, p) => (score(p) < score(best) ? p : best)).t;
}
