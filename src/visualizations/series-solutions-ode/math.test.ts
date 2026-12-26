import { describe, expect, test } from 'bun:test';
import {
  computeSeriesCoefficients,
  estimateAgreementHorizon,
  evaluateRK4,
  evaluatePartialSum,
  extractFirstNonZeroCoeffs,
} from './math';

describe('series-solutions-ode math', () => {
  test('harmonic recurrence produces cos(x) and sin(x) Taylor coefficients', () => {
    const evenCoeffs = computeSeriesCoefficients('harmonic', 'even', 8);
    expect(evenCoeffs[0]).toBeCloseTo(1, 10);
    expect(evenCoeffs[1]).toBeCloseTo(0, 10);
    expect(evenCoeffs[2]).toBeCloseTo(-1 / 2, 10);
    expect(evenCoeffs[4]).toBeCloseTo(1 / 24, 10);
    expect(evenCoeffs[6]).toBeCloseTo(-1 / 720, 10);

    const oddCoeffs = computeSeriesCoefficients('harmonic', 'odd', 7);
    expect(oddCoeffs[0]).toBeCloseTo(0, 10);
    expect(oddCoeffs[1]).toBeCloseTo(1, 10);
    expect(oddCoeffs[3]).toBeCloseTo(-1 / 6, 10);
    expect(oddCoeffs[5]).toBeCloseTo(1 / 120, 10);

    // RK4 matches cos(x) and sin(x)
    expect(evaluateRK4('harmonic', 'even', 2.4)).toBeCloseTo(Math.cos(2.4), 6);
    expect(evaluateRK4('harmonic', 'odd', -1.8)).toBeCloseTo(Math.sin(-1.8), 6);
  });

  test('gaussian ODE recurrence produces e^{-x^2} coefficients for even IC', () => {
    const coeffs = computeSeriesCoefficients('gaussian', 'even', 8);
    expect(coeffs[0]).toBeCloseTo(1, 10);
    expect(coeffs[2]).toBeCloseTo(-1, 10);
    expect(coeffs[4]).toBeCloseTo(0.5, 10);
    expect(coeffs[6]).toBeCloseTo(-1 / 6, 10);
    expect(coeffs[8]).toBeCloseTo(1 / 24, 10);

    expect(evaluateRK4('gaussian', 'even', 1.5)).toBeCloseTo(Math.exp(-2.25), 6);
  });

  test('Airy recurrence skips by 3 with a_2 = 0 and locks onto RK4 Airy curve', () => {
    const coeffs = computeSeriesCoefficients('airy', 'even', 15);
    expect(coeffs[0]).toBeCloseTo(1, 10);
    expect(coeffs[1]).toBeCloseTo(0, 10);
    expect(coeffs[2]).toBeCloseTo(0, 10);
    expect(coeffs[3]).toBeCloseTo(1 / 6, 10);
    expect(coeffs[4]).toBeCloseTo(0, 10);
    expect(coeffs[5]).toBeCloseTo(0, 10);
    expect(coeffs[6]).toBeCloseTo(1 / 180, 10);

    const s15 = evaluatePartialSum(coeffs, -2.5);
    const reference = evaluateRK4('airy', 'even', -2.5);
    expect(s15).toBeCloseTo(reference, 3);

    const coeffs18 = computeSeriesCoefficients('airy', 'even', 18);
    expect(evaluatePartialSum(coeffs18, -2.5)).toBeCloseTo(reference, 5);

    // Airy oscillates for x < 0 (crosses zero) and grows for x > 0
    expect(evaluateRK4('airy', 'even', 2.0)).toBeGreaterThan(2.0);
  });

  test('increasing degree N extends the agreement horizon monotonically', () => {
    const c4 = computeSeriesCoefficients('harmonic', 'even', 4);
    const c10 = computeSeriesCoefficients('harmonic', 'even', 10);
    const c16 = computeSeriesCoefficients('harmonic', 'even', 16);

    const h4 = estimateAgreementHorizon(c4, 'harmonic', 'even', 0.05);
    const h10 = estimateAgreementHorizon(c10, 'harmonic', 'even', 0.05);
    const h16 = estimateAgreementHorizon(c16, 'harmonic', 'even', 0.05);

    expect(h10).toBeGreaterThan(h4);
    expect(h16).toBeGreaterThan(h10);
  });

  test('extractFirstNonZeroCoeffs filters zero coefficients cleanly', () => {
    const coeffs = computeSeriesCoefficients('airy', 'even', 12);
    const list = extractFirstNonZeroCoeffs(coeffs, 5);
    expect(list.map((item) => item.index)).toEqual([0, 3, 6, 9, 12]);
  });
});

import { analyticReference, referenceAt, SAMPLE_STEP } from './math';
test('only elementary references bypass RK4', () => {
  expect(analyticReference('airy', 'even')).toBeNull();
  expect(analyticReference('gaussian', 'odd')).toBeNull();
  expect(referenceAt('gaussian', 'even', 5)).toBe(Math.exp(-25));
  expect(referenceAt('harmonic', 'odd', 4)).toBe(Math.sin(4));
  expect(referenceAt('harmonic', 'even', 4)).toBe(Math.cos(4));
  expect(referenceAt('airy', 'odd', 3)).toBe(evaluateRK4('airy', 'odd', 3));
});
test('band ends immediately before the first sampled miss on either side', () => {
  const a = computeSeriesCoefficients('airy', 'even', 9);
  const r = estimateAgreementHorizon(a, 'airy', 'even');
  const error = (x: number) => Math.abs(evaluatePartialSum(a, x) - referenceAt('airy', 'even', x));
  expect(Math.max(error(r), error(-r))).toBeLessThanOrEqual(0.05);
  expect(Math.max(error(r + SAMPLE_STEP), error(-r - SAMPLE_STEP))).toBeGreaterThan(0.05);
  expect(
    extractFirstNonZeroCoeffs(computeSeriesCoefficients('harmonic', 'even', 18), 19).at(-1)?.index,
  ).toBe(18);
});
