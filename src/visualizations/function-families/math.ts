import type { PlotTransform } from '../shared/plot';

export type Roots = [number, number, number];

export interface RootCluster {
  x: number;
  multiplicity: number;
}

/** Half-width and half-height of the opening view. */
export const HOME = { x: 3.8, y: 3.4 };
export const ROOT_LIMIT = 3.2;
/** Wide enough that three equal roots at the limit bring p/(cx³) within 10% of 1 at the edge. */
const FAR = 100;
const NEAR = 0.25;

/** p(x) = c (x − r₁)(x − r₂)(x − r₃). */
export function evaluateCubic(roots: Roots, c: number, x: number): number {
  return c * (x - roots[0]) * (x - roots[1]) * (x - roots[2]);
}

/** Distinct roots from left to right, with how many factors share each one. */
export function clusterRoots(roots: Roots): RootCluster[] {
  const clusters: RootCluster[] = [];
  for (const x of [...roots].sort((a, b) => a - b)) {
    const last = clusters.at(-1);
    if (last && Math.abs(last.x - x) < 1e-6) last.multiplicity += 1;
    else clusters.push({ x, multiplicity: 1 });
  }
  return clusters;
}

/** Sign of p on each interval between distinct roots, left to right. */
export function intervalSigns(roots: Roots, c: number): number[] {
  const xs = clusterRoots(roots).map((r) => r.x);
  return [xs[0] - 1, ...xs.map((x, i) => (i < xs.length - 1 ? (x + xs[i + 1]) / 2 : x + 1))]
    .map((x) => Math.sign(evaluateCubic(roots, c, x)));
}

/** The power function k(x − at)^power that p approaches in a view. */
export interface PowerMatch {
  at: number;
  power: number;
  k: number;
}

/**
 * zoom runs from −1 (far out) through 0 (opening view) to 1 (close to the root at `focus`).
 * The height follows the matching power function, so the curve settles on it instead of going flat.
 */
export function zoomView(roots: Roots, c: number, focus: RootCluster, zoom: number) {
  const t = Math.abs(zoom);
  const others = roots.filter((r) => Math.abs(r - focus.x) >= 1e-6);
  const gap = Math.min(...others.map((r) => Math.abs(r - focus.x)));
  const match: PowerMatch = zoom > 0
    ? { at: focus.x, power: focus.multiplicity, k: others.reduce((k, r) => k * (focus.x - r), c) }
    : { at: 0, power: 3, k: c };
  const end = zoom > 0 ? Math.min(NEAR, gap * 0.12) : FAR;
  const half = HOME.x * (end / HOME.x) ** t;
  const center = zoom > 0 ? focus.x * (1 - (half / HOME.x) ** 2) : 0;
  const yMax = HOME.y ** (1 - t) * (0.6 * Math.abs(match.k) * half ** match.power) ** t;
  return {
    match, half, center,
    /** Every other factor is within about 16% of a constant. */
    close: zoom > 0 && half <= gap * 0.16,
    bounds: { xMin: center - half, xMax: center + half, yMin: -yMax, yMax },
  };
}

/**
 * Value at the edge of the strip for the factor x − r. Up to zoom 0 it is the same for every root,
 * so the three lines are parallel. Zooming in moves it toward the largest value in view.
 */
export function stripReach(r: number, half: number, center: number, zoom: number): number {
  const shared = half + Math.abs(center) + ROOT_LIMIT;
  const fitted = half + Math.abs(center - r);
  return shared * (fitted / shared) ** Math.max(0, zoom);
}

export function samplePath(f: (x: number) => number, view: PlotTransform, steps = 260): Array<{ x: number; y: number }> {
  const { xMin, xMax, yMax } = view.bounds;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const x = xMin + ((xMax - xMin) * i) / steps;
    return { x, y: Math.max(-3 * yMax, Math.min(3 * yMax, f(x))) };
  });
}

/** Four significant digits, so a small constant never reads as 0. */
export const trim = (value: number) => String(Number(value.toPrecision(4)));

/** k(x − at)^power as TeX, for example −0.98(x + 1)^2. */
export function powerTex(k: number, factors: Array<{ at: number; power: number }>): string {
  const scale = trim(k) === '1' ? '' : trim(k) === '-1' ? '-' : trim(k);
  return scale + factors.map(({ at, power }) => {
    const base = Math.abs(at) < 1e-6 ? 'x' : `(x ${at > 0 ? '-' : '+'} ${trim(Math.abs(at))})`;
    return power > 1 ? `${base}^${power}` : base;
  }).join('');
}
