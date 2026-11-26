import { describe, expect, test } from 'bun:test';
import {
  HYPERBOLA_T_MAX,
  HYPERBOLA_T_MIN,
  buildHyperbolicSectorPolygon,
  computePolygonSignedArea,
  evaluateHyperbolic,
  hyperbolaYToParamT,
  sampleUnitCircle,
  sampleUnitHyperbola,
} from './math';

describe('hyperbolic-functions math', () => {
  test('cosh^2(t) - sinh^2(t) = 1 and cosh(t) = 0.5*(e^t + e^-t)', () => {
    for (const t of [-1.7, -0.8, 0, 0.9, 1.65]) {
      const res = evaluateHyperbolic(t);
      expect(res.identityResidual).toBeCloseTo(0, 10);
      expect(res.halfExpPos + res.halfExpNeg).toBeCloseTo(res.cosh, 10);
      expect(res.halfExpPos - res.halfExpNeg).toBeCloseTo(res.sinh, 10);
      expect(res.tanh).toBeCloseTo(res.sinh / res.cosh, 10);
      expect(Math.abs(res.tanh)).toBeLessThan(1);
    }
  });

  test('hyperbolic sector polygon shoelace area equals t / 2', () => {
    for (const t of [1.2, -1.4, 0.65]) {
      const poly = buildHyperbolicSectorPolygon(t, 240);
      const area = computePolygonSignedArea(poly);
      expect(area).toBeCloseTo(t / 2, 4);
    }
  });

  test('evaluateHyperbolic clamps t to [-1.8, 1.8]', () => {
    expect(evaluateHyperbolic(-5).t).toBe(HYPERBOLA_T_MIN);
    expect(evaluateHyperbolic(5).t).toBe(HYPERBOLA_T_MAX);
  });

  test('sampleUnitHyperbola and sampleUnitCircle satisfy their defining equations', () => {
    const hyp = sampleUnitHyperbola(-1.5, 1.5, 40);
    for (const p of hyp) {
      expect(p.x).toBeGreaterThanOrEqual(1);
      expect(p.x * p.x - p.y * p.y).toBeCloseTo(1, 10);
    }

    const circ = sampleUnitCircle(40);
    for (const p of circ) {
      expect(p.x * p.x + p.y * p.y).toBeCloseTo(1, 10);
    }
  });

  test('hyperbolaYToParamT inverts sinh(t) cleanly within range', () => {
    const t = 1.15;
    expect(hyperbolaYToParamT(Math.sinh(t))).toBeCloseTo(t, 10);
    expect(hyperbolaYToParamT(100)).toBe(HYPERBOLA_T_MAX);
    expect(hyperbolaYToParamT(-100)).toBe(HYPERBOLA_T_MIN);
  });
});
