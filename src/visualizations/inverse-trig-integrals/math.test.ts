import { describe, expect, test } from 'bun:test';
import {
  ARCSIN_X_MAX,
  ARCSIN_X_MIN,
  ARCTAN_X_MAX,
  ARCTAN_X_MIN,
  buildAngleSectorPath,
  buildArcPath,
  clampXForPreset,
  evaluateArcsinIntegrand,
  evaluateArctanIntegrand,
  evaluateInverseTrigSummary,
  matchPiFractionLabel,
  sampleArcsinCurve,
  sampleArctanCurve,
} from './math';

function simpson(fn: (t: number) => number, a: number, b: number, n = 400): number {
  if (Math.abs(b - a) < 1e-12) return 0;
  const h = (b - a) / n;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < n; i += 1) {
    sum += (i % 2 === 0 ? 2 : 4) * fn(a + i * h);
  }
  return (h / 3) * sum;
}

describe('inverse-trig-integrals math', () => {
  test('arcsin integral from 0 to x equals arcsin(x) and matches numerical integration', () => {
    const half = evaluateInverseTrigSummary('arcsin', 0.5);
    expect(half.theta).toBeCloseTo(Math.PI / 6, 12);
    expect(half.thetaDegrees).toBeCloseTo(30, 10);
    expect(half.hypotenuse).toBe(1);
    expect(half.adjacent).toBeCloseTo(Math.sqrt(3) / 2, 12);

    for (const x of [-0.85, -0.5, 0, 0.5, 0.75, 0.92]) {
      const summary = evaluateInverseTrigSummary('arcsin', x);
      const numeric = simpson((t) => evaluateArcsinIntegrand(t)!, 0, x, 400);
      expect(summary.theta).toBeCloseTo(numeric, 7);
    }
  });

  test('arctan integral from 0 to x equals arctan(x) and approaches pi/2', () => {
    const unit = evaluateInverseTrigSummary('arctan', 1);
    expect(unit.theta).toBeCloseTo(Math.PI / 4, 12);
    expect(unit.hypotenuse).toBeCloseTo(Math.SQRT2, 12);

    for (const x of [-3.5, -1.0, 0, 1.0, 2.5, 4.0]) {
      const summary = evaluateInverseTrigSummary('arctan', x);
      const numeric = simpson((t) => evaluateArctanIntegrand(t), 0, x, 400);
      expect(summary.theta).toBeCloseTo(numeric, 7);
    }

    const far = evaluateInverseTrigSummary('arctan', 4.0);
    expect(far.theta).toBeLessThan(Math.PI / 2);
    expect(Math.PI / 2 - far.theta).toBeCloseTo(Math.atan(0.25), 10);
  });

  test('negative x flips both angle and signed area cleanly', () => {
    const negSin = evaluateInverseTrigSummary('arcsin', -0.5);
    const posSin = evaluateInverseTrigSummary('arcsin', 0.5);
    expect(negSin.isNegative).toBe(true);
    expect(negSin.theta).toBeCloseTo(-posSin.theta, 12);

    const negTan = evaluateInverseTrigSummary('arctan', -1.0);
    expect(negTan.isNegative).toBe(true);
    expect(negTan.theta).toBeCloseTo(-Math.PI / 4, 12);
  });

  test('arcsin integrand returns null at and beyond ±1 singularities', () => {
    expect(evaluateArcsinIntegrand(1)).toBeNull();
    expect(evaluateArcsinIntegrand(-1)).toBeNull();
    expect(evaluateArcsinIntegrand(1.2)).toBeNull();
    expect(evaluateArcsinIntegrand(0)).toBe(1);
  });

  test('clamping, pi-fraction matching, arc paths, and curve samplers work cleanly', () => {
    expect(clampXForPreset('arcsin', 2)).toBe(ARCSIN_X_MAX);
    expect(clampXForPreset('arcsin', -2)).toBe(ARCSIN_X_MIN);
    expect(clampXForPreset('arctan', 10)).toBe(ARCTAN_X_MAX);
    expect(clampXForPreset('arctan', -10)).toBe(ARCTAN_X_MIN);

    expect(matchPiFractionLabel(Math.PI / 6)).toBe('π/6');
    expect(matchPiFractionLabel(-Math.PI / 4)).toBe('−π/4');
    expect(matchPiFractionLabel(0.41)).toBeNull();

    expect(buildAngleSectorPath(100, 100, 40, 0)).toBe('');
    expect(buildAngleSectorPath(100, 100, 40, Math.PI / 6)).toContain('A 40 40');
    expect(buildArcPath(100, 100, 40, -Math.PI / 4)).toContain('A 40 40');

    expect(sampleArcsinCurve(60).every((p) => Number.isFinite(p.y))).toBe(true);
    expect(sampleArctanCurve(-4, 4, 60).every((p) => Number.isFinite(p.y))).toBe(true);
  });
});
