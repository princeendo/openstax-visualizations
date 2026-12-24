import { describe, expect, test } from 'bun:test';
import {
  TAYLOR_MAX_DEGREE,
  derivativePair,
  clampTaylorInputs,
  computeTaylorCoefficients,
  evaluateTaylorComparison,
  evaluateTaylorPolynomial,
  getConvergenceRadius,
} from './math';

describe('taylor-polynomials math', () => {
  test('Maclaurin coefficients for sin(x) have zero even terms and alternating odd factorials', () => {
    const coeffs = computeTaylorCoefficients('sine', 0, 7);
    expect(coeffs[0]).toBeCloseTo(0, 12);
    expect(coeffs[1]).toBeCloseTo(1, 12);
    expect(coeffs[2]).toBeCloseTo(0, 12);
    expect(coeffs[3]).toBeCloseTo(-1 / 6, 12);
    expect(coeffs[4]).toBeCloseTo(0, 12);
    expect(coeffs[5]).toBeCloseTo(1 / 120, 12);
    expect(coeffs[6]).toBeCloseTo(0, 12);
    expect(coeffs[7]).toBeCloseTo(-1 / 5040, 12);
  });

  test('Maclaurin coefficients for cos(x) have zero odd terms', () => {
    const coeffs = computeTaylorCoefficients('cosine', 0, 6);
    expect(coeffs[0]).toBeCloseTo(1, 12);
    expect(coeffs[1]).toBeCloseTo(0, 12);
    expect(coeffs[2]).toBeCloseTo(-1 / 2, 12);
    expect(coeffs[3]).toBeCloseTo(0, 12);
    expect(coeffs[4]).toBeCloseTo(1 / 24, 12);
    expect(coeffs[5]).toBeCloseTo(0, 12);
    expect(coeffs[6]).toBeCloseTo(-1 / 720, 12);
  });

  test('Runge function 1/(1+x^2) gives alternating geometric series at a = 0 and exact expansion at a != 0', () => {
    const c0 = computeTaylorCoefficients('runge', 0, 8);
    expect(c0[0]).toBeCloseTo(1, 12);
    expect(c0[1]).toBeCloseTo(0, 12);
    expect(c0[2]).toBeCloseTo(-1, 12);
    expect(c0[4]).toBeCloseTo(1, 12);
    expect(c0[6]).toBeCloseTo(-1, 12);
    expect(c0[8]).toBeCloseTo(1, 12);

    // At a = 1, radius of convergence is sqrt(2); T_11(1.3) should match 1/(1+1.3^2) closely
    const c1 = computeTaylorCoefficients('runge', 1, TAYLOR_MAX_DEGREE);
    const approx = evaluateTaylorPolynomial(c1, 1, TAYLOR_MAX_DEGREE, 1.3);
    const exact = 1 / (1 + 1.3 * 1.3);
    expect(Math.abs(approx - exact)).toBeLessThan(1e-5);
  });

  test('T_n(a; a) equals f(a) with zero error at expansion center', () => {
    for (const preset of ['sine', 'cosine', 'exp', 'runge'] as const) {
      for (const deg of [0, 1, 5, 11]) {
        const ev = evaluateTaylorComparison(preset, 0.75, deg, 0.75);
        expect(ev.tnx).toBeCloseTo(ev.fx, 12);
        expect(ev.error).toBeCloseTo(0, 12);
      }
    }
  });

  test('Runge series converges inside |x| < 1 and diverges outside |x| > 1 when centered at a = 0', () => {
    const insideLow = evaluateTaylorComparison('runge', 0, 4, 0.7);
    const insideHigh = evaluateTaylorComparison('runge', 0, 10, 0.7);
    expect(insideHigh.error).toBeLessThan(insideLow.error);
    expect(insideHigh.insideConvergence).toBe(true);

    const outsideLow = evaluateTaylorComparison('runge', 0, 4, 1.4);
    const outsideHigh = evaluateTaylorComparison('runge', 0, 10, 1.4);
    expect(outsideHigh.error).toBeGreaterThan(outsideLow.error);
    expect(outsideHigh.insideConvergence).toBe(false);
    expect(getConvergenceRadius('runge', 0)).toBeCloseTo(1, 12);
    expect(getConvergenceRadius('runge', 1)).toBeCloseTo(Math.SQRT2, 12);
  });

  test('clamps inputs and flags zero even-degree terms on sine at a = 0', () => {
    const clamped = clampTaylorInputs(-10, 99, 10);
    expect(clamped.a).toBe(-3.0);
    expect(clamped.degree).toBe(11);
    expect(clamped.x).toBe(3.8);

    const evenSine = evaluateTaylorComparison('sine', 0, 4, 1.5);
    expect(evenSine.isZeroTerm).toBe(true);

    const oddSine = evaluateTaylorComparison('sine', 0, 5, 1.5);
    expect(oddSine.isZeroTerm).toBe(false);
  });

  test('sine tangent matches the second derivative at zero by coincidence but needs the cubic for the third', () => {
    const ev = evaluateTaylorComparison('sine', 0, 1, 2);
    expect(derivativePair(ev, 2, 0).target).toBeCloseTo(0);
    expect(derivativePair(ev, 3, 0)).toEqual({ target: -1, polynomial: 0 });
    expect(derivativePair({ ...ev, degree: 3 }, 3, 0)).toEqual({ target: -1, polynomial: -1 });
    expect(derivativePair({ ...ev, degree: 3 }, 1, 2).polynomial).toBeCloseTo(-1);
  });
  test('all derivatives through the selected order match at a moving center', () => {
    for (const preset of ['sine', 'cosine', 'runge', 'exp'] as const) {
      const ev = evaluateTaylorComparison(preset, 0.7, 11, 1);
      for (let k = 0; k <= 11; k++) {
        const { target, polynomial } = derivativePair(ev, k, ev.a);
        expect(polynomial).toBe(target);
      }
    }
  });
});
