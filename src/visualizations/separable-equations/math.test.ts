import { describe, expect, test } from 'bun:test';
import { createPlotTransform } from '../shared/plot';
import {
  SEPARABLE_BOUNDS,
  SEPARABLE_PRESETS,
  buildSiblingCurves,
  buildSlopeFieldSegments,
  clampInitialPoint,
  computeDomainInfo,
  evalSeparableSlope,
  evalSeparableSolution,
  sampleSeparableCurve,
} from './math';

describe('separable-equations math', () => {
  test('all analytic solutions pass through (x0, y0) and satisfy y\' = f(x, y) on their connected domain', () => {
    const cases = [
      { id: 'equilibrium-band' as const, x0: 0, y0: 0.5, xs: [-2.0, 0, 1.5, 3.0] },
      { id: 'equilibrium-band' as const, x0: 0.5, y0: 2.6, xs: [0.5, 1.5, 3.0] },
      { id: 'equilibrium-band' as const, x0: 0, y0: -0.6, xs: [-2.0, -0.5, 0, 0.2] },
      { id: 'blow-up' as const, x0: 0, y0: 1.1, xs: [-2.0, 0, 1.0, 1.7] },
      { id: 'blow-up' as const, x0: 0.5, y0: -1.0, xs: [-1.0, 0.5, 2.5] },
      { id: 'sine-sep' as const, x0: 0, y0: 0.4, xs: [-2.0, 0, 1.2, 2.5] },
      { id: 'sine-sep' as const, x0: 0, y0: -1.5, xs: [-1.0, 0, 1.0] },
      { id: 'sine-sep' as const, x0: 1.4, y0: 1.6, xs: [1.4, 2.2, 3.0] },
    ];

    const h = 1e-6;
    for (const c of cases) {
      expect(evalSeparableSolution(c.id, c.x0, c.y0, c.x0)).toBeCloseTo(c.y0, 10);
      for (const x of c.xs) {
        const y = evalSeparableSolution(c.id, c.x0, c.y0, x);
        expect(y).not.toBeNull();
        const yPlus = evalSeparableSolution(c.id, c.x0, c.y0, x + h)!;
        const yMinus = evalSeparableSolution(c.id, c.x0, c.y0, x - h)!;
        const numDeriv = (yPlus - yMinus) / (2 * h);
        expect(numDeriv).toBeCloseTo(evalSeparableSlope(c.id, x, y!), 5);
      }
    }
  });

  test('equilibria remain constant for all x across every preset', () => {
    for (const preset of SEPARABLE_PRESETS) {
      for (const eq of preset.equilibria) {
        const domain = computeDomainInfo(preset.id, 0.7, eq);
        expect(domain.isEquilibrium).toBe(true);
        expect(domain.asymptotes).toHaveLength(0);
        for (const x of [-2.5, 0, 2.5]) {
          expect(evalSeparableSolution(preset.id, 0.7, eq, x)).toBeCloseTo(eq, 10);
          expect(evalSeparableSlope(preset.id, x, eq)).toBeCloseTo(0, 10);
        }
      }
    }
  });

  test('equilibrium-band traps (0, 2) solutions strictly inside (0, 2)', () => {
    for (const x of [-10, -2, 0, 2, 10]) {
      const y = evalSeparableSolution('equilibrium-band', 0, 0.5, x)!;
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(2);
    }
  });

  test('blow-up computes finite-time asymptote x* = x0 + 1/(0.45*y0) and returns null past x*', () => {
    const x0 = 0;
    const y0 = 1.1;
    const expectedXStar = x0 + 1 / (0.45 * y0);
    const domain = computeDomainInfo('blow-up', x0, y0);
    expect(domain.asymptotes).toHaveLength(1);
    expect(domain.asymptotes[0]).toBeCloseTo(expectedXStar, 10);

    // Raising y0 moves blow-up wall closer to x0
    const higher = computeDomainInfo('blow-up', x0, 2.2);
    expect(higher.asymptotes[0]).toBeLessThan(domain.asymptotes[0]);

    // Evaluating past the blow-up wall returns null (connected branch only)
    expect(evalSeparableSolution('blow-up', x0, y0, expectedXStar + 0.5)).toBeNull();
    expect(evalSeparableSolution('blow-up', x0, y0, expectedXStar - 0.05)).toBeGreaterThan(10);
  });

  test('snapToEquilibrium snaps within threshold and slope field / siblings render cleanly', () => {
    const snapped = clampInitialPoint('equilibrium-band', 0.4, 1.97, true);
    expect(snapped.y0).toBe(2);

    const transform = createPlotTransform(SEPARABLE_BOUNDS, 800, 550);
    for (const preset of SEPARABLE_PRESETS) {
      const field = buildSlopeFieldSegments(preset.id, transform, 15, 13, 9.5);
      expect(field).toHaveLength(15 * 13);
      const siblings = buildSiblingCurves(preset.id);
      expect(siblings).toHaveLength(5);
      const curve = sampleSeparableCurve(preset.id, preset.defaultX0, preset.defaultY0);
      expect(curve.length).toBeGreaterThan(20);
    }
  });
});
