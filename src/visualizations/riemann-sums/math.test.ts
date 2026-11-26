import { describe, expect, test } from 'bun:test';
import { computeRiemannSum, evaluateRiemannFunction, exactIntegral } from './math';

describe('riemann-sums math', () => {
  test('semicircle exact integral on [-3, 3] equals 9π/2', () => {
    const area = exactIntegral('semicircle', -3, 3);
    expect(area).toBeCloseTo((9 * Math.PI) / 2, 10);

    // Extending bounds beyond [-3, 3] adds zero area
    expect(exactIntegral('semicircle', -3.5, 3.5)).toBeCloseTo((9 * Math.PI) / 2, 10);
  });

  test('left underestimates and right overestimates on increasing parabola [0, 2.5]', () => {
    const left = computeRiemannSum('parabola', 0, 2.5, 8, 'left');
    const right = computeRiemannSum('parabola', 0, 2.5, 8, 'right');
    const trap = computeRiemannSum('parabola', 0, 2.5, 8, 'trapezoid');
    const mid = computeRiemannSum('parabola', 0, 2.5, 8, 'midpoint');

    expect(left.approximation).toBeLessThan(left.exact);
    expect(right.approximation).toBeGreaterThan(right.exact);
    expect(trap.approximation).toBeCloseTo(0.5 * (left.approximation + right.approximation), 10);
    // Midpoint outperforms Left and Right on convex quadratic
    expect(mid.error).toBeLessThan(left.error);
    expect(mid.error).toBeLessThan(right.error);
  });

  test('error shrinks cleanly as subintervals n increases', () => {
    const coarse = computeRiemannSum('sine', -2.5, 2.1, 6, 'left');
    const fine = computeRiemannSum('sine', -2.5, 2.1, 60, 'left');
    expect(fine.error).toBeLessThan(coarse.error * 0.2);
  });

  test('signed area produces negative partitions below the x-axis', () => {
    const summary = computeRiemannSum('cubic', -2.2, 2.2, 12, 'midpoint');
    const hasNegative = summary.partitions.some((p) => p.area < 0);
    const hasPositive = summary.partitions.some((p) => p.area > 0);
    expect(hasNegative).toBe(true);
    expect(hasPositive).toBe(true);
    // Odd terms 0.25x^3 - 1.1x cancel on [-2.2, 2.2], leaving integral of 0.3
    expect(summary.exact).toBeCloseTo(0.3 * 4.4, 10);
  });

  test('equal bounds produce zero integral and zero partitions area', () => {
    const summary = computeRiemannSum('parabola', 1.2, 1.2, 10, 'midpoint');
    expect(summary.exact).toBeCloseTo(0, 10);
    expect(summary.approximation).toBeCloseTo(0, 10);
    expect(summary.error).toBeCloseTo(0, 10);
  });

  test('semicircle evaluates to 0 outside [-3, 3]', () => {
    expect(evaluateRiemannFunction('semicircle', -3.4)).toBe(0);
    expect(evaluateRiemannFunction('semicircle', 3.4)).toBe(0);
    expect(evaluateRiemannFunction('semicircle', 0)).toBe(3);
  });
});
