import { describe, expect, test } from 'bun:test';
import {
  ANCHOR_X,
  evaluateLimitFunction,
  getLimitSummary,
  sampleLimitBranches,
} from './math';

describe('limit-explorer math', () => {
  test('removable hole evaluates x + 1 off-anchor and dotY at x = 1', () => {
    expect(evaluateLimitFunction('hole', 0.99, 3.5)).toBeCloseTo(1.99, 8);
    expect(evaluateLimitFunction('hole', 1.01, 3.5)).toBeCloseTo(2.01, 8);
    expect(evaluateLimitFunction('hole', ANCHOR_X, 3.5)).toBe(3.5);

    const summaryAway = getLimitSummary('hole', 3.5);
    expect(summaryAway.limitExists).toBe(true);
    expect(summaryAway.limitValue).toBe(2);
    expect(summaryAway.isContinuousAtAnchor).toBe(false);

    const summaryPlugged = getLimitSummary('hole', 2);
    expect(summaryPlugged.isContinuousAtAnchor).toBe(true);
  });

  test('jump discontinuity has distinct one-sided limits and no two-sided limit', () => {
    expect(evaluateLimitFunction('jump', 0.999, 2.0)).toBeCloseTo(0.8 * 0.999 + 0.5, 6);
    expect(evaluateLimitFunction('jump', 1.001, 2.0)).toBeCloseTo(0.4 * 1.001 + 2.4, 6);
    expect(evaluateLimitFunction('jump', ANCHOR_X, 4.0)).toBe(4.0);

    const summary = getLimitSummary('jump', 2.0);
    expect(summary.leftLimit).toBeCloseTo(1.3, 6);
    expect(summary.rightLimit).toBeCloseTo(2.8, 6);
    expect(summary.limitExists).toBe(false);
    expect(summary.limitValue).toBeNull();
    expect(summary.openCircles).toEqual([1.3, 2.8]);
  });

  test('vertical asymptote diverges negatively on left and positively on right', () => {
    expect(evaluateLimitFunction('asymptote', ANCHOR_X)).toBeNull();
    expect(evaluateLimitFunction('asymptote', 0.99)!).toBeLessThan(-50);
    expect(evaluateLimitFunction('asymptote', 1.01)!).toBeGreaterThan(50);

    const summary = getLimitSummary('asymptote', 2);
    expect(summary.leftLimit).toBe('-inf');
    expect(summary.rightLimit).toBe('+inf');
    expect(summary.limitExists).toBe(false);
  });

  test('continuous comparison preset matches value and limit at x = 1', () => {
    expect(evaluateLimitFunction('oscillate', ANCHOR_X, 99)).toBeCloseTo(2, 8);
    const summary = getLimitSummary('oscillate', 99);
    expect(summary.limitExists).toBe(true);
    expect(summary.limitValue).toBe(2);
    expect(summary.isContinuousAtAnchor).toBe(true);
    expect(summary.hasDraggableDot).toBe(false);
  });

  test('branch sampling keeps left and right sides strictly separated across x = 1', () => {
    const { leftPoints, rightPoints } = sampleLimitBranches('asymptote');
    expect(leftPoints.length).toBeGreaterThan(20);
    expect(rightPoints.length).toBeGreaterThan(20);
    expect(leftPoints.every((p) => p.x < ANCHOR_X && Number.isFinite(p.y))).toBe(true);
    expect(rightPoints.every((p) => p.x > ANCHOR_X && Number.isFinite(p.y))).toBe(true);
  });
});
