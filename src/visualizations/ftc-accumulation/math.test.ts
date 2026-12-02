import { describe, expect, test } from 'bun:test';
import {
  FTC_PRESETS,
  computeAccumulationBounds,
  evaluateAccumulation,
  evaluateFtcIntegrand,
  findFtcStationaryPoints,
} from './math';

describe('ftc-accumulation math', () => {
  const presets = FTC_PRESETS.map(({ id }) => id);

  test('A(a) = 0 for every preset and starting bound a', () => {
    for (const preset of presets) {
      for (const a of [-2, -0.5, 1.3]) {
        expect(evaluateAccumulation(preset, a, a)).toBeCloseTo(0, 12);
      }
    }
  });

  test("FTC Part 1 holds: numerical derivative A'(x) equals f(x) everywhere", () => {
    const h = 1e-5;
    const testXs = [-2.3, -1.1, 0, 0.7, 2.2];
    for (const preset of presets) {
      for (const x of testXs) {
        const numDeriv =
          (evaluateAccumulation(preset, -2, x + h) - evaluateAccumulation(preset, -2, x - h)) /
          (2 * h);
        const fx = evaluateFtcIntegrand(preset, x);
        expect(numDeriv).toBeCloseTo(fx, 8);
      }
    }
  });

  test('reversing x < a produces negative accumulation on positive integrand', () => {
    const a = 0;
    const x = -1.5;
    // step-bell is strictly positive, so integrating backwards from 0 to -1.5 gives A < 0
    const acc = evaluateAccumulation('step-bell', a, x);
    expect(acc).toBeLessThan(0);
    expect(acc).toBeCloseTo(-evaluateAccumulation('step-bell', x, a), 12);
  });

  test('zeros of f(t) distinguish extrema from a flat tangent of A(x)', () => {
    for (const preset of presets) {
      for (const { x: z, kind } of findFtcStationaryPoints(preset)) {
        expect(evaluateFtcIntegrand(preset, z)).toBeCloseTo(0, 10);
        const az = evaluateAccumulation(preset, -2, z);
        const left = evaluateAccumulation(preset, -2, z - 0.1);
        const right = evaluateAccumulation(preset, -2, z + 0.1);
        const observed = az < left && az < right ? 'minimum' : az > left && az > right ? 'maximum' : 'flat';
        expect(kind).toBe(observed);
      }
    }
    expect(findFtcStationaryPoints('square')).toEqual([{ x: 0, kind: 'flat' }]);
    expect(findFtcStationaryPoints('step-bell')).toEqual([]);
  });

  test('accumulation bounds always include 0 and enclose sampled A(x)', () => {
    for (const preset of presets) {
      const bounds = computeAccumulationBounds(preset, -2);
      expect(bounds.yMin).toBeLessThanOrEqual(0);
      expect(bounds.yMax).toBeGreaterThanOrEqual(0);
      for (const x of [-3, -1.5, 0, 1.5, 3]) {
        const val = evaluateAccumulation(preset, -2, x);
        expect(val).toBeGreaterThanOrEqual(bounds.yMin);
        expect(val).toBeLessThanOrEqual(bounds.yMax);
      }
    }
  });
});
