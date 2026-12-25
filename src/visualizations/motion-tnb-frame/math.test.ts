import { describe, expect, test } from 'bun:test';
import { add3, cross3, dot3, norm3 } from '../shared/projection3d';
import { MOTION_PRESETS, buildOsculatingPlaneCorners, evaluateMotionTnb } from './math';

describe('motion-tnb-frame math', () => {
  test('Frenet frame {T, N, B} is right-handed orthonormal across all presets', () => {
    for (const preset of MOTION_PRESETS) {
      for (const frac of [0.15, 0.45, 0.78]) {
        const t = preset.tMin + (preset.tMax - preset.tMin) * frac;
        const ev = evaluateMotionTnb(preset.id, t);

        expect(norm3(ev.T)).toBeCloseTo(1, 8);
        expect(norm3(ev.N)).toBeCloseTo(1, 8);
        expect(norm3(ev.B)).toBeCloseTo(1, 8);

        expect(dot3(ev.T, ev.N)).toBeCloseTo(0, 8);
        expect(dot3(ev.T, ev.B)).toBeCloseTo(0, 8);
        expect(dot3(ev.N, ev.B)).toBeCloseTo(0, 8);

        const tCrossN = cross3(ev.T, ev.N);
        expect(tCrossN.x).toBeCloseTo(ev.B.x, 7);
        expect(tCrossN.y).toBeCloseTo(ev.B.y, 7);
        expect(tCrossN.z).toBeCloseTo(ev.B.z, 7);
      }
    }
  });

  test('acceleration splits orthogonally into a_T T + a_N N and satisfies a_N = kappa * v^2', () => {
    for (const preset of MOTION_PRESETS) {
      const ev = evaluateMotionTnb(preset.id, preset.defaultT);
      const recon = add3(ev.aTVec, ev.aNVec);

      expect(recon.x).toBeCloseTo(ev.acceleration.x, 8);
      expect(recon.y).toBeCloseTo(ev.acceleration.y, 8);
      expect(recon.z).toBeCloseTo(ev.acceleration.z, 8);

      expect(norm3(ev.acceleration) ** 2).toBeCloseTo(ev.aT * ev.aT + ev.aN * ev.aN, 7);
      expect(ev.aN).toBeCloseTo(ev.curvature * ev.speed * ev.speed, 7);
    }
  });

  test('uniform helix has constant speed, zero tangential acceleration a_T, and constant a_N', () => {
    for (const t of [0.5, 2.2, 5.1, 8.0]) {
      const ev = evaluateMotionTnb('helix', t);
      expect(ev.speed).toBeCloseTo(Math.hypot(2.1, 0.35), 8);
      expect(ev.aT).toBeCloseTo(0, 8);
      expect(ev.aN).toBeCloseTo(2.1, 8);
      expect(dot3(ev.acceleration, ev.velocity)).toBeCloseTo(0, 8);
    }
  });

  test('accelerating spiral has positive tangential acceleration as speed increases', () => {
    const early = evaluateMotionTnb('spiral', 1.0);
    const late = evaluateMotionTnb('spiral', 6.5);
    expect(late.speed).toBeGreaterThan(early.speed);
    expect(early.aT).toBeGreaterThan(0);
    expect(late.aT).toBeGreaterThan(0);
  });

  test('wavy orbit flips sign of tangential acceleration as it speeds up and slows down', () => {
    const speedingUp = evaluateMotionTnb('orbit', Math.PI / 4);
    const slowingDown = evaluateMotionTnb('orbit', (3 * Math.PI) / 4);
    // Let's check exact sign: a_T changes sign between pi/4 and 3pi/4
    expect(speedingUp.aT * slowingDown.aT).toBeLessThan(0);
  });

  test('osculating plane corners lie in the T-N plane perpendicular to B', () => {
    const ev = evaluateMotionTnb('orbit', 1.1);
    const corners = buildOsculatingPlaneCorners(ev.position, ev.T, ev.N, 1.2, 1.2);
    expect(corners.length).toBe(4);
    for (const corner of corners) {
      const offset = {
        x: corner.x - ev.position.x,
        y: corner.y - ev.position.y,
        z: corner.z - ev.position.z,
      };
      expect(dot3(offset, ev.B)).toBeCloseTo(0, 8);
    }
  });
});

test('the signed projection on velocity gives the slope of the speed graph', () => {
  for (const preset of MOTION_PRESETS) {
    for (const fraction of [0.1, 0.25, 0.63, 0.89]) {
      const t = preset.tMax * fraction;
      const h = 1e-5;
      const slope =
        (evaluateMotionTnb(preset.id, t + h).speed - evaluateMotionTnb(preset.id, t - h).speed) /
        (2 * h);
      expect(slope).toBeCloseTo(evaluateMotionTnb(preset.id, t).aT, 7);
    }
  }
});
