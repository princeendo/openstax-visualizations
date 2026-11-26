import { describe, expect, test } from 'bun:test';
import {
  computeNetChangeSummary,
  evaluatePosition,
  evaluateVelocity,
  findVelocityRoots,
  type NetChangePresetId,
} from './math';

describe('net-change-theorem math', () => {
  const presets: NetChangePresetId[] = ['round-trip', 'sine-osc', 'cruise-brake'];

  test('round-trip returns to origin at T = 16/3 with large positive odometer distance', () => {
    const returnT = 16 / 3;
    const summary = computeNetChangeSummary('round-trip', returnT);
    expect(summary.netDisplacement).toBeCloseTo(0, 10);
    expect(summary.forwardDistance).toBeCloseTo(3.2, 10);
    expect(summary.backwardDistance).toBeCloseTo(3.2, 10);
    expect(summary.totalDistance).toBeCloseTo(6.4, 10);
  });

  test('total distance is always >= |net displacement| and equals forward + backward', () => {
    for (const preset of presets) {
      for (const T of [0, 1.2, 2.7, 4.5, 6]) {
        const summary = computeNetChangeSummary(preset, T);
        expect(summary.totalDistance).toBeCloseTo(
          summary.forwardDistance + summary.backwardDistance,
          10,
        );
        expect(summary.netDisplacement).toBeCloseTo(
          summary.forwardDistance - summary.backwardDistance,
          10,
        );
        expect(summary.totalDistance + 1e-12).toBeGreaterThanOrEqual(
          Math.abs(summary.netDisplacement),
        );
      }
    }
  });

  test("position derivative s'(t) equals velocity v(t)", () => {
    const h = 1e-5;
    for (const preset of presets) {
      for (const t of [0.5, 2.1, 3.7, 5.2]) {
        const ds = (evaluatePosition(preset, t + h) - evaluatePosition(preset, t - h)) / (2 * h);
        expect(ds).toBeCloseTo(evaluateVelocity(preset, t), 8);
      }
    }
  });

  test('velocity roots partition motion into monotonic forward/backward segments', () => {
    for (const preset of presets) {
      const roots = findVelocityRoots(preset, 6);
      for (const r of roots) {
        expect(evaluateVelocity(preset, r)).toBeCloseTo(0, 10);
      }
      const summary = computeNetChangeSummary(preset, 6);
      expect(summary.segments.length).toBe(roots.length + 1);
      // Adjacent segments alternate direction across simple roots
      for (let i = 1; i < summary.segments.length; i += 1) {
        expect(summary.segments[i].forward).toBe(!summary.segments[i - 1].forward);
      }
    }
  });

  test('sine-osc returns to s = 0 after one full velocity period T = 2π / 1.15', () => {
    const period = (2 * Math.PI) / 1.15;
    const summary = computeNetChangeSummary('sine-osc', period);
    expect(summary.netDisplacement).toBeCloseTo(0, 10);
    expect(summary.totalDistance).toBeCloseTo((8.8 / 1.15), 10);
  });
});
