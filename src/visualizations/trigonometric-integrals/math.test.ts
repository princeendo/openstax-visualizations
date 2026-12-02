import { describe, expect, test } from 'bun:test';
import {
  TRIG_INTEGRAL_PRESETS,
  TWO_PI,
  evaluateTrigIntegralExact,
  evaluateTrigIntegralState,
  evaluateTrigIntegrand,
} from './math';

function simpsonIntegrate(fn: (x: number) => number, a: number, b: number, n = 400): number {
  const evenN = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / evenN;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < evenN; i += 1) {
    sum += (i % 2 === 0 ? 2 : 4) * fn(a + i * h);
  }
  return (h / 3) * sum;
}

describe('trigonometric-integrals math', () => {
  test('closed-form integrals match Simpson numerical integration across all presets and bounds', () => {
    const testBounds = [0.4, Math.PI / 2, 2.3, Math.PI, 4.7, TWO_PI];
    for (const preset of TRIG_INTEGRAL_PRESETS) {
      for (const b of testBounds) {
        const exact = evaluateTrigIntegralExact(preset.id, b);
        const numeric = simpsonIntegrate((x) => evaluateTrigIntegrand(preset.id, x), 0, b);
        expect(Math.abs(exact - numeric)).toBeLessThan(1e-7);
      }
    }
  });

  test('half-angle identity values hold pointwise for sin^2, cos^2, and sin^2*cos^2', () => {
    for (let x = 0; x <= TWO_PI; x += 0.31) {
      expect(evaluateTrigIntegrand('sin-squared', x)).toBeCloseTo(
        0.5 - 0.5 * Math.cos(2 * x),
        10,
      );
      expect(evaluateTrigIntegrand('cos-squared', x)).toBeCloseTo(
        0.5 + 0.5 * Math.cos(2 * x),
        10,
      );
      expect(evaluateTrigIntegrand('sin2-cos2', x)).toBeCloseTo(
        (1 - Math.cos(4 * x)) / 8,
        10,
      );
    }
  });

  test('full period [0, 2pi] integrates cleanly to midline * 2pi', () => {
    const sin2 = evaluateTrigIntegralState('sin-squared', TWO_PI);
    expect(sin2.integral).toBeCloseTo(Math.PI, 10);
    expect(sin2.averageValue).toBeCloseTo(0.5, 10);
    expect(sin2.oscillationResidual).toBeCloseTo(0, 10);

    const cos2 = evaluateTrigIntegralState('cos-squared', TWO_PI);
    expect(cos2.integral).toBeCloseTo(Math.PI, 10);
    expect(cos2.averageValue).toBeCloseTo(0.5, 10);

    const sin3 = evaluateTrigIntegralState('sin-cubed', TWO_PI);
    expect(sin3.integral).toBeCloseTo(0, 10);
    expect(sin3.averageValue).toBeCloseTo(0, 10);

    const sin2cos2 = evaluateTrigIntegralState('sin2-cos2', TWO_PI);
    expect(sin2cos2.integral).toBeCloseTo(Math.PI / 4, 10);
    expect(sin2cos2.averageValue).toBeCloseTo(0.125, 10);
    expect(sin2cos2.oscillationResidual).toBeCloseTo(0, 10);
  });

  test('sin^3(x) achieves exact 4/3 on [0, pi] via u = cos(x) substitution', () => {
    const halfPeriod = evaluateTrigIntegralState('sin-cubed', Math.PI);
    expect(halfPeriod.integral).toBeCloseTo(4 / 3, 10);
  });
});
