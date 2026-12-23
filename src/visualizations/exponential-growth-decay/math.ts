import { clamp } from '../shared/plot';

/** The window: 50 minutes across, 0 to 100 up. */
export const END = 50;
export const TOP = 100;
export const PERIOD: [number, number] = [4, 25];

/** A curve above (or below) a floor. The gap is multiplied by 2 or by 1/2 in every period. */
export interface Model {
  floor: number;
  /** The gap at t = 0. It is negative when the curve starts below the floor. */
  gap: number;
  /** The doubling time or the half-life, in minutes. */
  period: number;
  growth: boolean;
}

export const rate = (period: number) => Math.LN2 / period;
export const gapAt = ({ gap, period, growth }: Model, t: number) => gap * 2 ** ((growth ? t : -t) / period);
export const valueAt = (model: Model, t: number) => model.floor + gapAt(model, t);
export const slopeAt = (model: Model, t: number) => (model.growth ? 1 : -1) * rate(model.period) * gapAt(model, t);
/** Where the tangent at t meets the floor: 1/k later for decay, 1/k earlier for growth. */
export const footAt = ({ period, growth }: Model, t: number) => t + (growth ? -1 : 1) / rate(period);

/** The times p, p + T, p + 2T, … that are inside the window. */
export function stairTimes(model: Model, p: number): number[] {
  const times: number[] = [];
  for (let t = p; t <= END + 1e-9 && valueAt(model, t) <= TOP + 1e-9; t += model.period) times.push(t);
  return times;
}

/** The latest start that leaves one whole step inside the window. */
export function lastStart({ gap, period, growth }: Model): number {
  const last = growth ? Math.min(END, period * Math.log2(TOP / gap)) : END;
  return Math.max(0, Math.floor((last - period) * 2 + 1e-9) / 2);
}

/** The floor can move only as far as the whole curve stays inside the window. */
export const floorRange = (gap: number): [number, number] => [Math.max(0, -gap), Math.min(TOP, TOP - gap)];

export const settleStart = (model: Model, p: number) => clamp(Math.round(p * 2) / 2, 0, lastStart(model));

/** Move a label at y away from another one until they are `space` apart. */
export const dodge = (y: number, other: number, space: number) => (Math.abs(y - other) >= space ? y : other + (y >= other ? space : -space));
