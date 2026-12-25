import { describe, expect, test } from 'bun:test';
import {
  computeTangentSegment3D,
  rotatedSection,
  evaluatePartialDerivatives,
  evaluatePartialSurface,
  getPartialPreset,
  PARTIAL_PRESETS,
  sampleVerticalSlicePlaneQuads,
  sampleXSliceCurve,
  sampleYSliceCurve,
} from './math';

describe('partial-derivatives-slices math', () => {
  test('all presets match finite-difference approximations of fx and fy', () => {
    expect(PARTIAL_PRESETS.length).toBe(3);
    const h = 1e-5;
    for (const preset of PARTIAL_PRESETS) {
      expect(getPartialPreset(preset.id).id).toBe(preset.id);
      for (const [x, y] of [
        [0, 0],
        [0.8, -0.6],
        [-1.1, 0.9],
      ]) {
        const { z, fx, fy } = evaluatePartialDerivatives(preset.id, x, y);
        const numFx =
          (evaluatePartialSurface(preset.id, x + h, y) -
            evaluatePartialSurface(preset.id, x - h, y)) /
          (2 * h);
        const numFy =
          (evaluatePartialSurface(preset.id, x, y + h) -
            evaluatePartialSurface(preset.id, x, y - h)) /
          (2 * h);
        expect(Number.isFinite(z)).toBe(true);
        expect(fx).toBeCloseTo(numFx, 5);
        expect(fy).toBeCloseTo(numFy, 5);
      }
    }
  });

  test('twisted ridge has stationary point at (0, -0.5) where both partials vanish', () => {
    const { z, fx, fy } = evaluatePartialDerivatives('twisted-ridge', 0, -0.5);
    expect(z).toBeCloseTo(0, 8);
    expect(fx).toBeCloseTo(0, 8);
    expect(fy).toBeCloseTo(0, 8);
  });

  test('saddle has opposite-sign partials at (1, 1)', () => {
    const { fx, fy } = evaluatePartialDerivatives('saddle', 1, 1);
    expect(fx).toBeGreaterThan(0);
    expect(fy).toBeLessThan(0);
    expect(fx).toBeCloseTo(0.8, 8);
    expect(fy).toBeCloseTo(-0.8, 8);
  });

  test('slice curves hold the frozen coordinate constant and tangent segment passes through P', () => {
    const xSlice = sampleXSliceCurve('paraboloid-dip', 0.7, -2.2, 2.2, 40);
    expect(xSlice.length).toBe(41);
    for (const pt of xSlice) {
      expect(pt.y).toBe(0.7);
      expect(pt.z).toBeCloseTo(evaluatePartialSurface('paraboloid-dip', pt.x, 0.7), 8);
    }

    const ySlice = sampleYSliceCurve('saddle', -0.9, -2.2, 2.2, 40);
    expect(ySlice.length).toBe(41);
    for (const pt of ySlice) {
      expect(pt.x).toBe(-0.9);
      expect(pt.z).toBeCloseTo(evaluatePartialSurface('saddle', -0.9, pt.y), 8);
    }

    const [tA, tB] = computeTangentSegment3D('saddle', 1.0, 0.5, 'x');
    const midZ = 0.5 * (tA.z + tB.z);
    expect(midZ).toBeCloseTo(evaluatePartialSurface('saddle', 1.0, 0.5), 8);
    expect((tB.z - tA.z) / (tB.x - tA.x)).toBeCloseTo(0.8, 8);
  });

  test('vertical slice plane quads cover requested grid count', () => {
    const camera = { yaw: 0.65, pitch: 0.45, scale: 45, cx: 255, cy: 285 };
    const quads = sampleVerticalSlicePlaneQuads('y-const', 0.5, [-2.2, 2.2], [-2, 2], 6, camera);
    expect(quads.length).toBe(36);
    for (const q of quads) {
      expect(q.points.every((p) => p.y === 0.5)).toBe(true);
    }
  });
});

test('the plane turns through the same point and stays inside the square', () => {
  for (const f of [0, 0.25, 0.5, 0.75, 1])
    for (const p of rotatedSection('saddle', 1, -0.7, f)) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(2.20001);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(2.20001);
      expect(
        (p.x - 1) * Math.sin((f * Math.PI) / 2) - (p.y + 0.7) * Math.cos((f * Math.PI) / 2),
      ).toBeCloseTo(0, 10);
    }
});
