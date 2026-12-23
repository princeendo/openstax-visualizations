import { clamp } from '../shared/plot';

export const BASE_MIN = 0.4;
export const BASE_MAX = 4;
/** The square sheet has the same range on both axes, so turning it over keeps its outline. */
export const SHEET_MIN = -3;
export const SHEET_MAX = 4.6;

/** The bases 1 and e are stops, so that the slider and the drag can land on them exactly. */
export function snapBase(raw: number): number {
  const b = clamp(raw, BASE_MIN, BASE_MAX);
  if (Math.abs(b - 1) < 0.02) return 1;
  // Below half a slider step past 2.7, so that arrow keys can also leave e.
  return Math.abs(b - Math.E) < 0.02 ? Math.E : b;
}

/** Signed distance along the x-axis from the foot of any tangent to y = b^x to the point below P. */
export function footprint(b: number): number {
  return 1 / Math.log(b);
}

/** The base with the given footprint. Dragging the foot never carries it across P. */
export function baseWithFootprint(length: number, rising: boolean): number {
  const rounded = Math.round(length * 100) / 100;
  if (!rising) return Math.exp(1 / Math.min(footprint(BASE_MIN), rounded));
  return Math.abs(length - 1) < 0.045 ? Math.E : Math.exp(1 / Math.max(footprint(BASE_MAX), rounded));
}

/** Inputs whose height bar and slope bar both stay on the sheet. */
export function inputRange(b: number): { lo: number; hi: number } {
  const rate = Math.log(b);
  const top = rate < 0 ? Math.min(4.3, -2.3 / rate) : 4.3 / Math.max(1, rate);
  const edge = Math.log(top) / rate;
  return { lo: rate < 0 ? Math.max(-1.5, edge) : -1.5, hi: rate > 0 ? Math.min(2.5, edge) : 2.5 };
}

/** How far P must go before a caption states what holds at every point. At e and at 4, P has little room to climb. */
export const CLEAR_MOVE = 0.4;

export function fitInput(x: number, b: number): number {
  const { lo, hi } = inputRange(b);
  return clamp(x, lo, hi);
}

/** Go from one base toward another, but stop where P at x would leave the sheet. P must fit at the first base. */
export function baseThatFits(from: number, to: number, x: number): number {
  const fits = (b: number) => Math.abs(fitInput(x, b) - x) < 1e-9;
  if (fits(to)) return to;
  let good = from;
  let bad = to;
  for (let i = 0; i < 40; i += 1) {
    const mid = (good + bad) / 2;
    if (fits(mid)) good = mid;
    else bad = mid;
  }
  return good;
}

/** Let a stretch or a width land exactly on its target when it is close. */
export function snapTo(value: number, target: number, tolerance: number): number {
  return Math.abs(value - target) < tolerance ? target : value;
}
