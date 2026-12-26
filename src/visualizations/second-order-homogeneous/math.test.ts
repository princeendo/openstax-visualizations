import { describe, expect, test } from 'bun:test';
import {
  INITIAL_Y0,
  classifyDampingRegime,
  computeCharacteristicRoots,
  computeCriticalDamping,
  evaluateHomogeneousSolution,
  evaluateParamsFromRootDrag,
  sampleEnvelopeCurves,
  sampleHomogeneousTimeSeries,
} from './math';

function numericalSecondDeriv(t: number, b: number, c: number, h = 1e-4): number {
  const ym = evaluateHomogeneousSolution(t - h, b, c).y;
  const y0 = evaluateHomogeneousSolution(t, b, c).y;
  const yp = evaluateHomogeneousSolution(t + h, b, c).y;
  return (yp - 2 * y0 + ym) / (h * h);
}

describe('second-order-homogeneous math', () => {
  test('classifies undamped, underdamped, critical, and overdamped regimes accurately', () => {
    expect(classifyDampingRegime(0, 4)).toBe('undamped');
    expect(classifyDampingRegime(1.5, 4)).toBe('underdamped');
    expect(classifyDampingRegime(4.0, 4)).toBe('critical');
    expect(classifyDampingRegime(4.5, 4)).toBe('overdamped');

    const critB = computeCriticalDamping(2.5);
    expect(classifyDampingRegime(critB, 2.5)).toBe('critical');
  });

  test('characteristic roots satisfy Vieta identities r1 + r2 = -b and r1 * r2 = c', () => {
    const cases: Array<[number, number]> = [
      [0, 2.5],
      [1.2, 3.0],
      [2 * Math.sqrt(2.5), 2.5],
      [4.5, 2.0],
    ];

    for (const [b, c] of cases) {
      const info = computeCharacteristicRoots(b, c);
      const sumRe = info.r1.re + info.r2.re;
      const sumIm = info.r1.im + info.r2.im;
      const prodRe = info.r1.re * info.r2.re - info.r1.im * info.r2.im;
      const prodIm = info.r1.re * info.r2.im + info.r1.im * info.r2.re;

      expect(sumRe).toBeCloseTo(-b, 6);
      expect(sumIm).toBeCloseTo(0, 6);
      expect(prodRe).toBeCloseTo(c, 6);
      expect(prodIm).toBeCloseTo(0, 6);
    }
  });

  test("solutions satisfy initial conditions and y'' + b y' + c y = 0 across all regimes", () => {
    const cases: Array<[number, number]> = [
      [0, 3.2],
      [0.9, 3.2],
      [2 * Math.sqrt(3.2), 3.2],
      [4.2, 1.5],
    ];

    for (const [b, c] of cases) {
      const s0 = evaluateHomogeneousSolution(0, b, c);
      expect(s0.y).toBeCloseTo(INITIAL_Y0, 6);
      expect(s0.yp).toBeCloseTo(0, 6);

      for (const t of [0.8, 2.5, 5.1]) {
        const s = evaluateHomogeneousSolution(t, b, c);
        const ypp = numericalSecondDeriv(t, b, c);
        const residual = ypp + b * s.yp + c * s.y;
        expect(Math.abs(residual)).toBeLessThan(1e-3);
      }
    }
  });

  test('underdamped envelope tightly bounds y(t) and disappears when critical/overdamped', () => {
    const underSamples = sampleHomogeneousTimeSeries(0.8, 2.5, 10, 200);
    for (const pt of underSamples) {
      const sol = evaluateHomogeneousSolution(pt.x, 0.8, 2.5);
      expect(sol.envelope).not.toBeNull();
      expect(Math.abs(sol.y)).toBeLessThanOrEqual((sol.envelope ?? 0) + 1e-9);
    }
    expect(sampleEnvelopeCurves(0.8, 2.5)).not.toBeNull();
    expect(sampleEnvelopeCurves(2 * Math.sqrt(2.5), 2.5)).toBeNull();
    expect(sampleEnvelopeCurves(4.5, 2.5)).toBeNull();
  });

  test('critical damping returns fastest without crossing zero for y0 > 0, v0 = 0', () => {
    const c = 2.5;
    const critB = computeCriticalDamping(c);
    const critSeries = sampleHomogeneousTimeSeries(critB, c, 10, 200);
    for (const pt of critSeries) {
      expect(pt.y).toBeGreaterThanOrEqual(-1e-9);
    }

    // Overdamped decays more slowly than critical at later times due to slower root
    const overY = evaluateHomogeneousSolution(4.0, critB + 1.4, c).y;
    const critY = evaluateHomogeneousSolution(4.0, critB, c).y;
    expect(overY).toBeGreaterThan(critY);
  });

  test('dragging complex root recovers b and c consistently', () => {
    const { b, c } = evaluateParamsFromRootDrag(-0.6, 1.8, 0.8, 2.5);
    expect(b).toBeCloseTo(1.2, 6);
    expect(c).toBeCloseTo(0.36 + 3.24, 6);
  });
});

import { criticalCrossing } from './math';
test('a shared push can reverse the no-crossing conclusion', () => {
  for (const b of [2, 4]) {
    const start = evaluateHomogeneousSolution(0, b, 1, 2, -5);
    expect(start.yp).toBeCloseTo(-5, 11);
    expect(start.y).toBe(2);
  }
  expect(criticalCrossing(1, -2)).toBeNull();
  expect(criticalCrossing(1, -5)).toBeCloseTo(2 / 3, 11);
  expect(evaluateHomogeneousSolution(1, 2, 1, 2, -5).y).toBeLessThan(0);
  expect(evaluateHomogeneousSolution(1, 4, 1, 2, -5).y).toBeGreaterThan(0);
  expect(evaluateParamsFromRootDrag(-4, 0, 4, 1).b).toBeCloseTo(4.25, 10);
});
