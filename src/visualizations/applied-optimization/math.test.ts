import { describe, expect, test } from 'bun:test';
import {
  OPTIMIZATION_PRESETS,
  evaluateOptimization,
  getOptimizationPreset,
  sampleObjectiveCurve,
  sampleParabolaForInscribed,
} from './math';

describe('applied-optimization math', () => {
  test('open-box optimum occurs at 3 - sqrt(21)/3 with zero derivative and concave-down second derivative', () => {
    const meta = getOptimizationPreset('open-box');
    const evalOpt = evaluateOptimization('open-box', meta.xOpt);

    expect(meta.xOpt).toBeCloseTo(1.47247476, 6);
    expect(evalOpt.derivative).toBeCloseTo(0, 8);
    expect(evalOpt.secondDerivative).toBeLessThan(0);
    expect(evalOpt.value).toBeCloseTo(52.51377, 4);
    expect(evalOpt.primaryDim).toBeCloseTo(10 - 2 * meta.xOpt, 8);
    expect(evalOpt.secondaryDim).toBeCloseTo(8 - 2 * meta.xOpt, 8);
    expect(evalOpt.isNearOptimum).toBe(true);

    // Boundary endpoints give zero volume
    expect(evaluateOptimization('open-box', 0).value).toBeCloseTo(0, 8);
    expect(evaluateOptimization('open-box', 4).value).toBeCloseTo(0, 8);
  });

  test('inscribed-rect optimum occurs at x = 2/sqrt(3) with A(x*) = 32/(3*sqrt(3))', () => {
    const meta = getOptimizationPreset('inscribed-rect');
    const evalOpt = evaluateOptimization('inscribed-rect', meta.xOpt);

    expect(meta.xOpt).toBeCloseTo(2 / Math.sqrt(3), 8);
    expect(evalOpt.derivative).toBeCloseTo(0, 8);
    expect(evalOpt.secondDerivative).toBeLessThan(0);
    expect(evalOpt.value).toBeCloseTo(32 / (3 * Math.sqrt(3)), 6);
    expect(evalOpt.primaryDim).toBeCloseTo(2 * meta.xOpt, 8);
    expect(evalOpt.secondaryDim).toBeCloseTo(4 - meta.xOpt * meta.xOpt, 8);
  });

  test('river-fence optimum achieves 2:1 aspect ratio at x = 30, w = 60, A = 1800', () => {
    const meta = getOptimizationPreset('river-fence');
    const evalOpt = evaluateOptimization('river-fence', meta.xOpt);

    expect(meta.xOpt).toBe(30);
    expect(evalOpt.derivative).toBeCloseTo(0, 8);
    expect(evalOpt.secondDerivative).toBe(-4);
    expect(evalOpt.primaryDim).toBe(60);
    expect(evalOpt.secondaryDim).toBe(30);
    expect(evalOpt.primaryDim / evalOpt.secondaryDim).toBeCloseTo(2, 8);
    expect(evalOpt.value).toBe(1800);
  });

  test('evaluateOptimization clamps out-of-domain values and samples curve cleanly', () => {
    for (const preset of OPTIMIZATION_PRESETS) {
      const below = evaluateOptimization(preset.id, preset.xMin - 10);
      expect(below.x).toBe(preset.xMin);

      const above = evaluateOptimization(preset.id, preset.xMax + 10);
      expect(above.x).toBe(preset.xMax);

      const samples = sampleObjectiveCurve(preset.id, 100);
      expect(samples).toHaveLength(101);
      for (const pt of samples) {
        expect(pt.y).toBeLessThanOrEqual(preset.optValue + 1e-6);
      }
    }

    const parabola = sampleParabolaForInscribed(40);
    expect(parabola).toHaveLength(41);
    const mid = parabola[20];
    expect(mid.x).toBeCloseTo(0, 8);
    expect(mid.y).toBeCloseTo(4, 8);
  });
});
