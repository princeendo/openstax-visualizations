import { describe, expect, test } from 'bun:test';
import {
  LOOP_CROSSING_T,
  PARAM_CALC_PRESETS,
  evaluateParamCalc,
  findNearestParamCalcT,
  getCriticalFeatures,
} from './math';

describe('parametric-calculus math', () => {
  test('cubic loop has two distinct tangent slopes at crossing point (1, 0)', () => {
    const minus = evaluateParamCalc('loop', -LOOP_CROSSING_T);
    const plus = evaluateParamCalc('loop', LOOP_CROSSING_T);

    expect(minus.x).toBeCloseTo(1, 12);
    expect(minus.y).toBeCloseTo(0, 12);
    expect(plus.x).toBeCloseTo(1, 12);
    expect(plus.y).toBeCloseTo(0, 12);

    expect(minus.slope).not.toBeNull();
    expect(plus.slope).not.toBeNull();
    expect(minus.slope!).toBeCloseTo(-Math.sqrt(3), 10);
    expect(plus.slope!).toBeCloseTo(Math.sqrt(3), 10);
  });

  test('cubic loop classifies vertical tangent at t = 0 and horizontal tangents at t = +-1', () => {
    const vert = evaluateParamCalc('loop', 0);
    expect(vert.dx).toBeCloseTo(0, 12);
    expect(vert.dy).toBeCloseTo(-3, 12);
    expect(vert.tangentState).toBe('vertical');
    expect(vert.slope).toBeNull();

    for (const t of [-1, 1]) {
      const horiz = evaluateParamCalc('loop', t);
      expect(horiz.dy).toBeCloseTo(0, 12);
      expect(horiz.dx).toBeCloseTo(2 * t, 12);
      expect(horiz.tangentState).toBe('horizontal');
      expect(horiz.slope).toBeCloseTo(0, 12);
    }
  });

  test('astroid has cusp stalls at multiples of pi/2 and slope -tan(t) elsewhere', () => {
    for (const k of [0, 1, 2, 3]) {
      const cusp = evaluateParamCalc('astroid', (k * Math.PI) / 2);
      expect(cusp.dx).toBeCloseTo(0, 12);
      expect(cusp.dy).toBeCloseTo(0, 12);
      expect(cusp.speed).toBeCloseTo(0, 12);
      expect(cusp.tangentState).toBe('cusp');
    }

    const oblique = evaluateParamCalc('astroid', 0.6);
    expect(oblique.tangentState).toBe('oblique');
    expect(oblique.slope!).toBeCloseTo(-Math.tan(0.6), 10);
  });

  test('cycloid has horizontal tangent at t = pi and cusps at t = 0 and t = 2pi', () => {
    const top = evaluateParamCalc('cycloid', Math.PI);
    expect(top.tangentState).toBe('horizontal');
    expect(top.dy).toBeCloseTo(0, 12);
    expect(top.dx).toBeCloseTo(1.6, 12);

    const cusp0 = evaluateParamCalc('cycloid', 0);
    const cusp2pi = evaluateParamCalc('cycloid', 2 * Math.PI);
    expect(cusp0.tangentState).toBe('cusp');
    expect(cusp2pi.tangentState).toBe('cusp');
  });

  test('analytic derivatives match central finite differences across all presets', () => {
    const h = 1e-6;
    for (const preset of PARAM_CALC_PRESETS) {
      const t = preset.defaultT;
      const ev = evaluateParamCalc(preset.id, t);
      const fwd = evaluateParamCalc(preset.id, t + h);
      const bwd = evaluateParamCalc(preset.id, t - h);
      expect(ev.dx).toBeCloseTo((fwd.x - bwd.x) / (2 * h), 6);
      expect(ev.dy).toBeCloseTo((fwd.y - bwd.y) / (2 * h), 6);
    }
  });

  test('critical feature lists and viewport 16:11 aspect ratios are valid', () => {
    expect(getCriticalFeatures('loop').length).toBe(3);
    expect(getCriticalFeatures('astroid').length).toBe(4);
    expect(getCriticalFeatures('cycloid').length).toBe(3);

    for (const p of PARAM_CALC_PRESETS) {
      const aspect = (p.viewport.xMax - p.viewport.xMin) / (p.viewport.yMax - p.viewport.yMin);
      expect(aspect).toBeCloseTo(16 / 11, 6);
    }

    const nearest = findNearestParamCalcT('loop', 1, 0, -LOOP_CROSSING_T + 0.05);
    expect(nearest).toBeLessThan(0);
  });
});
