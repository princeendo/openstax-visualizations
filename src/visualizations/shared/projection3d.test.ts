import { describe, expect, test } from 'bun:test';
import {
  add3,
  arrowHead2D,
  build3DPolylinePath,
  cross3,
  dot3,
  lerp3,
  norm3,
  normalize3,
  project3D,
  sampleHeightSurface,
  scale3,
  sub3,
  type Camera3D,
} from './projection3d';

const DEFAULT_CAMERA: Camera3D = {
  yaw: 0.65,
  pitch: 0.45,
  scale: 60,
  cx: 400,
  cy: 275,
  distance: 16,
};

describe('projection3d vector math', () => {
  test('basic vector arithmetic and right-hand rule cross product', () => {
    const i = { x: 1, y: 0, z: 0 };
    const j = { x: 0, y: 1, z: 0 };
    const k = cross3(i, j);

    expect(k).toEqual({ x: 0, y: 0, z: 1 });
    expect(cross3(j, i)).toEqual({ x: 0, y: 0, z: -1 });
    expect(dot3(k, i)).toBe(0);
    expect(dot3(k, j)).toBe(0);

    expect(add3({ x: 1, y: 2, z: 3 }, { x: 4, y: -1, z: 2 })).toEqual({ x: 5, y: 1, z: 5 });
    expect(sub3({ x: 5, y: 1, z: 5 }, { x: 1, y: 2, z: 3 })).toEqual({ x: 4, y: -1, z: 2 });
    expect(scale3({ x: 2, y: -3, z: 4 }, 0.5)).toEqual({ x: 1, y: -1.5, z: 2 });
    expect(lerp3({ x: 0, y: 0, z: 0 }, { x: 4, y: 8, z: -2 }, 0.25)).toEqual({
      x: 1,
      y: 2,
      z: -0.5,
    });
    expect(norm3({ x: 3, y: 4, z: 12 })).toBeCloseTo(13, 8);

    const u = normalize3({ x: 3, y: 0, z: 4 });
    expect(norm3(u)).toBeCloseTo(1, 8);
    expect(normalize3({ x: 0, y: 0, z: 0 })).toEqual({ x: 0, y: 0, z: 0 });
  });

  test('project3D uses right-handed Z-up textbook orientation at default camera', () => {
    const px = project3D({ x: 2, y: 0, z: 0 }, DEFAULT_CAMERA);
    const py = project3D({ x: 0, y: 2, z: 0 }, DEFAULT_CAMERA);
    const pz = project3D({ x: 0, y: 0, z: 2 }, DEFAULT_CAMERA);
    const octant1 = project3D({ x: 1, y: 1, z: 1 }, DEFAULT_CAMERA);

    expect(pz.y).toBeLessThan(DEFAULT_CAMERA.cy);
    expect(px.x).toBeLessThan(DEFAULT_CAMERA.cx);
    expect(py.x).toBeGreaterThan(DEFAULT_CAMERA.cx);
    expect(octant1.depth).toBeGreaterThan(0);
  });

  test('sampleHeightSurface sorts back-to-front and skips out-of-clamp or NaN cells', () => {
    const quads = sampleHeightSurface(
      (x, y) => {
        if (x > 1.5 && y > 1.5) return Number.NaN;
        return 0.4 * (x * x + y * y);
      },
      [-2, 2],
      [-2, 2],
      8,
      8,
      DEFAULT_CAMERA,
      [-3, 2.2],
    );

    expect(quads.length).toBeGreaterThan(0);
    expect(quads.length).toBeLessThan(64);

    for (let i = 1; i < quads.length; i += 1) {
      expect(quads[i - 1].depth).toBeLessThanOrEqual(quads[i].depth + 1e-9);
    }

    for (const q of quads) {
      expect(q.shade).toBeGreaterThanOrEqual(0.18 - 1e-9);
      expect(q.shade).toBeLessThanOrEqual(0.92 + 1e-9);
      expect(q.zMid).toBeGreaterThanOrEqual(-3);
      expect(q.zMid).toBeLessThanOrEqual(2.2);
    }
  });

  test('arrowHead2D and build3DPolylinePath handle edge cases cleanly', () => {
    expect(arrowHead2D({ x: 100, y: 100 }, { x: 100.5, y: 100.5 })).toBe('');
    const poly = arrowHead2D({ x: 10, y: 20 }, { x: 60, y: 20 }, 10);
    expect(poly.split(' ').length).toBe(3);

    const path = build3DPolylinePath(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 1 },
        { x: Number.NaN, y: 0, z: 0 },
        { x: 2, y: 1, z: 0 },
      ],
      DEFAULT_CAMERA,
    );
    expect(path.startsWith('M ')).toBe(true);
    expect(path.includes(' L ')).toBe(true);
    expect((path.match(/M /g) ?? []).length).toBe(2);
  });
});
