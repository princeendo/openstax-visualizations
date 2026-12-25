import { describe, expect, test } from 'bun:test';
import {
  buildIteratedIntegralTex,
  evaluateInnerStripIntegral,
  exactGeneralIntegral,
  GENERAL_REGIONS,
  numericalIteratedIntegral,
  sampleBoundaryCurves,
  sampleRegionPolygon,
  type1BoundsAtX,
  type2BoundsAtY,
} from './math';

describe('double-integral-general math', () => {
  test('Type I and Type II numerical iterated integrals agree with exact analytical values', () => {
    for (const region of GENERAL_REGIONS) {
      for (const integrand of ['one', 'x-plus-y'] as const) {
        const exact = exactGeneralIntegral(region.id, integrand);
        const type1 = numericalIteratedIntegral(region.id, 'type-1', integrand, 600);
        const type2 = numericalIteratedIntegral(region.id, 'type-2', integrand, 600);

        expect(Math.abs(type1 - exact)).toBeLessThan(2e-4);
        expect(Math.abs(type2 - exact)).toBeLessThan(2e-4);
        expect(Math.abs(type1 - type2)).toBeLessThan(2e-4);
      }
    }
  });

  test('Parabolic lens bounds satisfy yBot <= yTop and xLeft <= xRight', () => {
    for (let t = 0; t <= 1; t += 0.1) {
      const { yBot, yTop } = type1BoundsAtX('parabolic-lens', t);
      const { xLeft, xRight } = type2BoundsAtY('parabolic-lens', t);
      expect(yBot).toBeLessThanOrEqual(yTop + 1e-12);
      expect(xLeft).toBeLessThanOrEqual(xRight + 1e-12);
    }
    expect(exactGeneralIntegral('parabolic-lens', 'one')).toBeCloseTo(1 / 3, 12);
    expect(exactGeneralIntegral('parabolic-lens', 'x-plus-y')).toBeCloseTo(0.3, 12);
  });

  test('Triangle and Quarter Disk exact values and inner slice lengths', () => {
    expect(exactGeneralIntegral('triangle', 'one')).toBe(2);
    expect(exactGeneralIntegral('triangle', 'x-plus-y')).toBe(4);
    expect(exactGeneralIntegral('quarter-disk', 'one')).toBeCloseTo(Math.PI, 12);
    expect(exactGeneralIntegral('quarter-disk', 'x-plus-y')).toBeCloseTo(16 / 3, 12);

    // At x = 1 on triangle 0 <= y <= x: slice height is 1, inner integral of (x+y) is 1 + 0.5 = 1.5
    expect(evaluateInnerStripIntegral('triangle', 'type-1', 'one', 1)).toBeCloseTo(1, 12);
    expect(evaluateInnerStripIntegral('triangle', 'type-1', 'x-plus-y', 1)).toBeCloseTo(1.5, 12);

    // At y = 1 on triangle y <= x <= 2: slice width is 1, inner integral of (x+y) is 0.5*(4-1) + 1*(1) = 2.5
    expect(evaluateInnerStripIntegral('triangle', 'type-2', 'one', 1)).toBeCloseTo(1, 12);
    expect(evaluateInnerStripIntegral('triangle', 'type-2', 'x-plus-y', 1)).toBeCloseTo(2.5, 12);
  });

  test('Boundary curves and polygon samples stay finite and non-empty', () => {
    for (const region of GENERAL_REGIONS) {
      const poly = sampleRegionPolygon(region.id, 32);
      expect(poly.length).toBe(66);
      for (const order of ['type-1', 'type-2'] as const) {
        const curves = sampleBoundaryCurves(region.id, order, 32);
        expect(curves.primaryCurve.length).toBe(33);
        expect(curves.secondaryCurve.length).toBe(33);
        const tex = buildIteratedIntegralTex(region.id, order, 'x-plus-y');
        expect(tex).toContain('\\int');
      }
    }
  });
});

test('the exponential triangle turns a non-elementary integral into a rectangle', () => {
  const f = 'exp-square';
  for (const x of [0, 0.35, 1, 1.95, 2]) {
    expect(evaluateInnerStripIntegral('triangle', 'type-1', f, x)).toBeCloseTo(
      x * Math.exp(x * x),
      12,
    );
  }
  expect(evaluateInnerStripIntegral('triangle', 'type-2', f, 2)).toBe(0);
  for (const order of ['type-1', 'type-2'] as const) {
    expect(numericalIteratedIntegral('triangle', order, f, 4000)).toBeCloseTo(Math.expm1(4) / 2, 4);
    expect(buildIteratedIntegralTex('triangle', order, f)).toContain('e^{x^2}');
  }
});
