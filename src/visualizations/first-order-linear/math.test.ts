import { describe, expect, test } from 'bun:test';
import {
  measureGap,
  evaluateForcing,
  evaluateLinearOde,
  evaluateParticular,
  type ForcingPresetId,
} from './math';

describe('first-order-linear math', () => {
  const presets: ForcingPresetId[] = ['constant', 'sine', 'ramp'];

  test("every preset satisfies initial condition and ODE y' + a y = q(t)", () => {
    const a = 0.85;
    const y0 = -1.7;
    const t = 2.3;
    const h = 1e-5;

    for (const preset of presets) {
      expect(evaluateLinearOde(preset, a, y0, 0).y).toBeCloseTo(y0, 8);

      const yCenter = evaluateLinearOde(preset, a, y0, t).y;
      const dy =
        (evaluateLinearOde(preset, a, y0, t + h).y - evaluateLinearOde(preset, a, y0, t - h).y) /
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
        (evaluateParticular(preset, a, t + h) - evaluateParticular(preset, a, t - h)) / (2 * h);
      expect(dyp + a * evaluateParticular(preset, a, t)).toBeCloseTo(
        evaluateForcing(preset, a, t),
        5,
      );
    }
  });

  test('a common forcing cancels from the gap, and the positive exponent restores its length', () => {
    for (const id of presets)
      for (const a of [0.25, 0.65, 1])
        for (const t of [0, 1.3, 4])
          for (const g of [1, 3, 4]) {
            const pair = measureGap(id, a, g, t, 1);
            expect(pair.gap).toBeCloseTo(g * Math.exp(-a * t), 9);
            expect(pair.scaled).toBeCloseTo(g, 9);
            expect(measureGap(id, a, g, t, -1).scaled).toBeCloseTo(g * Math.exp(-2 * a * t), 9);
            expect(pair.upper).toBeLessThan(4.5);
            expect(pair.lower).toBeGreaterThan(-2.5);
          }
  });
});
