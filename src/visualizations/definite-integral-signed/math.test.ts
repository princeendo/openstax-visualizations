import { describe, expect, test } from 'bun:test';
import {
  evaluateSignedFunction,
  findSignedRoots,
  integrateSignedInterval,
} from './math';

describe('definite-integral-signed math', () => {
  test('odd cubic cancels to zero on symmetric [-a, a]', () => {
    const res = integrateSignedInterval('cubic', -2, 2);
    expect(res.reversed).toBe(false);
    expect(res.netIntegral).toBeCloseTo(0, 10);
    expect(res.geometricAboveArea).toBeGreaterThan(0.5);
    expect(res.geometricBelowArea).toBeCloseTo(res.geometricAboveArea, 10);
    expect(res.positiveSigned + res.negativeSigned).toBeCloseTo(0, 10);
  });

  test('swapping bounds b < a negates the integral and flips signed contributions', () => {
    const forward = integrateSignedInterval('sine', 0.2, 2.5);
    const backward = integrateSignedInterval('sine', 2.5, 0.2);

    expect(forward.reversed).toBe(false);
    expect(backward.reversed).toBe(true);
    expect(backward.netIntegral).toBeCloseTo(-forward.netIntegral, 10);
    expect(backward.negativeSigned).toBeCloseTo(-forward.positiveSigned, 10);
    expect(backward.positiveSigned).toBeCloseTo(-forward.negativeSigned, 10);
    // Geometric unsigned area over [0.2, 2.5] is invariant under bound reversal
    expect(backward.geometricAboveArea).toBeCloseTo(forward.geometricAboveArea, 10);
    expect(backward.geometricBelowArea).toBeCloseTo(forward.geometricBelowArea, 10);
  });

  test('additivity property holds for any split point c (including reversed bounds)', () => {
    const presets = ['cubic', 'sine', 'shifted-parabola'] as const;
    for (const preset of presets) {
      const a = -2.1;
      const b = 2.6;
      const c = 0.55;
      const whole = integrateSignedInterval(preset, a, b);
      const part1 = integrateSignedInterval(preset, a, c);
      const part2 = integrateSignedInterval(preset, c, b);
      expect(part1.netIntegral + part2.netIntegral).toBeCloseTo(whole.netIntegral, 10);

      // Even when c is outside [a, b] or bounds are reversed
      const revWhole = integrateSignedInterval(preset, b, a);
      const rev1 = integrateSignedInterval(preset, b, -0.8);
      const rev2 = integrateSignedInterval(preset, -0.8, a);
      expect(rev1.netIntegral + rev2.netIntegral).toBeCloseTo(revWhole.netIntegral, 10);
    }
  });

  test('equal bounds produce zero integral and zero area', () => {
    const res = integrateSignedInterval('shifted-parabola', 1.4, 1.4);
    expect(res.netIntegral).toBe(0);
    expect(res.positiveSigned).toBe(0);
    expect(res.negativeSigned).toBe(0);
    expect(res.geometricAboveArea).toBe(0);
    expect(res.geometricBelowArea).toBe(0);
  });

  test('root finder locates exact sign changes inside interval', () => {
    const cubicRoots = findSignedRoots('cubic', -3, 3);
    expect(cubicRoots.length).toBe(3);
    for (const r of cubicRoots) {
      expect(evaluateSignedFunction('cubic', r)).toBeCloseTo(0, 10);
    }

    const parabolaRoots = findSignedRoots('shifted-parabola', -2, 2);
    expect(parabolaRoots.length).toBe(2);
    for (const r of parabolaRoots) {
      expect(evaluateSignedFunction('shifted-parabola', r)).toBeCloseTo(0, 10);
    }
  });
});
