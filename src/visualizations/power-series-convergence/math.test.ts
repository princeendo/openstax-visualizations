import { describe, expect, test } from 'bun:test';
import {
  classifyConvergenceAt,
  evaluateExactPowerTarget,
  evaluatePowerPartialSum,
  samplePowerTargetSegments,
} from './math';

describe('power-series-convergence math', () => {
  test('geometric series converges inside (-1, 1) and diverges at ±1 and outside', () => {
    const inside = evaluatePowerPartialSum('geometric', 0.5, 20);
    expect(inside.exact).toBeCloseTo(2, 10);
    expect(inside.absError).toBeLessThan(1e-6);
    expect(inside.status).toBe('converges-interior');

    const atOne = evaluatePowerPartialSum('geometric', 1, 15);
    expect(atOne.partialSum).toBeCloseTo(16, 10);
    expect(atOne.status).toBe('diverges-endpoint');

    const atMinusOneEven = evaluatePowerPartialSum('geometric', -1, 10);
    const atMinusOneOdd = evaluatePowerPartialSum('geometric', -1, 11);
    expect(atMinusOneEven.partialSum).toBeCloseTo(1, 10);
    expect(atMinusOneOdd.partialSum).toBeCloseTo(0, 10);
    expect(atMinusOneEven.status).toBe('diverges-endpoint');

    const outside = evaluatePowerPartialSum('geometric', 1.4, 15);
    expect(outside.status).toBe('diverges-outside');
    expect(outside.partialSum).toBeGreaterThan(200);
  });

  test('ln-series has half-open interval (-1, 1]: converges at +1, diverges at -1', () => {
    expect(classifyConvergenceAt('ln-series', 1)).toBe('converges-endpoint');
    expect(classifyConvergenceAt('ln-series', -1)).toBe('diverges-endpoint');

    const atPlusOne = evaluatePowerPartialSum('ln-series', 1, 24);
    expect(atPlusOne.exact).toBeCloseTo(Math.LN2, 10);
    expect(atPlusOne.absError).toBeLessThan(0.025);

    const atMinusOne = evaluatePowerPartialSum('ln-series', -1, 20);
    expect(atMinusOne.partialSum).toBeLessThan(-3.5);
    expect(Number.isNaN(evaluateExactPowerTarget('ln-series', -1))).toBe(true);
  });

  test('exp-entire converges cleanly across wide x values including x = ±2', () => {
    for (const x of [-2, -1, 0, 1, 2]) {
      const res = evaluatePowerPartialSum('exp-entire', x, 18);
      expect(res.status).toBe('converges-interior');
      expect(res.absError).toBeLessThan(1e-8);
    }
  });

  test('samplePowerTargetSegments splits geometric curve at asymptote x = 1', () => {
    const segments = samplePowerTargetSegments('geometric', -2.6, 2.6, 200);
    expect(segments).toHaveLength(2);
    expect(segments[0].every((p) => p.x < 1)).toBe(true);
    expect(segments[1].every((p) => p.x > 1)).toBe(true);
  });
});

test('singular traces cover the full range of displayed partial sums', () => {
  const [left, right] = samplePowerTargetSegments('geometric', -1.25, 1.25);
  expect(left.at(-1)!.y).toBeGreaterThan(1200);
  expect(right[0].y).toBeLessThan(-1200);
  const [log] = samplePowerTargetSegments('ln-series', -1.25, 1.25);
  expect(log[0].y).toBeLessThan(-70);
  expect(log.every((p) => Number.isFinite(p.y))).toBe(true);
});
