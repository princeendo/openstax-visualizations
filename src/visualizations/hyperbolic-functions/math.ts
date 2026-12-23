import { clamp } from '../shared/plot';

export interface Point2D {
  x: number;
  y: number;
}

export const T_MAX = 1.6;
/** One shaded slice of an area for each step of this size in t. */
export const T_STEP = 0.2;

export const clampT = (t: number) => clamp(t, -T_MAX, T_MAX);

/**
 * The sheet that carries uv = 1. Turning it clockwise by 45° and shrinking it by √2 (turn = 1)
 * sends (u, v) to ((u + v)/2, (v − u)/2), so (e⁻ᵗ, eᵗ) goes to (cosh t, sinh t).
 */
export function turnSheet({ x: u, y: v }: Point2D, turn: number): Point2D {
  const angle = (turn * Math.PI) / 4;
  const k = 2 ** (-turn / 2);
  return { x: k * (u * Math.cos(angle) + v * Math.sin(angle)), y: k * (v * Math.cos(angle) - u * Math.sin(angle)) };
}

export const onSheet = (t: number): Point2D => ({ x: Math.exp(-t), y: Math.exp(t) });

/** The t of the curve point that a pointer on the turned sheet means. The longer coordinate decides. */
export function sheetToT({ x, y }: Point2D, turn: number): number {
  const angle = (turn * Math.PI) / 4;
  const k = 2 ** (turn / 2);
  const u = k * (x * Math.cos(angle) - y * Math.sin(angle));
  const v = k * (y * Math.cos(angle) + x * Math.sin(angle));
  return clampT(v > u ? Math.log(Math.max(v, 1)) : -Math.log(Math.max(u, 1)));
}

/** 0, ±step, ±2·step, … and the end itself. */
export function cuts(end: number, step: number): number[] {
  const count = Math.ceil(Math.abs(end) / step - 1e-9);
  return Array.from({ length: count + 1 }, (_, i) => (i === count ? end : Math.sign(end) * i * step));
}

const arc = (t0: number, t1: number) => Array.from({ length: 13 }, (_, i) => onSheet(t0 + ((t1 - t0) * i) / 12));

/** The region between the v-axis and u = 1/v, from the height e^t0 to the height e^t1. */
export const besideAxis = (t0: number, t1: number): Point2D[] => [{ x: 0, y: Math.exp(t0) }, ...arc(t0, t1), { x: 0, y: Math.exp(t1) }];

/** The region swept by the line from the origin to the curve point. */
export const sector = (t0: number, t1: number): Point2D[] => [{ x: 0, y: 0 }, ...arc(t0, t1)];
