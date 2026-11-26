import type { ViewportBounds } from '../shared/plot';

export type MotionPresetId = 'throw-up' | 'oscillate' | 'turnaround';

export type MotionState = 'speeding-up' | 'slowing-down' | 'at-rest' | 'constant-speed';

export interface MotionPreset {
  id: MotionPresetId;
  label: string;
  sTex: string;
  vTex: string;
  aTex: string;
  sMin: number;
  sMax: number;
  sBounds: ViewportBounds;
  vBounds: ViewportBounds;
  aBounds: ViewportBounds;
  note: string;
}

export interface MotionEval {
  s: number;
  v: number;
  a: number;
  speed: number;
  state: MotionState;
}

export interface TimeInterval {
  start: number;
  end: number;
}

export const T_MIN = 0;
export const T_MAX = 6;

export const MOTION_PRESETS: MotionPreset[] = [
  {
    id: 'throw-up',
    label: 'Ball Throw',
    sTex: String.raw`s(t) = -0.5t^2 + 2.5t + 0.5`,
    vTex: String.raw`v(t) = -t + 2.5`,
    aTex: String.raw`a(t) = -1`,
    sMin: -3.0,
    sMax: 4.2,
    sBounds: { xMin: T_MIN, xMax: T_MAX, yMin: -3.0, yMax: 4.2 },
    vBounds: { xMin: T_MIN, xMax: T_MAX, yMin: -4.0, yMax: 3.2 },
    aBounds: { xMin: T_MIN, xMax: T_MAX, yMin: -2.0, yMax: 1.4 },
    note: 'Constant downward acceleration a = −1 slows the rise, pauses at the apex, then speeds up the fall.',
  },
  {
    id: 'oscillate',
    label: 'Oscillator',
    sTex: String.raw`s(t) = 2\sin(1.2t)`,
    vTex: String.raw`v(t) = 2.4\cos(1.2t)`,
    aTex: String.raw`a(t) = -2.88\sin(1.2t)`,
    sMin: -2.6,
    sMax: 2.6,
    sBounds: { xMin: T_MIN, xMax: T_MAX, yMin: -2.5, yMax: 2.5 },
    vBounds: { xMin: T_MIN, xMax: T_MAX, yMin: -2.9, yMax: 2.9 },
    aBounds: { xMin: T_MIN, xMax: T_MAX, yMin: -3.4, yMax: 3.4 },
    note: 'Acceleration always pulls back toward the center s = 0, causing smooth reversals.',
  },
  {
    id: 'turnaround',
    label: 'Double Turnaround',
    sTex: String.raw`s(t) = 0.25t^3 - 1.9t^2 + 3.6t`,
    vTex: String.raw`v(t) = 0.75t^2 - 3.8t + 3.6`,
    aTex: String.raw`a(t) = 1.5t - 3.8`,
    sMin: -1.0,
    sMax: 8.0,
    sBounds: { xMin: T_MIN, xMax: T_MAX, yMin: -0.8, yMax: 7.8 },
    vBounds: { xMin: T_MIN, xMax: T_MAX, yMin: -2.0, yMax: 8.4 },
    aBounds: { xMin: T_MIN, xMax: T_MAX, yMin: -4.4, yMax: 5.8 },
    note: 'The particle reverses twice (v = 0) before accelerating strongly to the right.',
  },
];

export function getMotionPreset(id: MotionPresetId): MotionPreset {
  return MOTION_PRESETS.find((p) => p.id === id) ?? MOTION_PRESETS[0];
}

export function classifyMotionState(v: number, a: number): MotionState {
  if (Math.abs(v) < 0.04) {
    return 'at-rest';
  }
  if (Math.abs(a) < 0.02) {
    return 'constant-speed';
  }
  return v * a > 0 ? 'speeding-up' : 'slowing-down';
}

export function evaluateMotion(preset: MotionPresetId, t: number): MotionEval {
  let s = 0;
  let v = 0;
  let a = 0;

  switch (preset) {
    case 'throw-up': {
      s = -0.5 * t * t + 2.5 * t + 0.5;
      v = -t + 2.5;
      a = -1;
      break;
    }
    case 'oscillate': {
      s = 2 * Math.sin(1.2 * t);
      v = 2.4 * Math.cos(1.2 * t);
      a = -2.88 * Math.sin(1.2 * t);
      break;
    }
    case 'turnaround': {
      s = 0.25 * t * t * t - 1.9 * t * t + 3.6 * t;
      v = 0.75 * t * t - 3.8 * t + 3.6;
      a = 1.5 * t - 3.8;
      break;
    }
  }

  return {
    s,
    v,
    a,
    speed: Math.abs(v),
    state: classifyMotionState(v, a),
  };
}

/** Exact turning times in [T_MIN, T_MAX] where v(t) = 0. */
export function findTurningTimes(preset: MotionPresetId): number[] {
  switch (preset) {
    case 'throw-up':
      return [2.5];
    case 'oscillate':
      return [Math.PI / 2.4, (3 * Math.PI) / 2.4];
    case 'turnaround': {
      const disc = Math.sqrt(3.8 * 3.8 - 4 * 0.75 * 3.6);
      return [(3.8 - disc) / 1.5, (3.8 + disc) / 1.5];
    }
  }
}

export function sampleMotionCurves(
  preset: MotionPresetId,
  tMin = T_MIN,
  tMax = T_MAX,
  steps = 220,
): {
  sPoints: Array<{ x: number; y: number }>;
  vPoints: Array<{ x: number; y: number }>;
  aPoints: Array<{ x: number; y: number }>;
} {
  const count = Math.max(16, steps);
  const sPoints: Array<{ x: number; y: number }> = [];
  const vPoints: Array<{ x: number; y: number }> = [];
  const aPoints: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= count; i += 1) {
    const t = tMin + ((tMax - tMin) * i) / count;
    const m = evaluateMotion(preset, t);
    sPoints.push({ x: t, y: m.s });
    vPoints.push({ x: t, y: m.v });
    aPoints.push({ x: t, y: m.a });
  }

  return { sPoints, vPoints, aPoints };
}

/** Finds contiguous subintervals in [T_MIN, T_MAX] where v(t)*a(t) > 0 (speeding up). */
export function computeSpeedingUpIntervals(
  preset: MotionPresetId,
  steps = 240,
): TimeInterval[] {
  const intervals: TimeInterval[] = [];
  let activeStart: number | null = null;

  for (let i = 0; i <= steps; i += 1) {
    const t = T_MIN + ((T_MAX - T_MIN) * i) / steps;
    const { v, a } = evaluateMotion(preset, t);
    const speeding = v * a > 1e-4;
    if (speeding && activeStart === null) {
      activeStart = t;
    } else if (!speeding && activeStart !== null) {
      intervals.push({ start: activeStart, end: t });
      activeStart = null;
    }
  }

  if (activeStart !== null) {
    intervals.push({ start: activeStart, end: T_MAX });
  }

  return intervals;
}
