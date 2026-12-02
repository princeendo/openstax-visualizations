import { describe, expect, test } from 'bun:test';
import {
  COMPARISON_MAX_N,
  computeComparisonSummary,
  computeComparisonViewport,
  evaluateComparisonPair,
} from './math';

describe('comparison-tests math', () => {
  test('direct-converge satisfies 0 < a_n <= b_n everywhere and ratio -> 1', () => {
    const summary = computeComparisonSummary('direct-converge', 20);
    expect(summary.meta.directConclusion).toBe('converges');
    for (const row of summary.rows) {
      expect(row.a).toBeGreaterThan(0);
      expect(row.a).toBeLessThan(row.b);
      expect(row.ratio).toBeLessThan(1);
    }
    expect(summary.partialSumA).toBeLessThan(summary.partialSumB);
    expect(summary.rows[COMPARISON_MAX_N - 1].ratio).toBeCloseTo(400 / 402, 8);
  });

  test('direct-diverge satisfies a_n >= b_n > 0 everywhere and ratio -> 1', () => {
    const summary = computeComparisonSummary('direct-diverge', 15);
    expect(summary.meta.directConclusion).toBe('diverges');
    expect(summary.meta.benchmarkConverges).toBe(false);
    for (const row of summary.rows) {
      expect(row.b).toBeGreaterThan(0);
      expect(row.a).toBeGreaterThan(row.b);
      expect(row.ratio).toBeGreaterThan(1);
    }
    expect(summary.partialSumA).toBeGreaterThan(summary.partialSumB);
    const far = evaluateComparisonPair('direct-diverge', 10000);
    expect(far.ratio).toBeCloseTo(1, 2);
  });

  test('lct-rescue has a_n > b_n (inconclusive directly) yet ratio approaches 1', () => {
    const summary = computeComparisonSummary('lct-rescue', 10);
    expect(summary.meta.benchmarkConverges).toBe(true);
    expect(summary.meta.directConclusion).toBe('inconclusive');
    expect(summary.meta.lctConclusion).toBe('converges');

    for (const row of summary.rows) {
      expect(row.a).toBeGreaterThan(row.b);
      expect(row.ratio).toBeCloseTo(row.index / (row.index - 0.5), 10);
    }
    expect(summary.rows[0].ratio).toBeCloseTo(2, 10);
    expect(summary.rows[19].ratio).toBeCloseTo(20 / 19.5, 10);
  });

  test('tail zoom reduces yMax to magnify n >= 3 differences', () => {
    const summary = computeComparisonSummary('lct-rescue', 10);
    const fullVp = computeComparisonViewport(summary, 'terms-inset', false);
    const tailVp = computeComparisonViewport(summary, 'terms-inset', true);
    expect(fullVp.yMax).toBeGreaterThan(2);
    expect(tailVp.yMax).toBeLessThan(0.2);
    expect(tailVp.xMin).toBeGreaterThan(2);

    const ratioVp = computeComparisonViewport(summary, 'ratio-full', false);
    expect(ratioVp.yMax).toBeCloseTo(2.25, 6);
  });
});
