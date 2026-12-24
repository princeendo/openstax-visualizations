import { describe, expect, test } from 'bun:test';
import { createPlotTransform } from '../shared/plot';
import {
  trialPath,
  DIFF_EQ_BASICS_BOUNDS,
  DIFF_EQ_BASICS_PRESETS,
  buildGhostFamilyCurves,
  buildScreenTangentSegment,
  buildSlopeFieldSegments,
  clampInitialPoint,
  evalFieldSlope,
  evalSolution,
  evalSolutionDerivative,
  sampleSolutionCurve,
} from './math';

describe('diff-eq-basics math', () => {
  test('particular solution passes through (x0, y0) and satisfies y\'(x) = F(x, y(x)) for every preset', () => {
    const cases = [
      { preset: 'exp-growth' as const, x0: 0.4, y0: 1.3, xs: [-1.5, 0, 0.4, 1.8] },
      { preset: 'exp-growth' as const, x0: -0.5, y0: 0, xs: [-2.0, 0, 2.0] },
      { preset: 'circle-slope' as const, x0: 1.2, y0: 1.6, xs: [-1.5, -0.4, 0, 1.2, 1.8] },
      { preset: 'circle-slope' as const, x0: -0.9, y0: -1.4, xs: [-1.2, 0, 0.9] },
      { preset: 'linear-decay' as const, x0: -1.4, y0: 1.6, xs: [-2.0, -1.4, 0, 1.5, 2.6] },
    ];

    for (const c of cases) {
      expect(evalSolution(c.preset, c.x0, c.y0, c.x0)).toBeCloseTo(c.y0, 10);
      for (const x of c.xs) {
        const y = evalSolution(c.preset, c.x0, c.y0, x);
        expect(y).not.toBeNull();
        const lhs = evalSolutionDerivative(c.preset, c.x0, c.y0, x);
        const rhs = evalFieldSlope(c.preset, x, y!);
        expect(lhs).not.toBeNull();
        expect(rhs).not.toBeNull();
        expect(lhs!).toBeCloseTo(rhs!, 10);

        // Also cross-check against central finite difference
        const h = 1e-6;
        const yPlus = evalSolution(c.preset, c.x0, c.y0, x + h);
        const yMinus = evalSolution(c.preset, c.x0, c.y0, x - h);
        if (yPlus !== null && yMinus !== null) {
          const numDeriv = (yPlus - yMinus) / (2 * h);
          expect(lhs!).toBeCloseTo(numDeriv, 5);
        }
      }
    }
  });

  test('circle-slope returns null outside [-R, R] and perpendicular radial dot product is zero', () => {
    const x0 = 1.2;
    const y0 = 1.6; // R = 2.0
    expect(evalSolution('circle-slope', x0, y0, 2.5)).toBeNull();
    expect(evalSolution('circle-slope', x0, y0, -2.5)).toBeNull();
    expect(evalSolution('circle-slope', x0, y0, 2.0)).toBeCloseTo(0, 8);
    expect(evalFieldSlope('circle-slope', 1.5, 0)).toBeNull();

    // Radius vector (x, y) dotted with tangent vector (1, y') must vanish
    const slope = evalFieldSlope('circle-slope', x0, y0)!;
    expect(x0 * 1 + y0 * slope).toBeCloseTo(0, 10);
  });

  test('linear-decay has exact invariant line y = x - 1 and attracts all solutions', () => {
    // Starting on y = x - 1 stays on y = x - 1
    expect(evalSolution('linear-decay', 0, -1, 2.5)).toBeCloseTo(1.5, 10);
    // Starting off the line converges exponentially to y = x - 1 as x grows
    const yOff = evalSolution('linear-decay', -1, 2.0, 10)!;
    expect(Math.abs(yOff - (10 - 1))).toBeLessThan(1e-3);
  });

  test('ghost families have 5 curves and slope field ticks have uniform screen length', () => {
    const transform = createPlotTransform(DIFF_EQ_BASICS_BOUNDS, 800, 550);
    for (const preset of DIFF_EQ_BASICS_PRESETS) {
      const ghosts = buildGhostFamilyCurves(preset.id, DIFF_EQ_BASICS_BOUNDS);
      expect(ghosts).toHaveLength(5);

      const segs = buildSlopeFieldSegments(preset.id, transform, 15, 13, 9.5);
      expect(segs.length).toBeGreaterThan(150);
      for (const s of segs) {
        const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
        expect(len).toBeCloseTo(19, 6);
      }

      const curve = sampleSolutionCurve(preset.id, preset.defaultX0, preset.defaultY0);
      expect(curve.length).toBeGreaterThan(50);
    }

    const tan = buildScreenTangentSegment(1.2, 1.6, -0.75, transform, 70);
    expect(Math.hypot(tan.x2 - tan.x1, tan.y2 - tan.y1)).toBeCloseTo(140, 6);
  });

  test('clampInitialPoint keeps circle-slope away from singular y = 0', () => {
    const clamped = clampInitialPoint('circle-slope', 1.0, 0.01);
    expect(Math.abs(clamped.y0)).toBeGreaterThanOrEqual(0.15);
  });
});

test('a tangent can fail away from its start or solve the whole equation', () => {
  const line = trialPath('exp-growth', 0, 1, true);
  expect(line.find(p => p.x === 1)?.required).toBeCloseTo(0.96);
  expect(line.find(p => p.x === 1)?.slope).toBeCloseTo(0.6);
  for (const p of trialPath('linear-decay', 0, -1, true)) expect(p.required).toBeCloseTo(p.slope);
  for (const preset of DIFF_EQ_BASICS_PRESETS) {
    for (const p of trialPath(preset.id, preset.defaultX0, preset.defaultY0, false)) {
      expect(p.required).toBeCloseTo(p.slope);
    }
  }
});
