import { describe, expect, test } from 'bun:test';
import {
  buildPlaneQuads,
  computePlaneAnchor,
  computePlaneBasis,
  evaluateLinePlaneIntersection,
  evaluatePointToPlane,
  getSafeNormal,
} from './math';
import { dot3, norm3, sub3, type Camera3D } from '../shared/projection3d';

const TEST_CAMERA: Camera3D = {
  yaw: 0.65,
  pitch: 0.45,
  scale: 46,
  cx: 400,
  cy: 290,
};

describe('lines-planes-3d math', () => {
  test('plane anchor P0 always satisfies n . P0 = d and basis is orthonormal', () => {
    const n = { x: 0.8, y: -0.6, z: 1.4 };
    const d = 2.1;
    const basis = computePlaneBasis(n, d);

    expect(dot3(n, basis.p0)).toBeCloseTo(d, 6);
    expect(norm3(basis.nHat)).toBeCloseTo(1, 6);
    expect(norm3(basis.e1)).toBeCloseTo(1, 6);
    expect(norm3(basis.e2)).toBeCloseTo(1, 6);
    expect(dot3(basis.nHat, basis.e1)).toBeCloseTo(0, 6);
    expect(dot3(basis.nHat, basis.e2)).toBeCloseTo(0, 6);
    expect(dot3(basis.e1, basis.e2)).toBeCloseTo(0, 6);
  });

  test('zero normal falls back cleanly without NaN', () => {
    const safe = getSafeNormal({ x: 0, y: 0, z: 0 });
    expect(safe).toEqual({ x: 0, y: 0, z: 1 });
    const anchor = computePlaneAnchor({ x: 0, y: 0, z: 0 }, 1.5);
    expect(anchor).toEqual({ x: 0, y: 0, z: 1.5 });
    const quads = buildPlaneQuads({ x: 0, y: 0, z: 0 }, 1.5, TEST_CAMERA, 2.5, 4);
    expect(quads.length).toBe(16);
  });

  test('line piercing plane finds exact intersection point on the plane', () => {
    const n = { x: 0.4, y: 0.3, z: 1.0 };
    const d = 0.6;
    const r0 = { x: -1.6, y: -1.2, z: 2.0 };
    const v = { x: 1.0, y: 0.8, z: -1.3 };

    const res = evaluateLinePlaneIntersection(n, d, r0, v, 0.5);
    expect(res.isParallel).toBe(false);
    expect(res.tInt).not.toBeNull();
    expect(res.intersection).not.toBeNull();
    if (res.intersection) {
      expect(dot3(n, res.intersection)).toBeCloseTo(d, 6);
    }
  });

  test('an offset step changes a parallel line from disjoint to contained', () => {
    const n = { x: 0.4, y: 0.3, z: 1.0 };
    const r0 = { x: -1.5, y: -1.0, z: 2.0 };
    const v = { x: 1.0, y: 0.8, z: -0.64 };

    const disjoint = evaluateLinePlaneIntersection(n, 1.0, r0, v, 0.8);
    expect(disjoint.nDotV).toBeCloseTo(0, 6);
    expect(disjoint.isParallel).toBe(true);
    expect(disjoint.liesInPlane).toBe(false);
    expect(disjoint.intersection).toBeNull();

    const contained = evaluateLinePlaneIntersection(n, 1.1, r0, v, 0.8);
    expect(contained.isParallel).toBe(true);
    expect(contained.liesInPlane).toBe(true);
    expect(contained.tInt).toBeNull();
    expect(dot3(n, contained.pointAtT)).toBeCloseTo(1.1, 6);
  });

  test('point-to-plane foot lies on plane and Q - foot is parallel to n', () => {
    const n = { x: 1.0, y: 1.0, z: 2.0 };
    const d = 1.2;
    const q = { x: 1.5, y: 0.5, z: 2.8 };

    const res = evaluatePointToPlane(n, d, q);
    expect(dot3(n, res.foot)).toBeCloseTo(d, 6);

    const expectedDist = Math.abs(dot3(n, q) - d) / norm3(n);
    expect(res.distance).toBeCloseTo(expectedDist, 6);

    const diff = sub3(q, res.foot);
    expect(norm3(diff)).toBeCloseTo(res.distance, 6);
  });
});
