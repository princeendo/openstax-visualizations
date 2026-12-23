import { clamp } from '../shared/plot';

export type SceneId = 'river' | 'box' | 'limit';

/** Let x grow by a small dx. The shape gains gain(x)·dx and loses loss(x)·dx, so gain − loss is the slope of value. */
export interface Scene {
  id: SceneId;
  label: string;
  /** Where the shape vanishes. */
  xEnd: number;
  /** The largest x that the problem allows. */
  xMax: number;
  best: number;
  start: number;
  step: number;
  dx: { start: number; min: number; max: number };
  value: (x: number) => number;
  gain: (x: number) => number;
  loss: (x: number) => number;
}

/** 120 m of fence on three sides: x deep, 120 − 2x wide. */
const river: Scene = {
  id: 'river',
  label: 'River pasture',
  xEnd: 60,
  xMax: 60,
  best: 30,
  start: 14,
  step: 0.5,
  dx: { start: 5, min: 0.5, max: 8 },
  value: (x) => x * (120 - 2 * x),
  gain: (x) => 120 - 2 * x,
  loss: (x) => 2 * x,
};

export const SCENES: Record<SceneId, Scene> = {
  river,
  /** A 10 by 8 sheet with a square of side x cut from each corner. */
  box: {
    id: 'box',
    label: 'Open box',
    xEnd: 4,
    xMax: 4,
    best: 3 - Math.sqrt(21) / 3,
    start: 0.5,
    step: 0.01,
    dx: { start: 0.4, min: 0.05, max: 0.6 },
    value: (x) => x * (10 - 2 * x) * (8 - 2 * x),
    gain: (x) => (10 - 2 * x) * (8 - 2 * x),
    loss: (x) => 2 * x * (10 - 2 * x + 8 - 2 * x),
  },
  limit: { ...river, id: 'limit', label: 'Depth limit 20 m', xMax: 20, best: 20, start: 8 },
};

/** Rounds to the control's step, and lands exactly on the best x when it is the nearest value. */
export function settle(scene: Scene, x: number): number {
  const to = clamp(Math.round(x / scene.step) * scene.step, 0, scene.xMax);
  return Math.abs(to - scene.best) < scene.step / 2 ? scene.best : to;
}
