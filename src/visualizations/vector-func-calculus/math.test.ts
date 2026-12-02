import { describe, expect, test } from 'bun:test';
import { norm3, sub3 } from '../shared/projection3d';
import {
  VECTOR_CALC_PRESETS,
  evaluateVectorCalc,
  evaluateVectorDeriv,
  evaluateVectorPos,
  integrateVectorComponents,
  sampleVectorCalcCurve,
} from './math';

describe('vector-func-calculus math', () => {
  test('scaled secant difference quotient converges to r\'(t) as h shrinks', () => {
    for (const preset of VECTOR_CALC_PRESETS) {
      const coarse = evaluateVectorCalc(preset.id, preset.defaultT, 0.8);
      const fine = evaluateVectorCalc(preset.id, preset.defaultT, 0.02);

      const coarseErr = norm3(sub3(coarse.secantQuotient, coarse.derivative));
      const fineErr = norm3(sub3(fine.secantQuotient, fine.derivative));

      expect(fineErr).toBeLessThan(coarseErr);
      expect(fineErr).toBeLessThan(0.08);
      expect(fine.alignmentDeg).toBeLessThan(2);
    }
  });

  test('helix maintains constant circular xy radius so xy dot product is zero everywhere', () => {
    for (const t of [-2.0, -0.7, 0, 1.3, 2.2]) {
      const ev = evaluateVectorCalc('helix', t, 0.5);
      expect(ev.xyDotPosVel).toBeCloseTo(0, 8);
      expect(ev.speed).toBeCloseTo(Math.hypot(2, 0.35), 8);
    }
    const atZero = evaluateVectorCalc('helix', 0, 0.5);
    expect(atZero.dotPosVel).toBeCloseTo(0, 8);
  });

  test('twisted cubic derivative matches polynomial power rule componentwise', () => {
    const t = 1.5;
    const d = evaluateVectorDeriv('twisted-cubic', t);
    expect(d.x).toBeCloseTo(1, 8);
    expect(d.y).toBeCloseTo(0.9 * t, 8);
    expect(d.z).toBeCloseTo(0.66 * t * t, 8);
  });

  test('componentwise integral matches analytic antiderivatives', () => {
    // Twisted cubic integral from 0 to 2: <0.5*4, 0.15*8, 0.055*16> = <2, 1.2, 0.88>
    const intTwisted = integrateVectorComponents('twisted-cubic', 0, 2, 64);
    expect(intTwisted.x).toBeCloseTo(2.0, 6);
    expect(intTwisted.y).toBeCloseTo(1.2, 6);
    expect(intTwisted.z).toBeCloseTo(0.88, 6);

    // Elliptic wave over full period [0, 2pi] integrates to <0, 0, 0>
    const intPeriod = integrateVectorComponents('elliptic-wave', 0, 2 * Math.PI, 80);
    expect(intPeriod.x).toBeCloseTo(0, 6);
    expect(intPeriod.y).toBeCloseTo(0, 6);
    expect(intPeriod.z).toBeCloseTo(0, 6);
  });

  test('curve sampling includes endpoints accurately', () => {
    const pts = sampleVectorCalcCurve('elliptic-wave', 0, Math.PI, 40);
    expect(pts.length).toBe(41);
    const p0 = evaluateVectorPos('elliptic-wave', 0);
    const p1 = evaluateVectorPos('elliptic-wave', Math.PI);
    expect(pts[0]).toEqual(p0);
    expect(pts[40].x).toBeCloseTo(p1.x, 8);
    expect(pts[40].y).toBeCloseTo(p1.y, 8);
  });
});
