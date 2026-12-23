import { clamp } from '../shared/plot';

export type CurveId = 'square' | 'root' | 'sine';

export interface Curve {
  id: CurveId;
  label: string;
  f: (x: number) => number;
  df: (x: number) => number;
  /** The part of the plane that the graph shows. */
  view: { xMin: number; xMax: number; yMin: number; yMax: number };
  aMin: number;
  aMax: number;
  xMax: number;
  dxMax: number;
  start: { a: number; dx: number };
  /** Where the tangent rests once it is level: 0 is the top of the graph, 1 is the bottom. */
  rest: number;
}

export const DX_MIN = 0.05;

export const CURVES: Record<CurveId, Curve> = {
  square: {
    id: 'square', label: 'x²', f: (x) => x * x, df: (x) => 2 * x,
    view: { xMin: 0, xMax: 2.5, yMin: 0, yMax: 5.5 },
    aMin: 0.3, aMax: 1.3, xMax: 2.3, dxMax: 1, start: { a: 1, dx: 0.5 }, rest: 0.88,
  },
  root: {
    id: 'root', label: '√x', f: Math.sqrt, df: (x) => 0.5 / Math.sqrt(x),
    view: { xMin: 0, xMax: 5.6, yMin: 0, yMax: 3.3 },
    aMin: 1, aMax: 5, xMax: 5.2, dxMax: 4.2, start: { a: 4, dx: 1 }, rest: 0.2,
  },
  sine: {
    id: 'sine', label: 'sin x', f: Math.sin, df: Math.cos,
    view: { xMin: -1.8, xMax: 3.2, yMin: -1.8, yMax: 1.8 },
    aMin: -1.5, aMax: 1.5, xMax: 3, dxMax: 1.5, start: { a: 0, dx: 1 }, rest: 0.5,
  },
};

/** One step from a: the tangent's rise dy, and the gap that it leaves. rise = dy + gap. */
export function measureStep(curve: Curve, a: number, dx: number) {
  const fa = curve.f(a);
  const slope = curve.df(a);
  const dy = slope * dx;
  const rise = curve.f(a + dx) - fa;
  return { x: a + dx, fa, slope, dy, rise, gap: rise - dy, line: fa + dy };
}

export const clampStep = (curve: Curve, a: number, dx: number) =>
  clamp(dx, DX_MIN, Math.min(curve.dxMax, curve.xMax - a));

/** Moves the anchor. On √x the input being estimated stays in place, so the step changes. */
export function moveAnchor(curve: Curve, a: number, dx: number, to: number): { a: number; dx: number } {
  if (curve.id !== 'root') {
    const next = clamp(to, curve.aMin, curve.aMax);
    return { a: next, dx: clampStep(curve, next, dx) };
  }
  const x = a + dx;
  const next = clamp(to, curve.aMin, Math.min(curve.aMax, x - DX_MIN));
  return { a: next, dx: x - next };
}

/** How thick each new strip of the square is. The corner is this wide and this tall. */
export const stripWidth = (curve: Curve, a: number, dx: number) =>
  curve.id === 'root' ? curve.df(a) * dx : dx;

/** The slider first turns the tangent level at the original scale. Only the last part enlarges the heights. */
export const LEVEL_AT = 0.6;
export const takeAway = (take: number) => ({
  gone: Math.min(1, take / LEVEL_AT),
  grow: Math.max(0, (take - LEVEL_AT) / (1 - LEVEL_AT)),
});

/** The lowest and highest that P, the tangent and Q can get for any step from a, as multiples of dx. */
export function reach(curve: Curve, a: number) {
  const longest = clampStep(curve, a, Infinity);
  const slopes = Array.from({ length: 20 }, (_, i) => {
    const dx = (longest * (i + 1)) / 20;
    return measureStep(curve, a, dx).rise / dx;
  });
  return { low: Math.min(0, curve.df(a), ...slopes), high: Math.max(0, curve.df(a), ...slopes) };
}
