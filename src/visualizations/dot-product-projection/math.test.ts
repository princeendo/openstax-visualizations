import { describe, expect, test } from 'bun:test';
import {
  computeAngleArcSpec,
  computeDotProjection,
  computeProjectionLineEndpoints,
  computeRightAngleMarker,
  dot2,
  makeOrthogonalVector,
} from './math';

describe('dot-product-projection math', () => {
  test('algebraic dot product matches |u||v|cos(theta) and proj_u(v) + v_perp = v', () => {
    const u = { x: 3.5, y: 1.0 };
    const v = { x: 2.0, y: 3.0 };
    const m = computeDotProjection(u, v);

    expect(m.dot).toBeCloseTo(10, 10);
    expect(m.geometricDot).toBeCloseTo(m.dot, 8);
    expect(m.regime).toBe('acute');

    // Reconstruction v = proj_u(v) + v_perp
    expect(m.proj.x + m.vPerp.x).toBeCloseTo(v.x, 10);
    expect(m.proj.y + m.vPerp.y).toBeCloseTo(v.y, 10);

    // Orthogonality of v_perp with u
    expect(dot2(u, m.vPerp)).toBeCloseTo(0, 10);
  });

  test('orthogonal vectors hit regime=orthogonal, comp=0, and zero projection', () => {
    const u = { x: 3.0, y: 1.5 };
    const v = makeOrthogonalVector(u, { x: -1, y: 2 });
    const m = computeDotProjection(u, v);

    expect(m.dot).toBeCloseTo(0, 10);
    expect(m.comp).toBeCloseTo(0, 10);
    expect(m.thetaDeg).toBeCloseTo(90, 8);
    expect(m.regime).toBe('orthogonal');
    expect(m.proj.x).toBeCloseTo(0, 10);
    expect(m.proj.y).toBeCloseTo(0, 10);
  });

  test('obtuse angle flips dot product and scalar component negative while proj points opposite u', () => {
    const u = { x: 3.0, y: 0 };
    const v = { x: -2.0, y: 2.5 };
    const m = computeDotProjection(u, v);

    expect(m.dot).toBeCloseTo(-6, 10);
    expect(m.comp).toBeCloseTo(-2, 10);
    expect(m.proj).toEqual({ x: -2, y: 0 });
    expect(m.regime).toBe('obtuse');
    expect(m.thetaDeg!).toBeGreaterThan(90);
  });

  test('stretching u scales u·v linearly without altering comp_u(v) or proj_u(v)', () => {
    const v = { x: 2.0, y: 3.0 };
    const uShort = { x: 1.5, y: 0.5 };
    const uLong = { x: 4.5, y: 1.5 }; // 3 * uShort

    const mShort = computeDotProjection(uShort, v);
    const mLong = computeDotProjection(uLong, v);

    expect(mLong.dot).toBeCloseTo(3 * mShort.dot, 10);
    expect(mLong.comp).toBeCloseTo(mShort.comp, 10);
    expect(mLong.proj.x).toBeCloseTo(mShort.proj.x, 10);
    expect(mLong.proj.y).toBeCloseTo(mShort.proj.y, 10);
  });

  test('right-angle marker, projection line, and angle arc guard degenerate cases', () => {
    expect(computeDotProjection({ x: 0, y: 0 }, { x: 2, y: 1 }).regime).toBe('degenerate');
    expect(computeProjectionLineEndpoints({ x: 0, y: 0 })).toBeNull();
    expect(computeAngleArcSpec({ x: 3, y: 0 }, { x: 4, y: 0 })).toBeNull();

    // Parallel non-zero vectors hide right-angle marker cleanly
    expect(computeRightAngleMarker({ x: 2, y: 0 }, { x: 3, y: 0 }, { x: 2, y: 0 })).toBeNull();
    // Non-parallel returns 3 corner points
    expect(computeRightAngleMarker({ x: 2, y: 0 }, { x: 3, y: 0 }, { x: 2, y: 3 })).toHaveLength(3);
  });
});
