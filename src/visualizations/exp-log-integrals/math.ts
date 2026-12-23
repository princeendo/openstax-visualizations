import { clamp } from '../shared/plot';

/** Under 1/t, a window 4 times narrower and 4 times taller shows the same picture. */
export const ZOOM = 4;
export const WINDOW = { x: 8.4, y: 1.17 };
/** The last input the tiles may reach, and the first. The margin keeps exact landings at 8 and ¼ inside. */
const LAST = 8.001;
const FIRST = 0.2499;

export const RATIO = [1.2, 2.8] as const;
export const FACTOR = [1.2, 5] as const;

export type Power = 1 | 2;

export const height = (power: Power, t: number) => t ** -power;

/** Signed area under 1/t^power from `from` to `to`. */
export function area(power: Power, from: number, to: number): number {
  return power === 1 ? Math.log(to / from) : 1 / from - 1 / to;
}

/** How many times the tile [1, ratio] can be stretched by its own ratio, as a range that includes parts of a stretch. */
export function turnRange(ratio: number, left: boolean): [number, number] {
  const turns = (factor: number) => Math.log(factor) / Math.log(ratio);
  return left ? [turns(FIRST), 0] : [0, Math.max(0, turns(LAST / ratio))];
}

/** The ends of the range lie just outside an exact landing, so a tile that stops there must still land. */
export function clampTurns(turns: number, [min, max]: readonly [number, number]): number {
  const next = clamp(turns, min, max);
  const near = Math.round(next);
  return Math.abs(next - near) < 0.005 ? near : next;
}

/** The tiles [ratio^n, ratio^(n+1)] that lie inside [lo, hi], as values of n. */
export function tilesInside(ratio: number, lo: number, hi: number): number[] {
  const steps = (x: number) => Math.log(x) / Math.log(ratio);
  const first = Math.ceil(steps(lo) - 1e-6);
  const last = Math.floor(steps(hi) + 1e-6) - 1;
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i);
}

/**
 * A ratio moves in steps of 0.01. It catches on e, where the tile has area 1.
 * With the default reach only the stop 2.72 does, so an arrow key always leaves e.
 */
export function snapRatio(value: number, [min, max]: readonly [number, number], reach = 0.008): number {
  const next = clamp(value, min, max);
  return Math.abs(next - Math.E) < reach ? Math.E : Math.round(next * 100) / 100;
}

/** The other factor can be at most this, so that the product stays in the picture. */
export const factorRange = (other: number): [number, number] => [FACTOR[0], Math.min(FACTOR[1], 8 / other)];

/** Area under e^(kt) from 0 to x: a rectangle from height 1 to height e^(kx), with width 1/k. */
export const expArea = (k: number, x: number) => (Math.exp(k * x) - 1) / k;

/** Edges of the strips from 0 to x. The last strip ends at x and can be narrower. */
export function stripEdges(x: number, step = 0.5): number[] {
  const count = Math.ceil(Math.abs(x) / step - 1e-9);
  return Array.from({ length: count + 1 }, (_, i) => (i === 0 ? 0 : i === count ? x : i * step * Math.sign(x)));
}

export const SPEED = [0.5, 1.4] as const;
/** The rectangle is |1/k| wide. For k > 0 it stands to the right of every x. */
export function expScene(k: number) {
  return k < 0
    ? { x: [-2.4, 6.2], y: 1.17, total: [0, 2.2], range: [0, 4.5], box: [1 / k, 0] }
    : { x: [-3.6, 3.7], y: 3.5, total: [-2.2, 2.2], range: [-2.5, Math.min(1.2, 1.2 / k)], box: [1.5, 1.5 + 1 / k] };
}
