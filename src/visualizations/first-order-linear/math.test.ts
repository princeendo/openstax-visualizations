import { describe, expect, test } from 'bun:test';
import {
  computeSineResponse,
  evaluateForcing,
  evaluateLinearOde,
  evaluateParticular,
  type ForcingPresetId,
} from './math';

describe('first-order-linear math', () => {
  const presets: ForcingPresetId[] = ['constant', 'sine', 'ramp'];

  test('every preset satisfies initial condition and ODE y\' + a y = q(t)', () => {
    const a = 0.85;
    const y0 = -1.7;
    const t = 2.3;
    const h = 1e-5;

    for (const preset of presets) {
      expect(evaluateLinearOde(preset, a, y0, 0).y).toBeCloseTo(y0, 8);

      const yCenter = evaluateLinearOde(preset, a, y0, t).y;
      const dy =
        (evaluateLinearOde(preset, a, y0, t + h).y -
          evaluateLinearOde(preset, a, y0, t - h).y) /
        (2 * h);
      expect(dy + a * yCenter).toBeCloseTo(evaluateForcing(preset, a, t), 5);
    }
  });

  test('transient C * e^(-a t) decays exponentially and faster for larger a', () => {
    const slow = evaluateLinearOde('constant', 0.4, -2.0, 3.0);
    const fast = evaluateLinearOde('constant', 1.6, -2.0, 3.0);

    expect(slow.constantC).toBeCloseTo(-4.0, 8);
    expect(slow.transient).toBeCloseTo(-4.0 * Math.exp(-1.2), 8);
    expect(fast.absTransient).toBeLessThan(slow.absTransient);
    expect(evaluateLinearOde('constant', 1.6, -2.0, 12.0).y).toBeCloseTo(2.0, 6);
  });

  test('particular solution solves ODE on its own with zero transient', () => {
    const a = 0.7;
    const h = 1e-5;
    for (const preset of presets) {
      const yp0 = evaluateParticular(preset, a, 0);
      const evalStart = evaluateLinearOde(preset, a, yp0, 2.5);
      expect(evalStart.constantC).toBeCloseTo(0, 8);
      expect(evalStart.absTransient).toBeCloseTo(0, 8);

      const t = 1.9;
      const dyp =
        (evaluateParticular(preset, a, t + h) - evaluateParticular(preset, a, t - h)) /
        (2 * h);
      expect(dyp + a * evaluateParticular(preset, a, t)).toBeCloseTo(
        evaluateForcing(preset, a, t),
        5,
      );
    }
  });

  test('sinusoidal steady state lags forcing with reduced amplitude', () => {
    const { amplitude, phaseLagRad, timeLag } = computeSineResponse(0.6);
    expect(amplitude).toBeLessThan(2.0);
    expect(phaseLagRad).toBeGreaterThan(0);
    expect(phaseLagRad).toBeLessThan(Math.PI / 2);
    expect(timeLag).toBeCloseTo(phaseLagRad / 1.4, 8);
  });
});
