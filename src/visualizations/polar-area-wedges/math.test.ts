import { describe, expect, test } from 'bun:test';
import {
  computeExactPolarArea,
  computePolarAreaSummary,
  evaluatePolarAreaR,
} from './math';

describe('polar-area-wedges math', () => {
  test('cardioid exact area on [0, 2pi] equals 2.94 * pi', () => {
    // 0.5 * 1.4^2 * int_0^{2pi} (1 + cos t)^2 dt = 0.98 * 3*pi = 2.94*pi
    const exact = computeExactPolarArea('cardioid', 0, 2 * Math.PI);
    expect(exact).toBeCloseTo(2.94 * Math.PI, 7);
  });

  test('rose single petal exact area on [-pi/4, pi/4] equals 0.72 * pi', () => {
    // 0.5 * 2.4^2 * int_{-pi/4}^{pi/4} cos^2(2t) dt = 2.88 * (pi/4) = 0.72*pi
    const exact = computeExactPolarArea('rose-petal', -Math.PI / 4, Math.PI / 4);
    expect(exact).toBeCloseTo(0.72 * Math.PI, 7);
    expect(evaluatePolarAreaR('rose-petal', -Math.PI / 4)).toBeCloseTo(0, 8);
    expect(evaluatePolarAreaR('rose-petal', Math.PI / 4)).toBeCloseTo(0, 8);
  });

  test('limacon inner loop exact area on [2pi/3, 4pi/3] equals pi - (3*sqrt(3))/2', () => {
    const exact = computeExactPolarArea(
      'limacon-loop',
      (2 * Math.PI) / 3,
      (4 * Math.PI) / 3,
    );
    const analytical = Math.PI - (3 * Math.sqrt(3)) / 2;
    expect(exact).toBeCloseTo(analytical, 7);

    // Every wedge inside (2pi/3, 4pi/3) has negative rMid and is marked reflected
    const summary = computePolarAreaSummary(
      'limacon-loop',
      (2 * Math.PI) / 3,
      (4 * Math.PI) / 3,
      12,
    );
    expect(summary.wedges.every((w) => w.reflected && w.rMid < 0)).toBe(true);
  });

  test('wedge Riemann sum converges monotonically in accuracy as n increases on a partial arc', () => {
    const coarse = computePolarAreaSummary('cardioid', 0.2, 1.8, 4);
    const medium = computePolarAreaSummary('cardioid', 0.2, 1.8, 12);
    const fine = computePolarAreaSummary('cardioid', 0.2, 1.8, 40);

    expect(medium.error).toBeLessThan(coarse.error);
    expect(fine.error).toBeLessThan(medium.error);
    expect(fine.error).toBeLessThan(0.002);
  });
});
