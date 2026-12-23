export type ExampleId = 'double' | 'single' | 'fold';

export interface Example {
  id: ExampleId;
  label: string;
  g: (x: number) => number;
  f: (u: number) => number;
  /** An antiderivative of f. */
  F: (u: number) => number;
  /** The integrand on x, as drawn. */
  y: (x: number) => number;
  /** Every strip starts at a whole multiple of dx, so x = 0 is always an edge. */
  dx: number;
  /** Allowed range of the bounds, counted in strips. */
  kMin: number;
  kMax: number;
  /** For u = 2x: how many blocks of height sin(2x) stand in one strip. */
  blocks: number | null;
}

export const EXAMPLES: Record<ExampleId, Example> = {
  double: {
    id: 'double',
    label: '2 sin(2x)',
    g: (x) => 2 * x,
    f: Math.sin,
    F: (u) => -Math.cos(u),
    y: (x) => 2 * Math.sin(2 * x),
    dx: Math.PI / 24,
    kMin: 0,
    kMax: 12,
    blocks: 2,
  },
  single: {
    id: 'single',
    label: 'sin(2x)',
    g: (x) => 2 * x,
    f: Math.sin,
    F: (u) => -Math.cos(u),
    y: (x) => Math.sin(2 * x),
    dx: Math.PI / 24,
    kMin: 0,
    kMax: 12,
    blocks: 1,
  },
  fold: {
    id: 'fold',
    label: '2x e^(−x²)',
    g: (x) => x * x,
    f: (u) => Math.exp(-u),
    F: (u) => -Math.exp(-u),
    y: (x) => 2 * x * Math.exp(-x * x),
    dx: 0.15,
    kMin: -9,
    kMax: 9,
    blocks: null,
  },
};

export interface Strip {
  x0: number;
  x1: number;
  u0: number;
  u1: number;
  /** The average of f on the strip, so that its area is exact. */
  mean: number;
  /** Signed area. */
  area: number;
}

export function strip(ex: Example, k: number): Strip {
  const x0 = k * ex.dx;
  const x1 = (k + 1) * ex.dx;
  const u0 = ex.g(x0);
  const u1 = ex.g(x1);
  const whole = ex.F(u1) - ex.F(u0);
  return { x0, x1, u0, u1, mean: whole / (u1 - u0), area: ex.blocks === 1 ? whole / 2 : whole };
}

export interface Rect {
  x: number;
  w: number;
  /** Bottom edge, measured up from the base that travels from the x-axis to the u-axis. */
  y: number;
  h: number;
}

export const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/**
 * A strip on its way from the x-axis (t = 0) to the u-axis (t = 1). Its area is the same at every t.
 * It stays centered between its two threads. Blocks keep their shape and the upper one moves to the side.
 */
export function carry(ex: Example, k: number, t: number, blocks = ex.blocks): Rect[] {
  const s = strip(ex, k);
  if (blocks) {
    return Array.from({ length: blocks }, (_, j) => ({ x: mix(s.x0, s.u0, t) + j * t * ex.dx, w: ex.dx, y: j * (1 - t) * s.mean, h: s.mean }));
  }
  const w = mix(ex.dx, Math.abs(s.u1 - s.u0), t);
  const h = Math.abs(s.area) / w;
  // A strip that hangs below the x-axis arrives standing on the u-axis: the minus sign is now in its step.
  return [{ x: mix(s.x0 + s.x1, s.u0 + s.u1, t) / 2 - w / 2, w, y: s.area < 0 ? -(1 - t) * h : 0, h }];
}

/** In the fold, the strips leave in the order of x. This many are on the way at the same time. */
const TOGETHER = 3;

/** How far strip k is on its way, 0 to 1, when the whole ride from ka to kb is at t. Blocks all go together. */
export const rideOf = (ex: Example, k: number, ka: number, kb: number, t: number) =>
  ex.blocks ? t : Math.min(1, Math.max(0, (t * (kb - ka + TOGETHER - 1) - (k - ka)) / TOGETHER));

/** The t of the whole ride that puts strip k at the point `ride` of its own way. */
export const rideFor = (ex: Example, k: number, ka: number, kb: number, ride: number) =>
  ex.blocks ? ride : (k - ka + ride * TOGETHER) / (kb - ka + TOGETHER - 1);

/** How far the path on u has grown, in strips. A whole number is reached when that strip lands. */
export const front = (ex: Example, ka: number, kb: number, t: number) =>
  ex.blocks ? (t === 1 ? kb : ka) : ka + Math.max(0, t * (kb - ka + TOGETHER - 1) - TOGETHER + 1);

/** Signed area from strip ka up to strip kb. */
export function total(ex: Example, ka: number, kb: number): number {
  const whole = ex.F(ex.g(kb * ex.dx)) - ex.F(ex.g(ka * ex.dx));
  return ex.blocks === 1 ? whole / 2 : whole;
}

/** The strips at x and −x land in the same place. True if both are in the range. */
export const hasPartner = (ex: Example, k: number, ka: number, kb: number) => ex.id === 'fold' && -1 - k >= ka && -1 - k < kb;
