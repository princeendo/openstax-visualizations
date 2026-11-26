import { describe, expect, test } from 'bun:test';
import {
  EXP_K_MIN_ABS,
  evaluateExpAsymptote,
  evaluateExpIntegrand,
  evaluateExpIntegral,
  evaluateExpLogSummary,
  evaluateLnIntegral,
  evaluateReciprocal,
  sampleLnCurve,
  sampleReciprocalCurve,
  sanitizeRateK,
} from './math';

function simpson(fn: (t: number) => number, a: number, b: number, n = 200): number {
  if (Math.abs(b - a) < 1e-12) return 0;
  const h = (b - a) / n;
  let s = fn(a) + fn(b);
  for (let i = 1; i < n; i += 1) {
    s += (i % 2 === 0 ? 2 : 4) * fn(a + i * h);
  }
  return (h / 3) * s;
}

describe('exp-log-integrals math', () => {
  test('ln(x) as integral of 1/t from 1 to x matches key values and numerical integral', () => {
    expect(evaluateLnIntegral(1)).toBe(0);
    expect(evaluateLnIntegral(Math.E)!).toBeCloseTo(1, 12);
    expect(evaluateLnIntegral(0.25)!).toBeCloseTo(-Math.log(4), 12);
    expect(evaluateLnIntegral(0)).toBeNull();
    expect(evaluateLnIntegral(-1)).toBeNull();

    for (const x of [0.25, 0.5, 1.0, 2.0, Math.E, 4.5]) {
      const exact = evaluateLnIntegral(x)!;
      const numeric = simpson((t) => evaluateReciprocal(t)!, 1, x, 300);
      expect(exact).toBeCloseTo(numeric, 6);
    }
  });

  test('backward sweep 0 < x < 1 flags isBackward and negative area', () => {
    const backward = evaluateExpLogSummary('ln', 0.25, 1);
    expect(backward.isBackward).toBe(true);
    expect(backward.signedArea).toBeLessThan(0);
    expect(backward.signedArea).toBeCloseTo(-Math.log(4), 10);

    const forward = evaluateExpLogSummary('ln', Math.E, 1);
    expect(forward.isBackward).toBe(false);
    expect(forward.signedArea).toBeCloseTo(1, 10);
  });

  test('exponential area (e^(kx)-1)/k matches numerical integral and asymptote for k < 0', () => {
    for (const k of [-1.0, -0.5, 0.4, 1.0]) {
      for (const x of [-1.2, 0, 0.8, 2.2]) {
        const exact = evaluateExpIntegral(k, x);
        const numeric = simpson((t) => evaluateExpIntegrand(k, t), 0, x, 240);
        expect(exact).toBeCloseTo(numeric, 7);
      }
    }

    // Asymptote for negative k
    expect(evaluateExpAsymptote(-0.8)).toBeCloseTo(1.25, 10);
    expect(evaluateExpAsymptote(0.8)).toBeNull();

    // Limit as x -> large for k < 0 approaches -1/k
    const k = -0.8;
    const asym = evaluateExpAsymptote(k)!;
    const farArea = evaluateExpIntegral(k, 12);
    expect(farArea).toBeLessThan(asym);
    expect(asym - farArea).toBeLessThan(1e-4);
  });

  test('sanitizeRateK keeps k nonzero and within [-1.2, 1.2]', () => {
    expect(sanitizeRateK(0)).toBe(EXP_K_MIN_ABS);
    expect(sanitizeRateK(-0.02)).toBe(-EXP_K_MIN_ABS);
    expect(sanitizeRateK(0.05)).toBe(EXP_K_MIN_ABS);
    expect(sanitizeRateK(3)).toBe(1.2);
    expect(sanitizeRateK(-3)).toBe(-1.2);
    // Degenerate zero limit in evaluateExpIntegral remains safe
    expect(evaluateExpIntegral(0, 1.5)).toBeCloseTo(1.5, 10);
  });

  test('curve samplers handle domain boundary t > 0 cleanly', () => {
    const recPts = sampleReciprocalCurve(-0.2, 5.4, 100);
    const lnPts = sampleLnCurve(-0.2, 5.4, 100);
    expect(Number.isNaN(recPts[0].y)).toBe(true);
    expect(Number.isNaN(lnPts[0].y)).toBe(true);
    expect(Number.isFinite(recPts[recPts.length - 1].y)).toBe(true);
    expect(Number.isFinite(lnPts[lnPts.length - 1].y)).toBe(true);
  });
});
