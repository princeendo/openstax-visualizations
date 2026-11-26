import { describe, expect, test } from 'bun:test';
import { createPlotTransform } from '../shared/plot';
import {
  ANTIDERIVATIVE_BOUNDS,
  ANTIDERIVATIVE_PRESETS,
  buildSlopeFieldSegments,
  computeConstantC,
  evalAntiderivative,
  evalBaseAntiderivative,
  evalDerivative,
  sampleAntiderivativeCurve,
} from './math';

describe('antiderivatives-family math', () => {
  test('numerical derivative of F_base(x) + C matches f(x) identically for every preset and C', () => {
    const h = 1e-6;
    const xs = [-1.8, -0.4, 0, 0.7, 1.9];
    const constants = [-2.5, 0, 1.75];

    for (const preset of ANTIDERIVATIVE_PRESETS) {
      for (const x of xs) {
        const expectedSlope = evalDerivative(preset.id, x);
        for (const c of constants) {
          const numDeriv =
            (evalAntiderivative(preset.id, x + h, c) - evalAntiderivative(preset.id, x - h, c)) /
            (2 * h);
          expect(numDeriv).toBeCloseTo(expectedSlope, 5);
        }
      }
    }
  });

  test('computeConstantC pins F(x0) = y0 exactly, including non-zero F_base(0) for exp', () => {
    for (const preset of ANTIDERIVATIVE_PRESETS) {
      const x0 = 0.8;
      const y0 = -1.1;
      const c = computeConstantC(preset.id, x0, y0);
      expect(evalAntiderivative(preset.id, x0, c)).toBeCloseTo(y0, 10);
    }

    // For exp preset, F_base(0) = 1.4, so F(0) = 1 requires C = -0.4
    const cExp = computeConstantC('exp', 0, 1);
    expect(evalBaseAntiderivative('exp', 0)).toBeCloseTo(1.4, 10);
    expect(cExp).toBeCloseTo(-0.4, 10);
    expect(evalAntiderivative('exp', 0, cExp)).toBeCloseTo(1, 10);
  });

  test('slope field ticks in the same vertical column share the exact same slope', () => {
    const transform = createPlotTransform(ANTIDERIVATIVE_BOUNDS, 800, 550);
    const segments = buildSlopeFieldSegments('cubic', transform, 15, 13, 10);
    expect(segments).toHaveLength(15 * 13);

    // First 13 segments belong to column c = 0
    const col0Slope = segments[0].slope;
    for (let r = 0; r < 13; r++) {
      expect(segments[r].wx).toBeCloseTo(segments[0].wx, 10);
      expect(segments[r].slope).toBeCloseTo(col0Slope, 10);
      const len = Math.hypot(segments[r].x2 - segments[r].x1, segments[r].y2 - segments[r].y1);
      expect(len).toBeCloseTo(20, 6);
    }
  });

  test('curve sampler returns ordered points across bounds', () => {
    const pts = sampleAntiderivativeCurve('sine', 1.25, -3.4, 3.4, 100);
    expect(pts).toHaveLength(101);
    expect(pts[0].x).toBeCloseTo(-3.4, 8);
    expect(pts[100].x).toBeCloseTo(3.4, 8);
  });
});
