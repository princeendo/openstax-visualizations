import { describe, expect, test } from 'bun:test';
import { createPlotTransform } from '../shared/plot';
import {
  EULER_BOUNDS,
  EULER_PRESETS,
  buildDirectionField,
  clampInitialPoint,
  clampStepSize,
  computeEulerPath,
  evalExactSolution,
  evalSlope,
  integrateRK4,
  sampleExactCurve,
} from './math';

describe('direction-fields-euler math', () => {
  test('analytic exact solutions satisfy y(x0)=y0, y\'=f(x,y), and agree with RK4', () => {
    const testCases = [
      { id: 'exp' as const, x0: 0, y0: 0.35, xEnd: 3.2 },
      { id: 'wave' as const, x0: -1.4, y0: 0.5, xEnd: 4.0 },
      { id: 'saddle' as const, x0: -1.5, y0: 1.5, xEnd: 3.5 },
    ];

    for (const tc of testCases) {
      expect(evalExactSolution(tc.id, tc.x0, tc.y0, tc.x0)).toBeCloseTo(tc.y0, 10);

      const h = 1e-6;
      const yAtEnd = evalExactSolution(tc.id, tc.x0, tc.y0, tc.xEnd);
      const numDeriv =
        (evalExactSolution(tc.id, tc.x0, tc.y0, tc.xEnd + h) -
          evalExactSolution(tc.id, tc.x0, tc.y0, tc.xEnd - h)) /
        (2 * h);
      expect(numDeriv).toBeCloseTo(evalSlope(tc.id, tc.xEnd, yAtEnd), 5);

      const rk4 = integrateRK4(tc.id, tc.x0, tc.y0, tc.xEnd, 400);
      expect(yAtEnd).toBeCloseTo(rk4, 8);
    }
  });

  test('Euler underestimates convex y\' = 0.55y (y0 > 0) and halving h roughly halves global error', () => {
    const resCoarse = computeEulerPath('exp', 0, 0.35, 0.8, 4.0);
    const resHalf = computeEulerPath('exp', 0, 0.35, 0.4, 4.0);
    const resFine = computeEulerPath('exp', 0, 0.35, 0.2, 4.0);
    const resFinest = computeEulerPath('exp', 0, 0.35, 0.1, 4.0);

    expect(resCoarse.xEnd).toBeCloseTo(4.0, 8);
    expect(resHalf.xEnd).toBeCloseTo(4.0, 8);
    expect(resFine.xEnd).toBeCloseTo(4.0, 8);
    expect(resFinest.xEnd).toBeCloseTo(4.0, 8);

    // Convexity implies Euler stays strictly below exact solution
    expect(resCoarse.yEulerEnd).toBeLessThan(resCoarse.yExactEnd);
    expect(resHalf.yEulerEnd).toBeLessThan(resHalf.yExactEnd);

    // O(h) convergence: error ratio between h and h/2 approaches 2 as h shrinks
    const ratio1 = resCoarse.globalError / resHalf.globalError;
    const ratio2 = resHalf.globalError / resFine.globalError;
    const ratio3 = resFine.globalError / resFinest.globalError;
    expect(ratio1).toBeGreaterThan(1.5);
    expect(ratio2).toBeGreaterThan(1.7);
    expect(ratio3).toBeGreaterThan(1.85);
    expect(ratio3).toBeLessThan(2.15);
  });

  test('saddle preset preserves exact straight-line asymptote y = x - 1', () => {
    const res = computeEulerPath('saddle', -1, -2, 0.5, 4.0);
    // Starting on y = x - 1: slope is x - (x - 1) = 1 everywhere, so Euler hits exact!
    expect(res.yEulerEnd).toBeCloseTo(3.0, 8);
    expect(res.globalError).toBeLessThan(1e-8);
  });

  test('clamping and direction field builders produce valid geometry', () => {
    const p = clampInitialPoint(10, -10);
    expect(p.x0).toBeLessThanOrEqual(EULER_BOUNDS.xMax - 1.0);
    expect(p.y0).toBeGreaterThanOrEqual(EULER_BOUNDS.yMin + 0.2);

    expect(clampStepSize(0.01)).toBe(0.1);
    expect(clampStepSize(2.5)).toBe(1.0);

    const transform = createPlotTransform(EULER_BOUNDS, 800, 550);
    for (const preset of EULER_PRESETS) {
      const field = buildDirectionField(preset.id, transform, 15, 13, 9.5);
      expect(field).toHaveLength(15 * 13);
      const curve = sampleExactCurve(preset.id, preset.defaultX0, preset.defaultY0, -2.5, 4.0, 80);
      expect(curve).toHaveLength(81);
    }
  });
});

test('half steps use the field at the first landing and reach the same target', () => {
  const whole = computeEulerPath('saddle', 0, 2, 1, 1);
  const halves = computeEulerPath('saddle', 0, 2, 0.5, 1);
  expect(whole.yEulerEnd).toBe(0);
  expect(halves.points[1]).toEqual({ x: 0.5, y: 1 });
  expect(halves.yEulerEnd).toBe(0.75);
  expect(halves.globalError).toBeLessThan(whole.globalError);
  for (const span of [1, 3]) {
    for (const h of [1, 0.5, 0.25, 0.1]) {
      const run = computeEulerPath('wave', -0.7, 2, h, span - 0.7);
      expect(run.steps).toBe(span / h);
      expect(run.xEnd).toBeCloseTo(span - 0.7, 10);
    }
  }
});
