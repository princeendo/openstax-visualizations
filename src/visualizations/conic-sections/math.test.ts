import { describe, expect, test } from 'bun:test';
import {
  classifyConic,
  coneAtTilt,
  conicBranches,
  conicPoint,
  convexHull,
  eccentricityFromTilt,
  nextThetaInView,
  pickTheta,
  pickTilt,
  type Point3,
} from './math';

describe('conic-sections math', () => {
  test('tilt decides the kind of conic, with the parabola exactly at the side angle', () => {
    const kinds = [0, 25, 44, 45, 46, 90].map((t) => classifyConic(eccentricityFromTilt(t)));
    expect(kinds).toEqual(['circle', 'ellipse', 'ellipse', 'parabola', 'hyperbola', 'hyperbola']);
  });

  test('every side of the tilted cone meets the plane on the flat curve', () => {
    for (const tilt of [0, 10, 25, 45, 60, 90]) {
      const e = eccentricityFromTilt(tilt);
      const { sideEnd } = coneAtTilt(tilt);
      let hits = 0;
      for (let turn = 0; turn < 360; turn += 7) {
        for (const half of ['lower', 'upper'] as const) {
          const end = sideEnd(turn, half);
          if (Math.abs(end.z) > 1e-9) continue;
          hits++;
          // PF = e · PD without absolute values also distinguishes the two branches.
          const r = (half === 'lower' ? 1 : -1) * Math.hypot(end.x, end.y);
          expect(r).toBeCloseTo(1 - e * end.x, 8);
        }
      }
      expect(hits).toBeGreaterThan(20);
    }
  });

  test('the ball rests on the plane at the focus and touches the cone', () => {
    for (const tilt of [0, 25, 45, 80]) {
      const { apex, ballRadius } = coneAtTilt(tilt);
      // Distance from the apex to the center is radius / sin 45°.
      expect(Math.hypot(apex.x, apex.z - ballRadius)).toBeCloseTo(ballRadius * Math.SQRT2, 8);
    }
  });

  test('the ring explains PF/PD: PQ = PF, and its plane meets the floor at the directrix', () => {
    const distance = (a: Point3, b: Point3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    for (const tilt of [10, 25, 45, 70, 90]) {
      const e = eccentricityFromTilt(tilt);
      const { touch, fromPoint } = coneAtTilt(tilt);
      for (const theta of [0, 60, 130, 175]) {
        const p = conicPoint(e, theta);
        const { q, foot } = fromPoint(p);
        const h = distance({ ...p, z: 0 }, foot);
        expect(distance({ ...p, z: 0 }, q)).toBeCloseTo(Math.abs(p.r), 8);
        expect(h).toBeCloseTo(Math.abs(p.r) * Math.SQRT1_2, 8);
        expect(h).toBeCloseTo(Math.abs(1 / e - p.x) * Math.sin((tilt * Math.PI) / 180), 8);
      }
      const [a, b] = [touch(0), touch(180)];
      expect(a.x + ((b.x - a.x) * a.z) / (a.z - b.z)).toBeCloseTo(1 / e, 8);
    }
  });

  test('only the hyperbola has a second branch, beyond the directrix', () => {
    expect(conicBranches(0.98).upper).toHaveLength(0);
    expect(conicBranches(1).upper).toHaveLength(0);
    const { upper } = conicBranches(1.3);
    expect(Math.min(...upper.map((p) => p.x))).toBeCloseTo(1 / 0.3, 3);
  });

  test('picking recovers a tilt and a point on either branch', () => {
    const { handle } = coneAtTilt(63);
    expect(pickTilt(handle.x, handle.z)).toBe(63);
    const e = eccentricityFromTilt(70);
    for (const theta of [40, 180]) {
      const p = conicPoint(e, theta);
      expect(pickTheta(e, p.x, p.y)).toBe(theta);
    }
  });

  test('the point skips angles that would leave the picture', () => {
    expect(nextThetaInView(0.6, 180, 1)).toBe(180);
    const up = nextThetaInView(1, 150, 1);
    expect(up).toBeGreaterThan(180);
    expect(nextThetaInView(1, 150, -1)).toBeCloseTo(360 - up, 8);
  });

  test('convexHull drops interior points', () => {
    const hull = convexHull([
      { x: 0, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 0, y: 2 },
    ]);
    expect(hull).toHaveLength(4);
  });
});
