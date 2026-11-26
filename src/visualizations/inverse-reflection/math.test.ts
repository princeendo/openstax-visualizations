import { describe, expect, test } from 'bun:test';
import {
  INVERSE_VIEWPORT,
  clampAnchorX,
  evaluateFunction,
  evaluateInverseBranches,
  horizontalLineIntersections,
  isInverseAFunction,
  sampleFunctionPoints,
  sampleReflectedBranches,
} from './math';

describe('inverse-reflection math', () => {
  test('cubic preset satisfies f(f⁻¹(x)) = x across domain', () => {
    for (const target of [-3, -1.2, 0, 0.75, 2.5]) {
      const inv = evaluateInverseBranches('cubic', target, false);
      expect(inv.length).toBe(1);
      const roundTrip = evaluateFunction('cubic', inv[0], false);
      expect(roundTrip!).toBeCloseTo(target, 9);
    }
  });

  test('quadratic preset switches between 2 branches and 1 function under domain restriction', () => {
    expect(isInverseAFunction('quadratic', false)).toBe(false);
    expect(isInverseAFunction('quadratic', true)).toBe(true);

    // Unrestricted: y = 1.25 has two x solutions (±1.5)
    const twoHits = horizontalLineIntersections('quadratic', 1.25, false);
    expect(twoHits.length).toBe(2);
    expect(twoHits[0]).toBeCloseTo(1.5, 8);
    expect(twoHits[1]).toBeCloseTo(-1.5, 8);

    // Restricted x >= 0: y = 1.25 has exactly one solution (+1.5)
    const oneHit = horizontalLineIntersections('quadratic', 1.25, true);
    expect(oneHit.length).toBe(1);
    expect(oneHit[0]).toBeCloseTo(1.5, 8);

    // Below vertex y = -1 has no intersections
    expect(horizontalLineIntersections('quadratic', -1.5, false)).toEqual([]);
  });

  test('sqrt preset enforces f domain x >= -2 and f⁻¹ domain x >= 0', () => {
    expect(evaluateFunction('sqrt', -2.5)).toBeNull();
    expect(evaluateFunction('sqrt', -2)).toBeCloseTo(0, 10);
    expect(evaluateFunction('sqrt', 2)).toBeCloseTo(2, 10);

    expect(evaluateInverseBranches('sqrt', -0.2)).toEqual([]);
    const inv = evaluateInverseBranches('sqrt', 1.5);
    expect(inv.length).toBe(1);
    expect(inv[0]).toBeCloseTo(0.25, 10);
    expect(evaluateFunction('sqrt', inv[0])!).toBeCloseTo(1.5, 10);
  });

  test('viewport preserves exact 1:1 world-to-pixel aspect ratio for 45° mirror y = x', () => {
    const pxPerUnitX = 800 / (INVERSE_VIEWPORT.xMax - INVERSE_VIEWPORT.xMin);
    const pxPerUnitY = 550 / (INVERSE_VIEWPORT.yMax - INVERSE_VIEWPORT.yMin);
    expect(pxPerUnitX).toBeCloseTo(pxPerUnitY, 8);
  });

  test('sampling and clamping respect domain boundaries', () => {
    expect(clampAnchorX('quadratic', -1.5, true)).toBe(0);
    expect(clampAnchorX('sqrt', -3.0, false)).toBe(-2);

    const restrictedPts = sampleFunctionPoints('quadratic', -4, 4, true, 50);
    expect(restrictedPts[0].x).toBe(0);
    expect(restrictedPts[0].y).toBe(-1);

    const twoBranches = sampleReflectedBranches('quadratic', -4, 4, false, 40);
    expect(twoBranches.length).toBe(2);
    expect(twoBranches[0][0]).toEqual({ x: -1, y: 0 });
    expect(twoBranches[1][0]).toEqual({ x: -1, y: 0 });
  });
});
