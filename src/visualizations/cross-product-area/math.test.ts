import { altitudeFoot } from './math';
import { describe, expect, test } from 'bun:test';
import {
  CROSS_PRESETS,
  buildAngleArc3D,
  buildParallelogramQuads,
  buildRightAngleSquare3D,
  evaluateCrossProduct,
  getCrossPreset,
} from './math';
import type { Camera3D } from '../shared/projection3d';

const TEST_CAMERA: Camera3D = {
  yaw: 0.65,
  pitch: 0.45,
  scale: 46,
  cx: 400,
  cy: 290,
};

describe('cross-product-area math', () => {
  test('i x j equals k and swapping gives -k', () => {
    const ortho = getCrossPreset('ortho-ij');
    const uv = evaluateCrossProduct(ortho.u, ortho.v, 'uv');
    expect(uv.w.x).toBeCloseTo(0, 6);
    expect(uv.w.y).toBeCloseTo(0, 6);
    expect(uv.w.z).toBeCloseTo(1, 6);
    expect(uv.magW).toBeCloseTo(1, 6);
    expect(uv.areaFromTrig).toBeCloseTo(1, 6);
    expect(uv.theta).toBeCloseTo(Math.PI / 2, 6);

    const vu = evaluateCrossProduct(ortho.u, ortho.v, 'vu');
    expect(vu.w.x).toBeCloseTo(-uv.w.x, 6);
    expect(vu.w.y).toBeCloseTo(-uv.w.y, 6);
    expect(vu.w.z).toBeCloseTo(-uv.w.z, 6);
    expect(vu.magW).toBeCloseTo(uv.magW, 6);
  });

  test('|u x v| matches |u||v|sin(theta) and w is orthogonal to both u and v', () => {
    const skew = getCrossPreset('tilted-skew');
    const res = evaluateCrossProduct(skew.u, skew.v, 'uv');

    expect(res.magW).toBeCloseTo(res.areaFromTrig, 6);
    expect(res.dotUW).toBeCloseTo(0, 6);
    expect(res.dotVW).toBeCloseTo(0, 6);
    expect(res.isCollinear).toBe(false);
  });

  test('collinear vectors collapse cross product and area to zero', () => {
    const parallel = getCrossPreset('parallel');
    const res = evaluateCrossProduct(parallel.u, parallel.v, 'uv');

    expect(res.magW).toBeCloseTo(0, 6);
    expect(res.areaFromTrig).toBeCloseTo(0, 6);
    expect(res.isCollinear).toBe(true);
    expect(buildAngleArc3D(parallel.u, parallel.v)).toHaveLength(0);
  });

  test('large cross product is display-scaled without altering true magnitude', () => {
    const res = evaluateCrossProduct({ x: 3, y: 0, z: 0 }, { x: 0, y: 3, z: 0 }, 'uv', 3.6);
    expect(res.magW).toBeCloseTo(9, 6);
    expect(res.displayScale).toBeCloseTo(3.6 / 9, 6);
    expect(Math.hypot(res.wDisplay.x, res.wDisplay.y, res.wDisplay.z)).toBeCloseTo(3.6, 6);
  });

  test('all presets have valid parallelogram quads and right-angle markers when non-collinear', () => {
    for (const preset of CROSS_PRESETS) {
      const quads = buildParallelogramQuads(preset.u, preset.v, TEST_CAMERA, 4);
      expect(quads.length).toBe(16);

      const res = evaluateCrossProduct(preset.u, preset.v, 'uv');
      const sq = buildRightAngleSquare3D(preset.u, res.w);
      if (res.isCollinear) {
        expect(sq).toBeNull();
      } else {
        expect(sq).not.toBeNull();
      }
    }
  });
});

test('sliding one edge along the base preserves the altitude and normal', () => {
  const { u, v } = CROSS_PRESETS[0];
  const shifted = { x: v.x + u.x, y: v.y + u.y, z: v.z + u.z };
  const foot = altitudeFoot(u, v),
    other = altitudeFoot(u, shifted);
  for (const k of ['x', 'y', 'z'] as const) {
    expect(shifted[k] - other[k]).toBeCloseTo(v[k] - foot[k], 10);
    expect(evaluateCrossProduct(u, shifted, 'uv').w[k]).toBeCloseTo(
      evaluateCrossProduct(u, v, 'uv').w[k],
      10,
    );
  }
});
