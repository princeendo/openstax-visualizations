import { describe, expect, test } from 'bun:test';
import {
  describeStretch,
  equalsValue,
  evaluateTransformed,
  formulaTex,
  formatValue,
  nearestScale,
  placementTex,
  sameGraph,
  sampleSheetCurve,
} from './math';

const p = (a: number, b: number, h: number, k: number) => ({ a, b, h, k });

describe('function-transformations math', () => {
  test('the graph printed on the sheet is the graph of g', () => {
    for (const id of ['parabola', 'abs', 'sqrt', 'sine'] as const) {
      const params = p(-1.5, -2, 1, 0.5);
      const points = sampleSheetCurve(id, params, -5, 5);
      expect(points.length).toBeGreaterThan(100);
      for (const { x, y } of points) {
        // Rounding can put the endpoint of √ a hair outside its domain.
        if (id === 'sqrt' && Math.abs(x - 1) < 1e-9) continue;
        expect(evaluateTransformed(id, params, x)).toBeCloseTo(y, 6);
      }
    }
  });

  test('√ stops at the sheet’s 0 and lies on the side where u is positive', () => {
    const points = sampleSheetCurve('sqrt', p(1, -1, 2, 1), -5, 5);
    expect(Math.max(...points.map((q) => q.x))).toBe(2);
    expect(evaluateTransformed('sqrt', p(1, -1, 2, 1), 3)).toBeNaN();
    expect(sampleSheetCurve('sqrt', p(1, 1, 6, 0), -5, 5)).toEqual([]);
  });

  test('compares graphs, not placements', () => {
    expect(sameGraph('parabola', p(1, 2, 1, 0), p(1, -2, 1, 0))).toBe(true);
    expect(sameGraph('sine', p(-1, 1, 0, 0), p(1, -1, 0, 0))).toBe(true);
    expect(sameGraph('parabola', p(1, 2, 1, 0), p(1, 2, 2, 0))).toBe(false);
    expect(sameGraph('sqrt', p(1, -1, 2, 0), p(1, 1, 2, 0))).toBe(false);
  });

  test('stretches never reach zero', () => {
    expect(nearestScale(0.1)).toBe(0.5);
    expect(nearestScale(-0.1)).toBe(-0.5);
    expect(nearestScale(1.3)).toBe(1.25);
    expect(nearestScale(-Infinity)).toBe(-2);
  });

  test('writes rules as a student would', () => {
    expect(formulaTex('parabola', p(1, 1, 0, 0))).toBe('x^2');
    expect(formulaTex('parabola', p(1, 2, 1, 0))).toBe('(2x − 2)^2');
    expect(formulaTex('sqrt', p(1, -1, 2, 0))).toBe('\\sqrt{2 − x}');
    expect(formulaTex('abs', p(-1, 1, -1, 2))).toBe('2 − |x + 1|');
    expect(formulaTex('sine', p(-2, 1, Math.PI / 4, -1))).toBe('−2\\sin(x − π/4) − 1');
    expect(placementTex(2, 1)).toBe('u/2 + 1');
    expect(placementTex(-0.5, 1)).toBe('1 − 2u');
    expect(formatValue((-3 * Math.PI) / 4, true)).toBe('−3π/4');
    expect(formatValue(-0.0001)).toBe('0');
  });

  test('marks rounded values', () => {
    expect(equalsValue(0.25)).toBe('= 0.25');
    expect(equalsValue(Math.PI / 4, true)).toBe('= π/4');
    expect(equalsValue(Math.SQRT2)).toBe('≈ 1.41');
    expect(equalsValue(-0.8)).toBe('= −0.8');
  });

  test('describes the sheet, not the formula', () => {
    expect(describeStretch(1 / 2, 'wide')).toBe('half as wide');
    expect(describeStretch(1 / -1.5, 'wide')).toBe('0.67 times as wide, turned over');
    expect(describeStretch(-1, 'tall')).toBe('turned over');
    expect(describeStretch(1, 'tall')).toBe('same');
  });
});
