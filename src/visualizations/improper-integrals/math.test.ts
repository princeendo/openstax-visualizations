import { describe, expect, test } from 'bun:test';
import {
  computeImproperSummary,
  evaluatePowerLaw,
  evaluateType1Partial,
  evaluateType2Partial,
} from './math';

describe('improper-integrals math', () => {
  test('Type I converges iff p > 1 and matches 1/(p - 1) limit', () => {
    const p2 = computeImproperSummary('type1', 2.0, 10);
    expect(p2.converges).toBe(true);
    expect(p2.limitValue).toBeCloseTo(1, 10);
    expect(p2.partialIntegral).toBeCloseTo(0.9, 10);
    expect(p2.remainingTail!).toBeCloseTo(0.1, 10);

    const pHalf = computeImproperSummary('type1', 0.5, 16);
    expect(pHalf.converges).toBe(false);
    expect(pHalf.limitValue).toBeNull();
    // integral_1^16 x^{-0.5} dx = 2*(sqrt(16) - 1) = 6
    expect(pHalf.partialIntegral).toBeCloseTo(6, 10);
  });

  test('Type II flips convergence: converges iff p < 1 and diverges for p >= 1', () => {
    const pHalf = computeImproperSummary('type2', 0.5, 0.04);
    expect(pHalf.converges).toBe(true);
    expect(pHalf.limitValue).toBeCloseTo(2, 10);
    // integral_0.04^1 x^{-0.5} dx = 2*(1 - 0.2) = 1.6
    expect(pHalf.partialIntegral).toBeCloseTo(1.6, 10);

    const p2 = computeImproperSummary('type2', 2.0, 0.05);
    expect(p2.converges).toBe(false);
    expect(p2.limitValue).toBeNull();
    // integral_0.05^1 x^{-2} dx = 1/0.05 - 1 = 19
    expect(p2.partialIntegral).toBeCloseTo(19, 10);
  });

  test('p = 1 knife-edge diverges logarithmically in both modes and is numerically smooth', () => {
    const t1 = computeImproperSummary('type1', 1.0, 10);
    expect(t1.converges).toBe(false);
    expect(t1.isKnifeEdge).toBe(true);
    expect(t1.partialIntegral).toBeCloseTo(Math.log(10), 10);

    const t2 = computeImproperSummary('type2', 1.0, 0.1);
    expect(t2.converges).toBe(false);
    expect(t2.isKnifeEdge).toBe(true);
    expect(t2.partialIntegral).toBeCloseTo(Math.log(10), 10);

    // Near p = 1 should stay continuous without catastrophic cancellation
    expect(evaluateType1Partial(1 + 1e-8, 10)).toBeCloseTo(Math.log(10), 6);
    expect(evaluateType2Partial(1 - 1e-8, 0.1)).toBeCloseTo(Math.log(10), 6);
  });

  test('evaluatePowerLaw returns null at or left of 0', () => {
    expect(evaluatePowerLaw(1.5, 0)).toBeNull();
    expect(evaluatePowerLaw(1.5, -0.5)).toBeNull();
    expect(evaluatePowerLaw(2, 0.5)).toBeCloseTo(4, 10);
  });
});
