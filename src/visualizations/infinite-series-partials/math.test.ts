import { describe, expect, test } from 'bun:test';
import {
  SERIES_MAX_N,
  computeSeriesSummary,
  seriesSteps,
  evaluateSeriesTerm,
  getSeriesLimit,
} from './math';

describe('infinite-series-partials math', () => {
  test('geometric series with r = 0.5 halves remaining gap at every step toward 2', () => {
    const s1 = computeSeriesSummary('geometric', 1, 0.5);
    const s2 = computeSeriesSummary('geometric', 2, 0.5);
    const s3 = computeSeriesSummary('geometric', 3, 0.5);
    const s24 = computeSeriesSummary('geometric', 24, 0.5);

    expect(s1.converges).toBe(true);
    expect(s1.limitSum).toBeCloseTo(2, 10);
    expect(s1.currentTerm).toBeCloseTo(1, 10);
    expect(s1.remainingGap).toBeCloseTo(1, 10);
    expect(s2.remainingGap).toBeCloseTo(0.5, 10);
    expect(s3.remainingGap).toBeCloseTo(0.25, 10);
    expect(s24.currentPartialSum).toBeCloseTo(2 - Math.pow(0.5, 23), 10);
  });

  test('geometric series with negative r oscillates around 1/(1-r)', () => {
    const summary = computeSeriesSummary('geometric', 6, -0.6);
    expect(summary.converges).toBe(true);
    expect(summary.limitSum).toBeCloseTo(1 / 1.6, 10);
    expect(summary.terms[0].partialSum).toBeGreaterThan(summary.limitSum!);
    expect(summary.terms[1].partialSum).toBeLessThan(summary.limitSum!);
    expect(summary.terms[2].partialSum).toBeGreaterThan(summary.limitSum!);
  });

  test('geometric series diverges when |r| >= 1', () => {
    expect(getSeriesLimit('geometric', 1)).toBeNull();
    expect(getSeriesLimit('geometric', 1.15)).toBeNull();

    const unit = computeSeriesSummary('geometric', 10, 1);
    expect(unit.converges).toBe(false);
    expect(unit.limitSum).toBeNull();
    expect(unit.remainingGap).toBeNull();
    expect(unit.currentPartialSum).toBeCloseTo(10, 10);

    const growing = computeSeriesSummary('geometric', 8, 1.15);
    expect(growing.converges).toBe(false);
    expect(growing.currentTerm).toBeGreaterThan(2);
  });

  test('telescoping series partial sum equals 1 - 1/(N+1) and approaches 1', () => {
    for (let n = 1; n <= SERIES_MAX_N; n += 1) {
      const summary = computeSeriesSummary('telescoping', n);
      expect(summary.converges).toBe(true);
      expect(summary.limitSum).toBe(1);
      expect(summary.currentPartialSum).toBeCloseTo(1 - 1 / (n + 1), 10);
      expect(summary.remainingGap).toBeCloseTo(1 / (n + 1), 10);
    }
    expect(evaluateSeriesTerm('telescoping', 4)).toBeCloseTo(1 / 4 - 1 / 5, 10);
  });

  test('harmonic series terms approach 0 yet partial sums exceed dyadic lower bounds', () => {
    const s16 = computeSeriesSummary('harmonic', 16);
    expect(s16.converges).toBe(false);
    expect(s16.limitSum).toBeNull();
    expect(s16.currentTerm).toBeCloseTo(1 / 16, 10);
    // Oresme grouping: H_{2^4} > 1 + 4 * 0.5 = 3
    expect(s16.currentPartialSum).toBeGreaterThan(3);

    const s24 = computeSeriesSummary('harmonic', 24);
    expect(s24.currentPartialSum).toBeGreaterThan(s16.currentPartialSum);
  });

  test('each harmonic block stacks onto the previous sum with a half-unit floor', () => {
    const blocks = seriesSteps('harmonic', 0.5);
    for (const block of blocks.slice(1)) {
      expect(block.parts.length / block.n).toBe(0.5);
      expect(block.rise).toBeGreaterThanOrEqual(0.5);
      expect(block.parts.reduce((sum, p) => sum + p.term, block.previous)).toBeCloseTo(
        block.total,
        10,
      );
    }
    expect(blocks.at(-1)?.n).toBe(32);
  });
});
