import { describe, expect, test } from 'bun:test';
import {
  QUADRIC_PRESETS,
  buildQuadricSceneQuads,
  evaluateQuadricTrace,
  getQuadricPreset,
} from './math';
import type { Camera3D } from '../shared/projection3d';

const TEST_CAMERA: Camera3D = {
  yaw: 0.65,
  pitch: 0.45,
  scale: 42,
  cx: 260,
  cy: 285,
};

describe('quadric-surfaces math', () => {
  test('all 6 quadric presets generate non-empty depth-sorted scene quads', () => {
    for (const preset of QUADRIC_PRESETS) {
      const quads = buildQuadricSceneQuads(preset.id, 1.4, 'z', 0.5, TEST_CAMERA);
      expect(quads.length).toBeGreaterThan(50);
      for (let i = 1; i < quads.length; i += 1) {
        expect(quads[i].depth).toBeGreaterThanOrEqual(quads[i - 1].depth);
      }
    }
  });

  test('ellipsoid trace points satisfy x^2/a^2 + y^2/b^2 + z^2/c^2 = 1', () => {
    const a = 1.3;
    const { b, c } = getQuadricPreset('ellipsoid');
    const trace = evaluateQuadricTrace('ellipsoid', a, 'z', 0.8);
    expect(trace.kind).toBe('ellipse');
    expect(trace.branches3D.length).toBe(1);
    for (const pt of trace.branches3D[0]) {
      const val = (pt.x * pt.x) / (a * a) + (pt.y * pt.y) / (b * b) + (pt.z * pt.z) / (c * c);
      expect(val).toBeCloseTo(1, 5);
    }

    const empty = evaluateQuadricTrace('ellipsoid', a, 'z', 2.0);
    expect(empty.kind).toBe('empty');
  });

  test('hyperbolic paraboloid switches hyperbola orientation across z = 0', () => {
    const pos = evaluateQuadricTrace('hyperbolic-paraboloid', 1.4, 'z', 0.9);
    expect(pos.kind).toBe('hyperbola');
    expect(pos.branches2D.length).toBe(2);
    // Opens along y: at vertex, |y| > 0 and x = 0
    for (const pt of pos.branches2D[0]) {
      expect(Math.abs(pt.y)).toBeGreaterThan(0);
    }

    const zero = evaluateQuadricTrace('hyperbolic-paraboloid', 1.4, 'z', 0);
    expect(zero.kind).toBe('lines');
    expect(zero.branches2D.length).toBe(2);

    const neg = evaluateQuadricTrace('hyperbolic-paraboloid', 1.4, 'z', -0.9);
    expect(neg.kind).toBe('hyperbola');
    expect(neg.branches2D.length).toBe(2);
    for (const pt of neg.branches2D[0]) {
      expect(Math.abs(pt.x)).toBeGreaterThan(0);
    }
  });

  test('one-sheet vs two-sheet hyperboloid behavior around z = 0', () => {
    const oneZero = evaluateQuadricTrace('hyperboloid-one', 1.3, 'z', 0);
    expect(oneZero.kind).toBe('ellipse');

    const twoZero = evaluateQuadricTrace('hyperboloid-two', 1.3, 'z', 0);
    expect(twoZero.kind).toBe('empty');

    const twoAbove = evaluateQuadricTrace('hyperboloid-two', 1.3, 'z', 1.5);
    expect(twoAbove.kind).toBe('ellipse');
  });

  test('elliptic cone pinches to a point at z = 0 and crossing lines at x = 0', () => {
    const zZero = evaluateQuadricTrace('elliptic-cone', 1.4, 'z', 0);
    expect(zZero.kind).toBe('point');
    expect(zZero.pointMarker2D).toEqual({ x: 0, y: 0 });

    const xZero = evaluateQuadricTrace('elliptic-cone', 1.4, 'x', 0);
    expect(xZero.kind).toBe('lines');
    expect(xZero.branches2D.length).toBe(2);
  });
});

test('small unequal cone radii still form an ellipse on either side of the point', () => {
  for (const h of [-0.05, 0.05])
    expect(evaluateQuadricTrace('elliptic-cone', 1.4, 'z', h).kind).toBe('ellipse');
});
test('every nonempty selectable cut has corresponding markers or matched branches', () => {
  for (const meta of QUADRIC_PRESETS)
    for (const a of [0.8, 1, 1.5, 2])
      for (const axis of ['z', 'x'] as const) {
        for (let i = -40; i <= 40; i++) {
          const h = i / 20;
          if (axis === 'x' && Math.abs(h) > a * 1.5) continue;
          const t = evaluateQuadricTrace(meta.id, a, axis, h);
          if (t.kind === 'empty') continue;
          if (t.kind === 'point') {
            expect(t.pointMarker3D?.[axis]).toBe(h);
            continue;
          }
          expect(t.branches2D.length).toBeGreaterThan(0);
          expect(t.branches2D.flat().length).toBe(t.branches3D.flat().length);
        }
      }
});
