import { clamp } from '../shared/plot';

export type Mode = 'one' | 'left' | 'little' | 'two';

const E = Math.E;
/** Levels count tiles. A tile is the region from 1 to `base`, so its area is ln(base), and `n` tiles put the wall at base^n. */
export interface Scene {
  base: number;
  range: readonly [number, number];
  /** The window on 1/t. To the left of 1 it is e² times narrower and taller, so the curve looks the same. */
  x: number;
  y: number;
  levels: readonly [number, number];
  /** What one press of the button pours, in tiles. */
  pour: number;
  /** The level that answers the question, in tiles. */
  target: number;
  /** Where the wall would be at the target if it moved in equal steps. Only a scene with this has a guess marker. */
  usual?: number;
}
export const SCENES: Record<Mode, Scene> = {
  one: { base: E, range: [0, 2.1], x: 8.4, y: 1.17, levels: [0, 2.3], pour: 1, target: 2, usual: 2 * E - 1 },
  left: { base: E, range: [-2.1, 0], x: 8.4 / E ** 2, y: 1.17 * E ** 2, levels: [-2.3, 0], pour: -1, target: -2, usual: 2 / E - 1 },
  little: { base: E, range: [0, 2], x: 8.4, y: 1.17, levels: [-1.05, 2.3], pour: 0.1, target: 2 * Math.LN2 },
  two: { base: 2, range: [0, 3], x: 8.4, y: 1.17, levels: [0, 3.2], pour: 0.5, target: 2.5, usual: 6 },
};

export const STRIPS = 4;
export interface Strip {
  tile: number;
  index: number;
  from: number;
  to: number;
}

/** The strips between 1 and the wall. Every tile is the tile [1, base] stretched, so strips with the same index have the same area. */
export function strips(base: number, n: number): Strip[] {
  const [lo, hi] = [Math.min(1, base ** n), Math.max(1, base ** n)];
  const first = Math.floor(Math.min(0, n) + 1e-9);
  const last = Math.ceil(Math.max(0, n) - 1e-9);
  const list: Strip[] = [];
  for (let tile = first; tile < last; tile += 1) {
    for (let index = 0; index < STRIPS; index += 1) {
      const edge = (i: number) => clamp(base ** tile * (1 + ((base - 1) * i) / STRIPS), lo, hi);
      if (edge(index + 1) - edge(index) > 1e-9) list.push({ tile, index, from: edge(index), to: edge(index + 1) });
    }
  }
  return list;
}

/** The level after one press: the next multiple of a tile step, or simply 0.1 more. It stays at n when that does not fit. */
export function nextLevel({ pour, range }: Scene, n: number): number {
  const next = Math.abs(pour) < 0.5 ? n + pour : (Math.floor(n / pour + 1e-6) + 1) * pour;
  return next < range[0] || next > range[1] ? n : next;
}

/** The level for a wall at t. It catches on whole and half tiles within `reach`, and otherwise on a wall with a short decimal. */
export function levelOfWall({ base, range, x }: Scene, t: number, reach: number): number {
  const level = (wall: number) => Math.log(wall) / Math.log(base);
  const safe = Math.max(1e-3, t);
  const near = Math.round(level(safe) * 2) / 2;
  const round = x > 2 ? 20 : 100;
  const n = Math.abs(base ** near - safe) < reach ? near : level(Math.max(1, Math.round(safe * round)) / round);
  return clamp(n, ...(range as [number, number]));
}

/** The equation base^power = wall as text. A rounded power gets a third digit and its wall loses one, so the shown numbers agree. */
export function wallPower(base: number, n: number) {
  const exact = Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
  const wall = base ** n;
  return { power: exact ? `${Number(n.toFixed(2))}` : n.toFixed(3), wall: wall.toFixed(exact || wall < 1 ? 3 : 2) };
}
