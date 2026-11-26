import { describe, expect, test } from 'bun:test';
import {
  COOLING_K_MAX,
  COOLING_K_MIN,
  K_MIN_ABS,
  buildStepJumps,
  computePeriodT,
  evaluateCooling,
  evaluateGrowthDecay,
  sanitizeRateK,
} from './math';

describe('exponential-growth-decay math', () => {
  test('sanitizeRateK never returns zero and clamps extremes', () => {
    expect(Math.abs(sanitizeRateK(0))).toBeGreaterThanOrEqual(K_MIN_ABS);
    expect(sanitizeRateK(0.01, 0.2)).toBe(-K_MIN_ABS);
    expect(sanitizeRateK(-0.01, -0.2)).toBe(K_MIN_ABS);
    expect(sanitizeRateK(2.5)).toBe(0.8);
    expect(sanitizeRateK(-2.5)).toBe(-0.8);
  });

  test('equal time steps of T = ln(2)/|k| double or halve y(t)', () => {
    const y0 = 1.25;
    const kGrow = 0.32;
    const T = computePeriodT(kGrow);
    expect(evaluateGrowthDecay(y0, kGrow, T).y).toBeCloseTo(2 * y0, 10);
    expect(evaluateGrowthDecay(y0, kGrow, 2 * T).y).toBeCloseTo(4 * y0, 10);

    const kDecay = -0.35;
    const Thalf = computePeriodT(kDecay);
    expect(evaluateGrowthDecay(y0, kDecay, Thalf).y).toBeCloseTo(0.5 * y0, 10);
    expect(evaluateGrowthDecay(y0, kDecay, 2 * Thalf).y).toBeCloseTo(0.25 * y0, 10);
  });

  test('buildStepJumps generates exact factor 2 or 0.5 jumps', () => {
    const { jumps } = buildStepJumps(4.0, -0.35, 10, 8.6);
    expect(jumps.length).toBeGreaterThanOrEqual(3);
    for (const jump of jumps) {
      expect(jump.factor).toBe(0.5);
      expect(jump.yEnd / jump.yStart).toBeCloseTo(0.5, 10);
    }
  });

  test('doubling k halves the doubling time', () => {
    const t1 = computePeriodT(0.25);
    const t2 = computePeriodT(0.5);
    expect(t2).toBeCloseTo(t1 / 2, 10);
  });

  test('Newton cooling satisfies dT/dt = -k(T - Ta) and converges to Ta', () => {
    const start = evaluateCooling(92, 22, 0.4, 0);
    expect(start.temp).toBeCloseTo(92, 8);
    expect(start.gap).toBeCloseTo(70, 8);
    expect(start.rate).toBeCloseTo(-0.4 * 70, 8);

    const later = evaluateCooling(92, 22, 0.4, 20);
    expect(later.temp).toBeCloseTo(22, 1);
    expect(Math.abs(later.gap)).toBeLessThan(0.05);

    const clamped = evaluateCooling(92, 22, 5.0, 1);
    expect(clamped.timeConstant).toBeCloseTo(1 / COOLING_K_MAX, 8);

    const lowClamp = evaluateCooling(92, 22, 0.01, 1);
    expect(lowClamp.timeConstant).toBeCloseTo(1 / COOLING_K_MIN, 8);
  });
});
