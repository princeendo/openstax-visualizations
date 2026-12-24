import { describe, expect, test } from 'bun:test';
import {
  convergesPowerOpAt,
  operationRows,
  evaluatePowerOpPartialSum,
  evaluatePowerOpTarget,
  samplePowerOpTargetSegments,
} from './math';

describe('power-series-operations math', () => {
  test('sub-atan approximates arctan(x) on [-1, 1] and diverges for |x| > 1', () => {
    const interior = evaluatePowerOpPartialSum('sub-atan', 0.5, 10);
    expect(interior.exact).toBeCloseTo(Math.atan(0.5), 10);
    expect(interior.absError).toBeLessThan(1e-6);
    expect(interior.convergesAtX).toBe(true);

    // At x = 1, Gregory-Leibniz series converges slowly toward pi/4
    const atOne = evaluatePowerOpPartialSum('sub-atan', 1, 18);
    expect(atOne.convergesAtX).toBe(true);
    expect(atOne.absError).toBeLessThan(0.02);

    // Outside radius R = 1, series explodes
    const outside = evaluatePowerOpPartialSum('sub-atan', 1.35, 16);
    expect(outside.convergesAtX).toBe(false);
    expect(Math.abs(outside.partialSum)).toBeGreaterThan(20);
  });

  test('integrate-ln catches endpoint x = -1 (-ln 2) while diverging at x = +1', () => {
    expect(convergesPowerOpAt('integrate-ln', -1)).toBe(true);
    expect(convergesPowerOpAt('integrate-ln', 1)).toBe(false);

    const atMinusOne = evaluatePowerOpPartialSum('integrate-ln', -1, 18);
    expect(atMinusOne.exact).toBeCloseTo(-Math.LN2, 10);
    expect(atMinusOne.absError).toBeLessThan(0.03);

    expect(Number.isNaN(evaluatePowerOpTarget('integrate-ln', 1))).toBe(true);
  });

  test('diff-sq matches 1/(1-x)^2 inside (-1, 1) and diverges at both endpoints', () => {
    expect(convergesPowerOpAt('diff-sq', -1)).toBe(false);
    expect(convergesPowerOpAt('diff-sq', 1)).toBe(false);

    const inside = evaluatePowerOpPartialSum('diff-sq', 0.4, 18);
    expect(inside.exact).toBeCloseTo(1 / 0.36, 10);
    expect(inside.absError).toBeLessThan(1e-5);

    const atOne = evaluatePowerOpPartialSum('diff-sq', 1, 10);
    expect(atOne.partialSum).toBeCloseTo(55, 10);
  });

  test('samplePowerOpTargetSegments splits 1/(1-x)^2 around x = 1', () => {
    const segs = samplePowerOpTargetSegments('diff-sq', -1.6, 1.6, 200);
    expect(segs).toHaveLength(2);
    expect(segs[0].every((p) => p.x < 1)).toBe(true);
    expect(segs[1].every((p) => p.x > 1)).toBe(true);
  });
});

test('one transformed term for each parent power, including the constant', () => {
  for (const mode of ['sub-atan', 'integrate-ln', 'diff-sq'] as const) {
    for (const x of [-1.2, -1, 0, 0.8, 1, 1.2]) {
      for (const row of operationRows(mode, x)) {
        if (row.k === 0) {
          expect(row.result).toBe(mode === 'diff-sq' ? 0 : x);
        } else {
          const N = mode === 'integrate-ln' ? row.k + 1 : row.k;
          expect(row.result).toBeCloseTo(evaluatePowerOpPartialSum(mode, x, N).partialSum, 8);
        }
      }
    }
  }
});
