import { describe, expect, test } from 'bun:test';
import {
  computeActualMaxError,
  computeLagrangeBound,
  evalExactIntegral,
  evalIntegralTaylor,
  evalIntegrandTaylor,
  evalNonElemIntegrand,
  evaluateToleranceDesign,
} from './math';

describe('working-with-taylor-series math', () => {
  test('sin(x) on [-1, 1] with epsilon = 0.005 requires minimum degree n = 5', () => {
    const ev = evaluateToleranceDesign('sine', 1.0, 0.005);
    expect(ev.minActualN).toBe(5);
    expect(ev.minLagrangeN).toBe(5);
    expect(ev.actualMaxError).toBeLessThanOrEqual(0.005);
    expect(ev.prevMaxError).toBeGreaterThan(0.005);
  });

  test('Lagrange remainder bound always upper-bounds actual max error on [-M, M]', () => {
    for (const fnId of ['sine', 'exp'] as const) {
      for (const m of [0.8, 1.5, 2.5]) {
        for (let n = 0; n <= 12; n++) {
          const actual = computeActualMaxError(fnId, m, n);
          const bound = computeLagrangeBound(fnId, m, n);
          expect(actual).toBeLessThanOrEqual(bound + 1e-12);
        }
      }
    }
  });

  test('expanding M monotonically increases or preserves required degree n', () => {
    const small = evaluateToleranceDesign('exp', 0.8, 0.01);
    const med = evaluateToleranceDesign('exp', 1.6, 0.01);
    const large = evaluateToleranceDesign('exp', 2.6, 0.01);

    expect(med.minActualN).toBeGreaterThanOrEqual(small.minActualN);
    expect(large.minActualN).toBeGreaterThan(med.minActualN);
  });

  test('Gaussian integral matches known value at x = 1 and series converges monotonically inside [-1.5, 1.5]', () => {
    const exact1 = evalExactIntegral('gaussian', 1.0);
    // sqrt(pi)/2 * erf(1) ~= 0.7468241328
    expect(exact1).toBeCloseTo(0.7468241328, 8);

    const err2 = Math.abs(exact1 - evalIntegralTaylor('gaussian', 2, 1.0));
    const err5 = Math.abs(exact1 - evalIntegralTaylor('gaussian', 5, 1.0));
    const err8 = Math.abs(exact1 - evalIntegralTaylor('gaussian', 8, 1.0));
    expect(err5).toBeLessThan(err2);
    expect(err8).toBeLessThan(err5);
    // Alternating series remainder after 8 terms is bounded by 1 / (8! * 17) ~= 1.46e-6
    expect(err8).toBeLessThan(2e-6);
  });

  test('sinc integrand is smooth at t = 0 and Si(1) matches known value', () => {
    expect(evalNonElemIntegrand('sinc', 0)).toBe(1);
    expect(evalNonElemIntegrand('sinc', 1e-10)).toBeCloseTo(1, 12);

    const si1 = evalExactIntegral('sinc', 1.0);
    expect(si1).toBeCloseTo(0.9460830704, 8);
    expect(evalExactIntegral('sinc', -1.0)).toBeCloseTo(-si1, 10);
  });

  test('derivative of integrated Taylor polynomial equals integrand Taylor polynomial', () => {
    const h = 1e-6;
    for (const id of ['gaussian', 'sinc'] as const) {
      const x = 1.1;
      const deriv =
        (evalIntegralTaylor(id, 5, x + h) - evalIntegralTaylor(id, 5, x - h)) / (2 * h);
      expect(deriv).toBeCloseTo(evalIntegrandTaylor(id, 5, x), 6);
    }
  });
});
