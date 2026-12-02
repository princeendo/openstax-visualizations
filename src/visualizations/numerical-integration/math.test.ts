import { describe, expect, test } from 'bun:test';
import {
  computeNumericalSummary,
  evaluateQuadraticBezierPanel,
  getNumericalPreset,
  normalizeEvenN,
} from './math';

describe('numerical-integration math', () => {
  test('Simpson rule is exact for cubic polynomial even at n = 2', () => {
    const summary = computeNumericalSummary('cubic', -1.5, 2.5, 2);
    expect(summary.simpsonAbsErr).toBeLessThan(1e-12);
    expect(summary.simpson).toBeCloseTo(summary.exact, 12);
    // Meanwhile Midpoint and Trapezoid still have visible error at n = 2
    expect(summary.midpointAbsErr).toBeGreaterThan(0.05);
    expect(summary.trapezoidAbsErr).toBeGreaterThan(0.1);
  });

  test('Simpson S_{2n} satisfies exact weighted identity (2 M_n + T_n) / 3', () => {
    const summaryN = computeNumericalSummary('sine', 0, 3.2, 6);
    const summary2N = computeNumericalSummary('sine', 0, 3.2, 12);
    const blended = (2 * summaryN.midpoint + summaryN.trapezoid) / 3;
    expect(summary2N.simpson).toBeCloseTo(blended, 12);
  });

  test('Simpson error drops by roughly 16x when n doubles (O(n^-4)) on smooth quartic/gauss', () => {
    const coarse = computeNumericalSummary('gauss', -2, 2, 4);
    const fine = computeNumericalSummary('gauss', -2, 2, 8);
    const ratio = coarse.simpsonAbsErr / fine.simpsonAbsErr;
    expect(ratio).toBeGreaterThan(12);
  });

  test('quadratic Bezier control point reproduces exact parabolic interpolant', () => {
    const fn = getNumericalPreset('sine').evaluate;
    const x0 = 0.2;
    const x1 = 0.7;
    const x2 = 1.2;
    const y0 = fn(x0);
    const y1 = fn(x1);
    const y2 = fn(x2);

    expect(evaluateQuadraticBezierPanel(x0, x2, y0, y1, y2, x0)).toBeCloseTo(y0, 12);
    expect(evaluateQuadraticBezierPanel(x0, x2, y0, y1, y2, x1)).toBeCloseTo(y1, 12);
    expect(evaluateQuadraticBezierPanel(x0, x2, y0, y1, y2, x2)).toBeCloseTo(y2, 12);
  });

  test('normalizeEvenN enforces even subinterval count within bounds', () => {
    expect(normalizeEvenN(3)).toBe(4);
    expect(normalizeEvenN(1)).toBe(2);
    expect(normalizeEvenN(30)).toBe(24);
  });
});
