import { describe, expect, test } from 'bun:test';
import {
  buildLiftedPath3D,
  onCircle,
  diskBound,
  computePathLimit,
  evaluateApproachPoint,
  evaluateLimitSurface,
  getLimitPreset,
  LIMIT_PRESETS,
  paramFromDiskCoords,
  sampleApproachBranches,
  sampleLimitPolarMesh,
} from './math';

describe('multivariable-limits-paths math', () => {
  test('origin is undefined (NaN) for all presets', () => {
    expect(LIMIT_PRESETS.length).toBe(3);
    for (const preset of LIMIT_PRESETS) {
      expect(Number.isNaN(evaluateLimitSurface(preset.id, 0, 0))).toBe(true);
      expect(getLimitPreset(preset.id).id).toBe(preset.id);
    }
  });

  test('xy/(x^2+y^2) is constant m/(1+m^2) along rays y = mx and 0 along parabolas', () => {
    for (const m of [-2, -1, 0, 0.5, 1, 2]) {
      const expected = m / (1 + m * m);
      expect(computePathLimit('xy-over-r2', 'ray', m)).toBeCloseTo(expected, 8);
      const pt = evaluateApproachPoint('ray', m, 0.25);
      expect(evaluateLimitSurface('xy-over-r2', pt.x, pt.y)).toBeCloseTo(expected, 8);
    }
    expect(computePathLimit('xy-over-r2', 'parabola', 1)).toBe(0);
    const nearOrigin = evaluateApproachPoint('parabola', 1, 0.001);
    expect(Math.abs(evaluateLimitSurface('xy-over-r2', nearOrigin.x, nearOrigin.y))).toBeLessThan(
      0.002,
    );
  });

  test('x^2 y/(x^4+y^2) is 0 along every straight ray yet k/(1+k^2) along parabola y = kx^2', () => {
    for (const m of [-3, -1, 0, 1, 2.5]) {
      expect(computePathLimit('x2y-over-x4y2', 'ray', m)).toBe(0);
      const pt = evaluateApproachPoint('ray', m, 0.0005);
      expect(Math.abs(evaluateLimitSurface('x2y-over-x4y2', pt.x, pt.y))).toBeLessThan(0.01);
    }

    for (const k of [-1, 0.5, 1, 2]) {
      const expected = k / (1 + k * k);
      expect(computePathLimit('x2y-over-x4y2', 'parabola', k)).toBeCloseTo(expected, 8);
      const pt = evaluateApproachPoint('parabola', k, 0.05);
      expect(evaluateLimitSurface('x2y-over-x4y2', pt.x, pt.y)).toBeCloseTo(expected, 8);
    }
  });

  test('3x^2 y/(x^2+y^2) approaches 0 along all rays and parabolas', () => {
    for (const p of [-2, -1, 0, 1, 2]) {
      expect(computePathLimit('true-zero', 'ray', p)).toBe(0);
      expect(computePathLimit('true-zero', 'parabola', p)).toBe(0);
      const rayPt = evaluateApproachPoint('ray', p, 0.002);
      const paraPt = evaluateApproachPoint('parabola', p, 0.002);
      expect(Math.abs(evaluateLimitSurface('true-zero', rayPt.x, rayPt.y))).toBeLessThan(0.01);
      expect(Math.abs(evaluateLimitSurface('true-zero', paraPt.x, paraPt.y))).toBeLessThan(0.01);
    }
  });

  test('branch sampling, 3D lifting, polar mesh, and disk drag inverse stay finite', () => {
    const { left, right } = sampleApproachBranches('x2y-over-x4y2', 'parabola', 1, 1.5, 30);
    expect(left.length).toBe(31);
    expect(right.length).toBe(31);
    expect(left[left.length - 1].r).toBeLessThan(0);
    expect(right[0].r).toBeGreaterThan(0);

    const lifted = buildLiftedPath3D(right, 2.3, 1.85);
    expect(lifted.length).toBeGreaterThan(5);

    const camera = { yaw: 0.65, pitch: 0.45, scale: 52, cx: 255, cy: 285 };
    const quads = sampleLimitPolarMesh('xy-over-r2', camera);
    expect(quads.length).toBe(16 * 40);

    expect(paramFromDiskCoords('ray', 1, 1.5)).toBeCloseTo(1.5, 4);
    expect(paramFromDiskCoords('parabola', 1, 1)).toBeCloseTo(1, 4);
  });
});

test('rays and parabolas meet the same disk boundary', () => {
  for (const r of [0.01, 0.2, 1])
    for (const k of [-2, 0, 1, 2])
      for (const path of ['ray', 'parabola'] as const) {
        const p = onCircle(path, k, r);
        expect(Math.hypot(p.x, p.y)).toBeCloseTo(r, 10);
        expect(Math.abs(evaluateLimitSurface('true-zero', p.x, p.y))).toBeLessThanOrEqual(3 * r);
      }
});
test('strict certificate excludes equality, even with roundoff', () => {
  expect(diskBound(0.29, 0.87).inside).toBe(false);
  expect(diskBound(0.28, 0.87).inside).toBe(true);
});
