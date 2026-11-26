import { describe, expect, test } from 'bun:test';
import {
  IVT_BREAK_X,
  IVT_HOLE_DOT_Y,
  IVT_HOLE_Y,
  analyzeIvt,
  evaluateIvtFunction,
  findCrossings,
} from './math';

describe('continuity-ivt math', () => {
  test('continuous cubic finds 1 crossing or 3 crossings accurately', () => {
    const three = analyzeIvt('continuous', -2.0, 2.0, 1.2);
    expect(three.isContinuousOnInterval).toBe(true);
    expect(three.lBetweenEndpoints).toBe(true);
    expect(three.ivtGuaranteed).toBe(true);
    expect(three.crossings.length).toBe(3);

    const expectedRoot = Math.sqrt(1.1 / 0.35);
    expect(three.crossings[0]).toBeCloseTo(-expectedRoot, 4);
    expect(three.crossings[1]).toBeCloseTo(0, 4);
    expect(three.crossings[2]).toBeCloseTo(expectedRoot, 4);

    for (const c of three.crossings) {
      expect(evaluateIvtFunction('continuous', c)).toBeCloseTo(1.2, 5);
    }
  });

  test('jump discontinuity triggers IVT violation inside the jump gap', () => {
    const analysis = analyzeIvt('jump-break', -1.5, 2.5, 1.6);
    expect(analysis.isContinuousOnInterval).toBe(false);
    expect(analysis.lBetweenEndpoints).toBe(true);
    expect(analysis.crossings).toEqual([]);
    expect(analysis.ivtViolation).toBe(true);
  });

  test('jump discontinuity still satisfies IVT if interval excludes x = 0.8', () => {
    const analysis = analyzeIvt('jump-break', -2.0, 0.2, 0.0);
    expect(analysis.isContinuousOnInterval).toBe(true);
    expect(analysis.lBetweenEndpoints).toBe(true);
    expect(analysis.crossings.length).toBe(1);
    expect(analysis.ivtViolation).toBe(false);
  });

  test('removable hole lets L = 1.48 pass through with zero crossings', () => {
    const analysis = analyzeIvt('hole-break', -1.5, 2.5, IVT_HOLE_Y);
    expect(analysis.isContinuousOnInterval).toBe(false);
    expect(analysis.lBetweenEndpoints).toBe(true);
    expect(analysis.crossings).toEqual([]);
    expect(analysis.ivtViolation).toBe(true);

    // At L equal to the displaced dot height, x = 0.8 is a valid hit
    const dotCrossings = findCrossings('hole-break', -1.5, 2.5, IVT_HOLE_DOT_Y);
    expect(dotCrossings.length).toBe(1);
    expect(dotCrossings[0]).toBeCloseTo(IVT_BREAK_X, 5);
  });
});
