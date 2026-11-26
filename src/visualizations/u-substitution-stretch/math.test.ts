import { describe, expect, test } from 'bun:test';
import {
  USUB_PRESETS,
  clampBoundsForPreset,
  evaluateG,
  evaluateGPrime,
  evaluateUIntegrand,
  evaluateUSub,
  evaluateXIntegrand,
  sampleUCurve,
  sampleXCurve,
  simpsonIntegrate,
  type USubPresetId,
} from './math';

describe('u-substitution-stretch math', () => {
  test('x-integral and transformed u-integral match identically across presets and bounds', () => {
    const cases: Array<{ id: USubPresetId; a: number; b: number }> = [
      { id: 'linear-sin', a: 0, b: Math.PI / 4 },
      { id: 'linear-sin', a: -1.1, b: 0.7 },
      { id: 'quad-gauss', a: -1.2, b: 0.6 },
      { id: 'quad-gauss', a: -0.9, b: 0.9 },
      { id: 'quad-gauss', a: 0.2, b: 1.5 },
      { id: 'shift-sqrt', a: -1.9, b: 1.8 },
      { id: 'shift-sqrt', a: -0.5, b: 2.2 },
    ];

    for (const c of cases) {
      const res = evaluateUSub(c.id, c.a, c.b);
      expect(res.difference).toBeLessThan(1e-12);
      expect(res.xIntegral).toBeCloseTo(res.uIntegral, 10);
    }
  });

  test('analytical integrals agree with high-precision numerical Simpson integration', () => {
    for (const preset of USUB_PRESETS) {
      const res = evaluateUSub(preset.id, preset.defaultA, preset.defaultB);
      const numX = simpsonIntegrate(
        (x) => evaluateXIntegrand(preset.id, x) ?? 0,
        preset.defaultA,
        preset.defaultB,
        300,
      );
      const numU = simpsonIntegrate(
        (u) => evaluateUIntegrand(preset.id, u) ?? 0,
        res.ua,
        res.ub,
        300,
      );
      expect(res.xIntegral).toBeCloseTo(numX, 6);
      expect(res.uIntegral).toBeCloseTo(numU, 6);
    }
  });

  test('u = 2x stretches domain width by 2x while scaling height by 1/2', () => {
    const res = evaluateUSub('linear-sin', 0.1, 0.9);
    expect(res.widthRatio).toBeCloseTo(2, 10);
    const xVal = evaluateXIntegrand('linear-sin', 0.4)!;
    const uVal = evaluateUIntegrand('linear-sin', evaluateG('linear-sin', 0.4))!;
    expect(xVal / uVal).toBeCloseTo(evaluateGPrime('linear-sin', 0.4), 10);
  });

  test('u = x^2 detects bound reversal and symmetric odd cancellation', () => {
    const reversed = evaluateUSub('quad-gauss', -1.2, 0.6);
    expect(reversed.ua).toBeCloseTo(1.44, 10);
    expect(reversed.ub).toBeCloseTo(0.36, 10);
    expect(reversed.isReversed).toBe(true);
    expect(reversed.uIntegral).toBeLessThan(0);

    const symmetric = evaluateUSub('quad-gauss', -1.1, 1.1);
    expect(symmetric.ua).toBeCloseTo(symmetric.ub, 10);
    expect(symmetric.xIntegral).toBeCloseTo(0, 12);
    expect(symmetric.uIntegral).toBeCloseTo(0, 12);
  });

  test('shift-sqrt respects domain boundary x >= -2 and u >= 0', () => {
    expect(evaluateXIntegrand('shift-sqrt', -2.01)).toBeNull();
    expect(evaluateXIntegrand('shift-sqrt', -2)).toBe(0);
    expect(evaluateUIntegrand('shift-sqrt', -0.01)).toBeNull();
    expect(evaluateUIntegrand('shift-sqrt', 0)).toBe(0);

    const res = evaluateUSub('shift-sqrt', -1, 1.5);
    expect(res.widthRatio).toBeCloseTo(1, 10);
    expect(res.isReversed).toBe(false);
  });

  test('clamping and curve sampling produce valid finite ranges', () => {
    const clamped = clampBoundsForPreset('shift-sqrt', -5, 10);
    expect(clamped.a).toBe(-1.9);
    expect(clamped.b).toBe(2.3);

    const xPts = sampleXCurve('shift-sqrt', -2.3, 2.7, 50);
    expect(xPts.length).toBe(51);
    expect(Number.isNaN(xPts[0].y)).toBe(true);
    expect(Number.isFinite(xPts[50].y)).toBe(true);

    const uPts = sampleUCurve('linear-sin', -4, 4, 40);
    expect(uPts.every((p) => Number.isFinite(p.y))).toBe(true);
  });
});
