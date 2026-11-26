import { describe, expect, test } from 'bun:test';
import {
  computeArcLengthSummary,
  computeExactArcLength,
  evaluateArcFunction,
} from './math';

describe('arc-length-polygonal math', () => {
  test('semicircle exact arc length on [-2, 2] equals 2*pi', () => {
    const exact = computeExactArcLength('semicircle', -2, 2);
    expect(exact).toBeCloseTo(2 * Math.PI, 8);
  });

  test('catenary exact arc length on [-1.8, 1.8] equals 2 * sinh(1.8)', () => {
    const exact = computeExactArcLength('catenary', -1.8, 1.8);
    expect(exact).toBeCloseTo(2 * Math.sinh(1.8), 8);
  });

  test('polygonal chord sum strictly underestimates smooth curve and converges monotonically', () => {
    for (const preset of ['sine', 'parabola', 'semicircle', 'catenary'] as const) {
      const a = preset === 'semicircle' ? -2 : -1.8;
      const b = preset === 'semicircle' ? 2 : 1.8;
      const s2 = computeArcLengthSummary(preset, a, b, 2);
      const s8 = computeArcLengthSummary(preset, a, b, 8);
      const s32 = computeArcLengthSummary(preset, a, b, 32);

      expect(s2.polygonalLength).toBeLessThanOrEqual(s8.polygonalLength + 1e-12);
      expect(s8.polygonalLength).toBeLessThanOrEqual(s32.polygonalLength + 1e-12);
      expect(s32.polygonalLength).toBeLessThanOrEqual(s32.exactLength + 1e-9);
      expect(s32.error).toBeLessThan(s2.error);
    }
  });

  test('each chord segment satisfies Pythagorean ds = hypot(dx, dy) and cumulative lengths sum cleanly', () => {
    const summary = computeArcLengthSummary('parabola', -2.2, 2.2, 10);
    expect(summary.segments).toHaveLength(10);
    let prevEnd = 0;
    for (const seg of summary.segments) {
      expect(seg.ds).toBeCloseTo(Math.hypot(seg.dx, seg.dy), 10);
      expect(seg.cumulativeStart).toBeCloseTo(prevEnd, 10);
      expect(seg.cumulativeEnd - seg.cumulativeStart).toBeCloseTo(seg.ds, 10);
      prevEnd = seg.cumulativeEnd;
    }
    expect(prevEnd).toBeCloseTo(summary.polygonalLength, 10);
  });

  test('semicircle endpoints evaluate cleanly without NaN', () => {
    expect(evaluateArcFunction('semicircle', -2)).toBe(0);
    expect(evaluateArcFunction('semicircle', 2)).toBe(0);
    const s = computeArcLengthSummary('semicircle', -2, 2, 24);
    expect(Number.isFinite(s.exactLength)).toBe(true);
    expect(Number.isFinite(s.polygonalLength)).toBe(true);
    expect(s.error).toBeGreaterThan(0);
    expect(s.error).toBeLessThan(0.02);
  });
});
