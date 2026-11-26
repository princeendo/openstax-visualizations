import { describe, expect, test } from 'bun:test';
import {
  MOTION_PRESETS,
  T_MAX,
  T_MIN,
  classifyMotionState,
  computeSpeedingUpIntervals,
  evaluateMotion,
  findTurningTimes,
  sampleMotionCurves,
} from './math';

describe('position-velocity-accel math', () => {
  test('velocity and acceleration match finite differences of position and velocity', () => {
    const h = 1e-5;
    for (const preset of MOTION_PRESETS) {
      for (const t of [0.4, 1.5, 2.8, 4.3, 5.5]) {
        const evalT = evaluateMotion(preset.id, t);
        const sPlus = evaluateMotion(preset.id, t + h).s;
        const sMinus = evaluateMotion(preset.id, t - h).s;
        expect(evalT.v).toBeCloseTo((sPlus - sMinus) / (2 * h), 5);

        const vPlus = evaluateMotion(preset.id, t + h).v;
        const vMinus = evaluateMotion(preset.id, t - h).v;
        expect(evalT.a).toBeCloseTo((vPlus - vMinus) / (2 * h), 5);
      }
    }
  });

  test('turning times are exact zeros of v(t) with non-zero acceleration', () => {
    for (const preset of MOTION_PRESETS) {
      const turns = findTurningTimes(preset.id);
      expect(turns.length).toBeGreaterThan(0);
      for (const t of turns) {
        expect(t).toBeGreaterThanOrEqual(T_MIN);
        expect(t).toBeLessThanOrEqual(T_MAX);
        const m = evaluateMotion(preset.id, t);
        expect(m.v).toBeCloseTo(0, 8);
        expect(Math.abs(m.a)).toBeGreaterThan(0.5);
        expect(m.state).toBe('at-rest');
      }
    }
  });

  test('throw-up preset slows down before apex and speeds up with negative v after apex', () => {
    const rising = evaluateMotion('throw-up', 1.0);
    expect(rising.v).toBeGreaterThan(0);
    expect(rising.a).toBe(-1);
    expect(rising.state).toBe('slowing-down');

    const apex = evaluateMotion('throw-up', 2.5);
    expect(apex.v).toBeCloseTo(0, 8);
    expect(apex.a).toBe(-1);
    expect(apex.state).toBe('at-rest');

    const falling = evaluateMotion('throw-up', 4.2);
    expect(falling.v).toBeLessThan(0);
    expect(falling.a).toBe(-1);
    expect(falling.state).toBe('speeding-up');
  });

  test('classifyMotionState handles same signs, opposite signs, and rest', () => {
    expect(classifyMotionState(2.0, 1.5)).toBe('speeding-up');
    expect(classifyMotionState(-2.0, -1.5)).toBe('speeding-up');
    expect(classifyMotionState(2.0, -1.5)).toBe('slowing-down');
    expect(classifyMotionState(-2.0, 1.5)).toBe('slowing-down');
    expect(classifyMotionState(0.01, -2.0)).toBe('at-rest');
  });

  test('speeding-up intervals and curve sampling stay inside [0, 6]', () => {
    const intervals = computeSpeedingUpIntervals('throw-up');
    expect(intervals.length).toBe(1);
    expect(intervals[0].start).toBeCloseTo(2.5, 1);
    expect(intervals[0].end).toBeCloseTo(6.0, 1);

    const sampled = sampleMotionCurves('turnaround', T_MIN, T_MAX, 120);
    expect(sampled.sPoints.length).toBe(121);
    expect(sampled.vPoints.length).toBe(121);
    expect(sampled.aPoints.length).toBe(121);
  });
});
