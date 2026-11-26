import { describe, expect, test } from 'bun:test';
import {
  BASE_MAX,
  BASE_MIN,
  EXP_LOG_VIEWPORT,
  evaluateExp,
  evaluateLog,
  isNaturalBase,
  sampleExpPoints,
  sampleLogPoints,
  sanitizeBase,
  tangentSlopeAtZero,
} from './math';

describe('exp-log-duality math', () => {
  test('satisfies inverse identity log_b(b^x) = x and b^(log_b x) = x', () => {
    for (const b of [0.35, 0.75, 1.8, Math.E, 3.6]) {
      for (const x of [-1.8, 0, 0.9, 2.1]) {
        const y = evaluateExp(b, x)!;
        expect(y).toBeGreaterThan(0);
        expect(evaluateLog(b, y)!).toBeCloseTo(x, 9);
      }
      for (const x of [0.15, 1, 2.7, 4.5]) {
        const y = evaluateLog(b, x)!;
        expect(evaluateExp(b, y)!).toBeCloseTo(x, 9);
      }
    }
  });

  test('rejects non-positive inputs for log_b(x) and degenerate base b = 1', () => {
    expect(evaluateLog(2, 0)).toBeNull();
    expect(evaluateLog(2, -1.5)).toBeNull();
    expect(evaluateLog(1, 3)).toBeNull();
  });

  test('tangent slope at (0, 1) equals ln(b), hitting 1.000 at b = e', () => {
    expect(tangentSlopeAtZero(Math.E)!).toBeCloseTo(1, 10);
    expect(isNaturalBase(Math.E)).toBe(true);
    expect(tangentSlopeAtZero(2)!).toBeCloseTo(Math.LN2, 10);
    expect(tangentSlopeAtZero(0.5)!).toBeLessThan(0);
    expect(isNaturalBase(2.5)).toBe(false);
  });

  test('sanitizeBase clamps bounds and skips cleanly past b = 1', () => {
    expect(sanitizeBase(0.1)).toBe(BASE_MIN);
    expect(sanitizeBase(9.0)).toBe(BASE_MAX);
    expect(sanitizeBase(0.98, 0.94)).toBeCloseTo(1.05, 8);
    expect(sanitizeBase(1.02, 1.08)).toBeCloseTo(0.95, 8);
    expect(sanitizeBase(1.0)).toBeCloseTo(1.05, 8);
  });

  test('viewport preserves 1:1 aspect ratio and covers [-3.8, 5.2] x [-3.2, 4.2]', () => {
    expect(EXP_LOG_VIEWPORT.xMin).toBeLessThanOrEqual(-3.8);
    expect(EXP_LOG_VIEWPORT.xMax).toBeGreaterThanOrEqual(5.2);
    expect(EXP_LOG_VIEWPORT.yMin).toBe(-3.2);
    expect(EXP_LOG_VIEWPORT.yMax).toBe(4.2);

    const pxX = 800 / (EXP_LOG_VIEWPORT.xMax - EXP_LOG_VIEWPORT.xMin);
    const pxY = 550 / (EXP_LOG_VIEWPORT.yMax - EXP_LOG_VIEWPORT.yMin);
    expect(pxX).toBeCloseTo(pxY, 8);
  });

  test('sampling produces strictly positive y for b^x and strictly positive x for log_b(x)', () => {
    const expPts = sampleExpPoints(2.2, -3, 3, 60);
    expect(expPts.every((p) => p.y > 0)).toBe(true);

    const logPts = sampleLogPoints(2.2, 5, -3, 4, 60);
    expect(logPts.length).toBeGreaterThan(10);
    expect(logPts.every((p) => p.x > 0)).toBe(true);
  });
});
