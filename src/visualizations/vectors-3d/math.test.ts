import { project3D } from '../shared/projection3d';
import { boxCamera, views } from './math';
import { describe, expect, test } from 'bun:test';
import {
  buildCoordinateBoxEdges,
  buildRightAngleCorner3D,
  classifyOctant,
  computeVector3DMetrics,
  sampleGreatCircle3D,
} from './math';

describe('vectors-3d math', () => {
  test('two-step 3D Pythagorean theorem satisfies xyNorm^2 + z^2 = norm^2', () => {
    const v = { x: 2.5, y: 2.0, z: 2.25 };
    const m = computeVector3DMetrics(v);

    expect(m.xyNorm).toBeCloseTo(Math.hypot(2.5, 2.0), 10);
    expect(m.norm).toBeCloseTo(Math.hypot(2.5, 2.0, 2.25), 10);
    expect(m.xyNorm * m.xyNorm + v.z * v.z).toBeCloseTo(m.norm * m.norm, 10);
  });

  test('direction cosines satisfy cos^2(alpha) + cos^2(beta) + cos^2(gamma) = 1', () => {
    const samples = [
      { x: 2.5, y: 2.0, z: 2.25 },
      { x: -3.0, y: 1.5, z: -2.0 },
      { x: 0, y: 3.0, z: 4.0 },
    ];
    for (const v of samples) {
      const m = computeVector3DMetrics(v);
      expect(m.cosSumSquares).toBeCloseTo(1, 10);
    }

    // Zero vector degrades safely without NaN
    const zero = computeVector3DMetrics({ x: 0, y: 0, z: 0 });
    expect(zero.norm).toBe(0);
    expect(zero.alphaDeg).toBeNull();
    expect(zero.cosSumSquares).toBe(0);
  });

  test('classifyOctant distinguishes all 8 octants, coordinate planes, and axes', () => {
    expect(classifyOctant({ x: 1, y: 1, z: 1 })).toContain('Octant I');
    expect(classifyOctant({ x: -1, y: 1, z: 1 })).toContain('Octant II');
    expect(classifyOctant({ x: -1, y: -1, z: 1 })).toContain('Octant III');
    expect(classifyOctant({ x: 1, y: -1, z: 1 })).toContain('Octant IV');
    expect(classifyOctant({ x: 1, y: 1, z: -1 })).toContain('Octant V');
    expect(classifyOctant({ x: -1, y: 1, z: -1 })).toContain('Octant VI');
    expect(classifyOctant({ x: -1, y: -1, z: -1 })).toContain('Octant VII');
    expect(classifyOctant({ x: 1, y: -1, z: -1 })).toContain('Octant VIII');
    expect(classifyOctant({ x: 3, y: 0, z: 2 })).toBe('xz-plane');
    expect(classifyOctant({ x: 0, y: 0, z: -2 })).toBe('z-axis');
    expect(classifyOctant({ x: 0, y: 0, z: 0 })).toContain('Origin');
  });

  test('coordinate box builds 12 prism edges and right-angle corner hides when flat', () => {
    const edges = buildCoordinateBoxEdges({ x: 2, y: 3, z: 1 });
    expect(edges.length).toBe(12);

    expect(buildRightAngleCorner3D({ x: 2.5, y: 2.0, z: 2.25 })).not.toBeNull();
    expect(buildRightAngleCorner3D({ x: 2.5, y: 2.0, z: 0 })).toBeNull();
    expect(buildRightAngleCorner3D({ x: 0, y: 0, z: 2.5 })).toBeNull();
  });

  test('great circle sampler produces closed circles of exact radius r in all 3 planes', () => {
    const r = 3.2;
    for (const plane of ['xy', 'xz', 'yz'] as const) {
      const pts = sampleGreatCircle3D(r, plane, 48);
      expect(pts.length).toBe(49);
      for (const p of pts) {
        expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(r, 8);
      }
      expect(pts[0].x).toBeCloseTo(pts[pts.length - 1].x, 8);
      expect(pts[0].y).toBeCloseTo(pts[pts.length - 1].y, 8);
      expect(pts[0].z).toBeCloseTo(pts[pts.length - 1].z, 8);
    }
    expect(sampleGreatCircle3D(0, 'xy')).toEqual([]);
  });
});

test('the three straight views show true plane lengths and omit one component', () => {
  const v = { x: 2, y: -3, z: 1.5 };
  for (const [mode, len] of [
    ['Top', Math.hypot(v.x, v.y)],
    ['Front', Math.hypot(v.x, v.z)],
    ['Side', Math.hypot(v.y, v.z)],
  ] as const) {
    const { yaw, pitch } = views[mode];
    const c = boxCamera(v, yaw, pitch, false);
    const p = project3D(v, c);
    expect(Math.hypot(p.x - c.cx, p.y - c.cy) / c.scale).toBeCloseTo(len, 10);
  }
});
test('all corners fit at full size, including degenerate boxes', () => {
  for (const d of [0, 3.5, -3.5]) {
    const v = { x: d, y: -d, z: d };
    for (const { yaw, pitch } of Object.values(views)) {
      const c = boxCamera(v, yaw, pitch, false);
      for (const pt of buildCoordinateBoxEdges(v).flat()) {
        const p = project3D(pt, c);
        expect(Math.abs(p.x - 160)).toBeLessThan(140);
        expect(Math.abs(p.y - 124)).toBeLessThan(104);
      }
    }
  }
});
