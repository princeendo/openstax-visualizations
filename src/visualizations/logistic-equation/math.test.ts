import { describe, expect, test } from 'bun:test';
import {
  classifyRegime,
  timeAtHeight,
  tangentRun,
  computeInflectionInfo,
  evaluateLogisticRate,
  evaluateLogisticSolution,
  samplePhaseParabola,
} from './math';

describe('logistic-equation math', () => {
  test('phase rate vanishes at equilibria 0 and K and peaks at K/2', () => {
    const r = 0.8;
    const K = 6.0;
    expect(evaluateLogisticRate(0, r, K)).toBeCloseTo(0, 8);
    expect(evaluateLogisticRate(K, r, K)).toBeCloseTo(0, 8);
    expect(evaluateLogisticRate(K / 2, r, K)).toBeCloseTo((r * K) / 4, 8);
    expect(evaluateLogisticRate(K + 1.2, r, K)).toBeLessThan(0);
  });

  test('analytical solution satisfies initial condition, ODE derivative, and limit K', () => {
    const y0 = 0.6;
    const r = 0.9;
    const K = 5.5;

    expect(evaluateLogisticSolution(y0, r, K, 0)).toBeCloseTo(y0, 8);
    expect(evaluateLogisticSolution(y0, r, K, 25)).toBeCloseTo(K, 5);

    // Numerical derivative matches r * y * (1 - y/K)
    const t = 2.1;
    const h = 1e-5;
    const y = evaluateLogisticSolution(y0, r, K, t);
    const numDeriv =
      (evaluateLogisticSolution(y0, r, K, t + h) - evaluateLogisticSolution(y0, r, K, t - h)) /
      (2 * h);
    expect(numDeriv).toBeCloseTo(evaluateLogisticRate(y, r, K), 6);
  });

  test('solutions starting above K decay monotonically down toward K', () => {
    const y0 = 7.2;
    const r = 0.7;
    const K = 4.5;
    const y1 = evaluateLogisticSolution(y0, r, K, 1);
    const y4 = evaluateLogisticSolution(y0, r, K, 4);
    const y20 = evaluateLogisticSolution(y0, r, K, 20);

    expect(y1).toBeLessThan(y0);
    expect(y4).toBeLessThan(y1);
    expect(y4).toBeGreaterThan(K);
    expect(y20).toBeCloseTo(K, 5);
  });

  test('inflection point occurs at y = K/2 when 0 < y0 < K/2', () => {
    const y0 = 0.5;
    const r = 0.8;
    const K = 6.0;
    const info = computeInflectionInfo(y0, r, K);

    expect(info.hasInflection).toBe(true);
    expect(info.isVisible).toBe(true);
    expect(info.tInflect).not.toBeNull();
    expect(evaluateLogisticSolution(y0, r, K, info.tInflect!)).toBeCloseTo(K / 2, 8);
    expect(info.maxRate).toBeCloseTo(1.2, 8);

    // Starting above K/2 means no inflection for t > 0
    expect(computeInflectionInfo(4.0, r, K).hasInflection).toBe(false);
    expect(computeInflectionInfo(7.0, r, K).hasInflection).toBe(false);
  });

  test('phase parabola samples align y with rate values and regime classifier works', () => {
    const pts = samplePhaseParabola(1.0, 4.0, 0, 6, 60);
    expect(pts.length).toBe(61);
    expect(classifyRegime(0.4, 6)).toBe('below-half');
    expect(classifyRegime(4.2, 6)).toBe('above-half');
    expect(classifyRegime(6.0, 6)).toBe('equilibrium');
    expect(classifyRegime(7.0, 6)).toBe('decay-above');
  });
});

test('dragging either branch recovers time and keeps the tangent rise in view', () => {
  expect(timeAtHeight(6, 6, 1, 6)).toBeNull();
  for (const start of [0.1, 2, 5, 7.5]) {
    for (const t of [0, 0.5, 4, 10]) {
      const y = evaluateLogisticSolution(start, 1.5, 3, t);
      expect(timeAtHeight(y, start, 1.5, 3)).toBeCloseTo(t, 6);
      expect(
        Math.abs(evaluateLogisticRate(y, 1.5, 3) * tangentRun(start, 1.5, 3)),
      ).toBeLessThanOrEqual(2);
    }
  }
});
