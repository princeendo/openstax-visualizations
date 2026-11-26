import { describe, expect, test } from 'bun:test';
import {
  DERIVATIVE_PRESETS,
  classifyPointBehavior,
  evaluateFunction,
  findCriticalPoints,
  findInflectionPoints,
  sampleDerivativeCurve,
  sampleFunctionCurve,
} from './math';

describe('derivative-grapher math', () => {
  test('evaluates analytic derivatives accurately via central difference check', () => {
    const h = 1e-5;
    for (const preset of DERIVATIVE_PRESETS) {
      const testXs = [preset.xMin * 0.6, -0.4, 0, 0.75, preset.xMax * 0.6];
      for (const x of testXs) {
        const evalAtX = evaluateFunction(preset.id, x);
        const fPlus = evaluateFunction(preset.id, x + h).y;
        const fMinus = evaluateFunction(preset.id, x - h).y;
        const numDy = (fPlus - fMinus) / (2 * h);
        expect(evalAtX.dy).toBeCloseTo(numDy, 5);

        const dfPlus = evaluateFunction(preset.id, x + h).dy;
        const dfMinus = evaluateFunction(preset.id, x - h).dy;
        const numDdy = (dfPlus - dfMinus) / (2 * h);
        expect(evalAtX.ddy).toBeCloseTo(numDdy, 5);
      }
    }
  });

  test('critical points are exact zeros of f′(x) inside preset domains', () => {
    for (const preset of DERIVATIVE_PRESETS) {
      const roots = findCriticalPoints(preset.id);
      expect(roots.length).toBeGreaterThan(0);
      for (const r of roots) {
        expect(r).toBeGreaterThanOrEqual(preset.xMin);
        expect(r).toBeLessThanOrEqual(preset.xMax);
        expect(evaluateFunction(preset.id, r).dy).toBeCloseTo(0, 8);
      }
    }
  });

  test('inflection points are zeros of f″(x) and match extrema of f′(x)', () => {
    const quarticInflections = findInflectionPoints('quartic');
    expect(quarticInflections).toEqual([-1, 1]);
    expect(evaluateFunction('quartic', -1).ddy).toBeCloseTo(0, 8);
    expect(evaluateFunction('quartic', -1).dy).toBeCloseTo(1.2, 8);
    // Neighboring slopes are strictly lower than the peak of f' at x = -1
    expect(evaluateFunction('quartic', -1.2).dy).toBeLessThan(evaluateFunction('quartic', -1).dy);
    expect(evaluateFunction('quartic', -0.8).dy).toBeLessThan(evaluateFunction('quartic', -1).dy);

    expect(classifyPointBehavior('quartic', -1)).toBe('inflection');
    expect(classifyPointBehavior('cubic', -Math.sqrt(1.6))).toBe('local-max');
    expect(classifyPointBehavior('cubic', Math.sqrt(1.6))).toBe('local-min');
  });

  test('curve samplers produce monotonic x points within requested range', () => {
    const fPts = sampleFunctionCurve('sine', -3.5, 3.5, 100);
    expect(fPts.length).toBe(101);
    expect(fPts[0].x).toBeCloseTo(-3.5, 8);
    expect(fPts[fPts.length - 1].x).toBeCloseTo(3.5, 8);

    const dfPts = sampleDerivativeCurve('sine', -3.5, 0, 50);
    expect(dfPts.length).toBe(51);
    expect(dfPts[0].x).toBeCloseTo(-3.5, 8);
    expect(dfPts[dfPts.length - 1].x).toBeCloseTo(0, 8);
    expect(dfPts[dfPts.length - 1].y).toBeCloseTo(1.5, 8);
  });
});
