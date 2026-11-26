import { describe, expect, test } from 'bun:test';
import {
  INVERSE_PRESETS,
  INVERSE_VIEWPORT,
  evaluateInversePair,
  getInversePreset,
  sampleInversePairCurves,
} from './math';

describe('inverse-derivative-reciprocal math', () => {
  test('viewport preserves 1:1 world aspect ratio and encloses [-3.5, 4.5] x [-3.0, 4.0]', () => {
    const xPerPx = (INVERSE_VIEWPORT.xMax - INVERSE_VIEWPORT.xMin) / 800;
    const yPerPx = (INVERSE_VIEWPORT.yMax - INVERSE_VIEWPORT.yMin) / 550;
    expect(xPerPx).toBeCloseTo(yPerPx, 10);
    expect(INVERSE_VIEWPORT.xMin).toBeLessThanOrEqual(-3.5);
    expect(INVERSE_VIEWPORT.xMax).toBeGreaterThanOrEqual(4.5);
    expect(INVERSE_VIEWPORT.yMin).toBeLessThanOrEqual(-3.0);
    expect(INVERSE_VIEWPORT.yMax).toBeGreaterThanOrEqual(4.0);
  });

  test('fInv inverts f accurately across all presets', () => {
    for (const preset of INVERSE_PRESETS) {
      for (let i = 0; i <= 8; i += 1) {
        const a = preset.aMin + ((preset.aMax - preset.aMin) * i) / 8;
        const b = preset.f(a);
        expect(preset.fInv(b)).toBeCloseTo(a, 9);
      }
    }
  });

  test('slope product f\'(a) * (f^-1)\'(b) equals 1 and triangle swaps rise/run', () => {
    const cases: Array<{ id: 'cubic' | 'exp' | 'sqrt'; a: number }> = [
      { id: 'cubic', a: 1.45 },
      { id: 'cubic', a: 0 },
      { id: 'exp', a: 0.8 },
      { id: 'sqrt', a: 1.3 },
    ];

    for (const c of cases) {
      const ev = evaluateInversePair(c.id, c.a);
      expect(ev.slopeInv).not.toBeNull();
      expect(ev.slopeF * (ev.slopeInv as number)).toBeCloseTo(1, 10);
      expect(ev.dxInv).toBeCloseTo(ev.dyF, 10);
      expect(ev.dyInv).toBeCloseTo(ev.dxF, 10);
    }
  });

  test('horizontal tangent at x = 0 on x^2 maps to vertical tangent on sqrt(x)', () => {
    const ev = evaluateInversePair('sqrt', 0);
    expect(ev.b).toBe(0);
    expect(ev.slopeF).toBe(0);
    expect(ev.slopeInv).toBeNull();
    expect(ev.dyF).toBe(0);
    expect(ev.dxF).toBeGreaterThan(0);
    expect(ev.dxInv).toBe(0);
    expect(ev.dyInv).toBeCloseTo(ev.dxF, 10);
  });

  test('cubic at a = 0 crosses y = x with reciprocal slopes 0.5 and 2', () => {
    const preset = getInversePreset('cubic');
    const ev = evaluateInversePair('cubic', 0);
    expect(ev.a).toBe(0);
    expect(ev.b).toBe(0);
    expect(preset.fInv(0)).toBeCloseTo(0, 10);
    expect(ev.slopeF).toBeCloseTo(0.5, 10);
    expect(ev.slopeInv).toBeCloseTo(2, 10);
  });

  test('sampleInversePairCurves generates exact y = x mirror points', () => {
    const { fPoints, invPoints } = sampleInversePairCurves('exp', 50);
    expect(fPoints.length).toBe(51);
    expect(invPoints.length).toBe(51);
    for (let i = 0; i < fPoints.length; i += 1) {
      expect(invPoints[i].x).toBeCloseTo(fPoints[i].y, 12);
      expect(invPoints[i].y).toBeCloseTo(fPoints[i].x, 12);
    }
  });
});
