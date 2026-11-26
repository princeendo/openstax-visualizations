import { describe, expect, test } from 'bun:test';
import {
  BASE_HALF_X,
  LHOPITAL_PRESETS,
  clampProbeForZoom,
  evaluateLhopital,
  getLhopitalPreset,
  getZoomBounds,
  sampleLhopitalCurves,
} from './math';

describe('lhopitals-rule math', () => {
  test('all presets have 0/0 indeterminate form at x = 0 and converge to f\'(0)/g\'(0) or f\'\'(0)/g\'\'(0)', () => {
    for (const preset of LHOPITAL_PRESETS) {
      const atZero = evaluateLhopital(preset.id, 0);
      expect(atZero.fx).toBeCloseTo(0, 10);
      expect(atZero.gx).toBeCloseTo(0, 10);
      expect(Number.isNaN(atZero.ratio)).toBe(true);

      const nearZero = evaluateLhopital(preset.id, 1e-4);
      expect(nearZero.ratio).toBeCloseTo(preset.limitValue, 3);
    }
  });

  test('second-order preset (1 - cos x)/x^2 has zero first derivatives and 0.5 second-order limit', () => {
    const meta = getLhopitalPreset('second-order');
    expect(meta.lhopitalOrder).toBe(2);
    expect(meta.fPrime0).toBe(0);
    expect(meta.gPrime0).toBe(0);
    expect(meta.fDoublePrime0 / meta.gDoublePrime0).toBeCloseTo(0.5, 8);

    const evalSmall = evaluateLhopital('second-order', 0.01);
    expect(evalSmall.ratio).toBeCloseTo(0.5, 4);
    expect(evalSmall.fTan).toBe(0);
    expect(evalSmall.gTan).toBe(0);
  });

  test('ln(1 + 3x)/(2x) respects domain x > -1/3 cleanly', () => {
    const invalid = evaluateLhopital('ln-over-x', -0.5);
    expect(invalid.isDomainValid).toBe(false);
    expect(Number.isNaN(invalid.fx)).toBe(true);
    expect(Number.isNaN(invalid.ratio)).toBe(true);

    const valid = evaluateLhopital('ln-over-x', 0.001);
    expect(valid.isDomainValid).toBe(true);
    expect(valid.ratio).toBeCloseTo(1.5, 2);
  });

  test('zoom bounds shrink inversely with zoom factor and probe clamps inside view', () => {
    const b1 = getZoomBounds(1);
    const b25 = getZoomBounds(25);
    expect(b1.xMax).toBeCloseTo(BASE_HALF_X, 8);
    expect(b25.xMax).toBeCloseTo(BASE_HALF_X / 25, 8);

    const clamped = clampProbeForZoom('sin-over-x', 1.2, 25);
    expect(Math.abs(clamped)).toBeLessThanOrEqual(b25.xMax);
    expect(Math.abs(clamped)).toBeGreaterThan(0);

    const nonZero = clampProbeForZoom('sin-over-x', 0, 10);
    expect(Math.abs(nonZero)).toBeGreaterThan(0);

    const { fPts, gPts } = sampleLhopitalCurves('ln-over-x', -1, 1, 50);
    expect(fPts).toHaveLength(51);
    expect(gPts).toHaveLength(51);
    expect(Number.isNaN(fPts[0].y)).toBe(true);
    expect(Number.isFinite(fPts[50].y)).toBe(true);
  });
});
