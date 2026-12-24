import { describe, expect, test } from 'bun:test';
import {
  computeExactIntegral,
  computeIntegralTestSummary,
  evaluateCurve,
  evaluateTerm,
} from './math';

describe('divergence-integral-tests math', () => {
  test('right-shift rectangles tuck strictly under integral for p-series (p > 0)', () => {
    for (const p of [0.5, 1.0, 1.5, 2.0]) {
      const summary = computeIntegralTestSummary('p-series', 8, p, 'right');
      expect(summary.bars).toHaveLength(7); // a_2 .. a_8
      expect(summary.bars[0].x0).toBe(1);
      expect(summary.bars[0].x1).toBe(2);
      expect(summary.tailSumFrom2).toBeLessThan(summary.integralValue);
    }
  });

  test('left-shift rectangles exceed integral over [1, N+1] for p-series', () => {
    for (const p of [0.5, 1.0, 1.5, 2.0]) {
      const summary = computeIntegralTestSummary('p-series', 8, p, 'left');
      expect(summary.bars).toHaveLength(8); // a_1 .. a_8
      expect(summary.integralEnd).toBe(9);
      expect(summary.partialSum).toBeGreaterThan(summary.integralValue);
    }
  });

  test('p = 1 harmonic integral equals ln(N+1) in left-shift mode and diverges', () => {
    const summary = computeIntegralTestSummary('p-series', 9, 1, 'left');
    expect(summary.integralValue).toBeCloseTo(Math.log(10), 10);
    expect(summary.converges).toBe(false);
    expect(summary.improperIntegralBound).toBeNull();
    expect(summary.partialSum).toBeGreaterThan(Math.log(10));
  });

  test('p = 2 right-shift traps S_N <= 1 + 1/(p-1) = 2', () => {
    const summary = computeIntegralTestSummary('p-series', 10, 2, 'right');
    expect(summary.integralValue).toBeCloseTo(1 - 1 / 10, 10);
    expect(summary.improperIntegralBound).toBeCloseTo(1, 10);
    expect(summary.upperBoundS_N).toBeCloseTo(2, 10);
    expect(summary.partialSum).toBeLessThan(2);
    expect(summary.converges).toBe(true);
  });

  test('div-test preset has non-zero tail approaching 0.5 and accurate integral', () => {
    const summary = computeIntegralTestSummary('div-test', 10, 1.5, 'right');
    expect(summary.converges).toBe(false);
    expect(summary.termLimit).toBe(0.5);
    expect(evaluateTerm('div-test', 1000, 1)).toBeCloseTo(0.5, 3);

    // Numerical midpoint check for integral of x/(2x+1) on [1, 6]
    const exact = computeExactIntegral('div-test', 1, 6, 1);
    const steps = 2000;
    const dx = 5 / steps;
    let approx = 0;
    for (let i = 0; i < steps; i += 1) {
      approx += evaluateCurve('div-test', 1 + (i + 0.5) * dx, 1) * dx;
    }
    expect(exact).toBeCloseTo(approx, 5);
  });
});

test('both placements keep the same terms and bracket every displayed partial sum', () => {
  for (let i = 5; i <= 25; i++)
    for (let n = 3; n <= 10; n++) {
      const below = computeIntegralTestSummary('p-series', n, i / 10, 'right');
      const above = computeIntegralTestSummary('p-series', n, i / 10, 'left');
      expect(above.bars.slice(1).map((b) => b.height)).toEqual(below.bars.map((b) => b.height));
      expect(above.integralValue).toBeLessThan(below.partialSum);
      expect(above.partialSum).toBeLessThan(1 + below.integralValue);
    }
});
