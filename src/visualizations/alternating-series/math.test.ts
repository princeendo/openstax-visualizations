import { describe, expect, test } from 'bun:test';
import {
  ALTERNATING_PRESETS,
  computeAlternatingSteps,
  evaluateAlternatingMagnitude,
  getAlternatingPreset,
} from './math';

describe('alternating-series math', () => {
  test('term magnitudes b_n are positive and strictly decreasing for all presets', () => {
    for (const preset of ALTERNATING_PRESETS) {
      for (let n = 1; n <= 20; n += 1) {
        const curr = evaluateAlternatingMagnitude(preset.id, n);
        const next = evaluateAlternatingMagnitude(preset.id, n + 1);
        expect(curr).toBeGreaterThan(0);
        expect(next).toBeLessThan(curr);
      }
    }
  });

  test('Alternating Series Estimation Theorem holds at every step k', () => {
    for (const preset of ALTERNATING_PRESETS) {
      const steps = computeAlternatingSteps(preset.id, 18);
      expect(steps).toHaveLength(18);

      for (const step of steps) {
        expect(step.absError).toBeLessThanOrEqual(step.nextBk + 1e-12);
        expect(preset.trueSum).toBeGreaterThanOrEqual(step.intervalMin - 1e-12);
        expect(preset.trueSum).toBeLessThanOrEqual(step.intervalMax + 1e-12);
      }
    }
  });

  test('odd partial sums decrease monotonically and even partial sums increase monotonically', () => {
    for (const preset of ALTERNATING_PRESETS) {
      const steps = computeAlternatingSteps(preset.id, 18);
      const odds = steps.filter((s) => s.isOdd);
      const evens = steps.filter((s) => !s.isOdd);

      for (let i = 1; i < odds.length; i += 1) {
        expect(odds[i].partialSum).toBeLessThan(odds[i - 1].partialSum);
        expect(odds[i].partialSum).toBeGreaterThan(preset.trueSum);
      }
      for (let i = 1; i < evens.length; i += 1) {
        expect(evens[i].partialSum).toBeGreaterThan(evens[i - 1].partialSum);
        expect(evens[i].partialSum).toBeLessThan(preset.trueSum);
      }
    }
  });

  test('alt-p2 converges much faster than alt-harmonic by k = 18', () => {
    const harmonic = computeAlternatingSteps('alt-harmonic', 18);
    const p2 = computeAlternatingSteps('alt-p2', 18);
    expect(p2[17].absError).toBeLessThan(0.003);
    expect(p2[17].absError).toBeLessThan(harmonic[17].absError);
  });

  test('exact initial partial sums for known series', () => {
    const leibniz = computeAlternatingSteps('leibniz', 4);
    expect(leibniz[0].partialSum).toBeCloseTo(1, 10);
    expect(leibniz[1].partialSum).toBeCloseTo(1 - 1 / 3, 10);
    expect(leibniz[2].partialSum).toBeCloseTo(1 - 1 / 3 + 1 / 5, 10);
    expect(getAlternatingPreset('leibniz').trueSum).toBeCloseTo(Math.PI / 4, 12);
  });
});

test('the first guaranteed row can come after the first accurate sum', () => {
  const rows = computeAlternatingSteps('alt-harmonic', 20);
  expect(rows[7].absError).toBeLessThan(0.1);
  expect(rows[7].nextBk).toBeGreaterThan(0.1);
  expect(rows[8].nextBk).toBe(0.1);
  for (const preset of ALTERNATING_PRESETS) {
    const steps = computeAlternatingSteps(preset.id, 20);
    for (const tolerance of [0.2, 0.1, 0.05]) {
      const fit = steps.find((row) => row.nextBk <= tolerance)!;
      expect(fit.absError).toBeLessThan(tolerance);
      expect(fit.intervalMax - fit.intervalMin).toBeCloseTo(fit.nextBk, 12);
    }
  }
});
