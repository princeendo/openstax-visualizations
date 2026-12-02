import { describe, expect, test } from 'bun:test';
import {
  add2,
  angleBetween2,
  clampVec2,
  computeVectors2DMetrics,
  dot2,
  isOrthogonal2,
  norm2,
  scale2,
  sub2,
  unit2,
} from './math';

describe('vectors-2d math', () => {
  test('addition, subtraction, and scalar multiplication preserve component arithmetic', () => {
    const u = { x: 3, y: 1.5 };
    const v = { x: 1, y: 2.5 };

    expect(add2(u, v)).toEqual({ x: 4, y: 4 });
    expect(sub2(u, v)).toEqual({ x: 2, y: -1 });
    expect(scale2(u, -2)).toEqual({ x: -6, y: -3 });
    expect(add2(v, sub2(u, v))).toEqual(u);
  });

  test('unit vector has exact length 1 and preserves heading, while zero vector handles gracefully', () => {
    const u = { x: 3, y: -4 };
    const uHat = unit2(u);
    expect(norm2(uHat)).toBeCloseTo(1, 10);
    expect(uHat.x).toBeCloseTo(0.6, 10);
    expect(uHat.y).toBeCloseTo(-0.8, 10);

    // Zero vector returns {0, 0} without NaN
    expect(unit2({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(angleBetween2({ x: 0, y: 0 }, u)).toBeNull();
  });

  test('orthogonal vectors produce equal parallelogram diagonals |u + v| = |u - v|', () => {
    const u = { x: 3, y: 1.5 };
    const v = { x: -1.5, y: 3 }; // 90 deg rotation of u

    expect(dot2(u, v)).toBeCloseTo(0, 10);
    expect(isOrthogonal2(u, v)).toBe(true);

    const metrics = computeVectors2DMetrics(u, v, 1);
    expect(metrics.orthogonal).toBe(true);
    expect(metrics.angleDeg).toBeCloseTo(90, 8);
    expect(metrics.sumNorm).toBeCloseTo(metrics.diffNorm, 10);
    expect(metrics.diagonalDelta).toBeCloseTo(0, 10);
  });

  test('scalar c scales u before combining and flips direction when negative', () => {
    const u = { x: 2, y: 1 };
    const v = { x: 1, y: 3 };

    const pos = computeVectors2DMetrics(u, v, 1.5);
    expect(pos.uScaled).toEqual({ x: 3, y: 1.5 });
    expect(pos.sum).toEqual({ x: 4, y: 4.5 });

    const neg = computeVectors2DMetrics(u, v, -1);
    expect(neg.uScaled).toEqual({ x: -2, y: -1 });
    expect(neg.sum).toEqual({ x: -1, y: 2 });
    expect(neg.diff).toEqual({ x: -3, y: -4 });
  });

  test('clampVec2 keeps dragged coordinates inside safe viewport bounds', () => {
    expect(clampVec2({ x: 9.5, y: -7.2 }, -6, 6, -4.5, 4.5)).toEqual({
      x: 6,
      y: -4.5,
    });
  });
});
