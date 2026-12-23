import { describe, expect, test } from 'bun:test';
import { PRESETS, SPAN, clipToSheet, closestInput, readTangent, unitSteps } from './math';

const preset = (id: string) => PRESETS.find((p) => p.id === id)!;

describe('inverse-derivative-reciprocal math', () => {
  test('the second reading is the slope of the inverse, measured on the inverse itself', () => {
    const inverses = { square: Math.sqrt, sine: Math.asin, cosine: Math.acos };
    for (const [id, inverse] of Object.entries(inverses)) {
      const p = preset(id);
      const { b, across } = readTangent(p, p.aMin + 0.4 * (p.aMax - p.aMin));
      const h = 1e-5;
      expect(across!).toBeCloseTo((inverse(b + h) - inverse(b - h)) / (2 * h), 5);
    }
  });

  test('stated slopes match the curves', () => {
    for (const p of PRESETS) {
      const a = p.aMin + 0.7 * (p.aMax - p.aMin);
      expect(p.slope(a)).toBeCloseTo((p.f(a + 1e-5) - p.f(a - 1e-5)) / 2e-5, 6);
    }
  });

  test('a level tangent has no second reading', () => {
    for (const p of PRESETS) if (p.level !== undefined) expect(readTangent(p, p.level)).toMatchObject({ rise: 0, across: null });
  });

  test('P and the reading one unit to the right always fit on the sheet', () => {
    for (const p of PRESETS)
      for (let i = 0; i <= 20; i += 1) {
        const a = p.aMin + ((p.aMax - p.aMin) * i) / 20;
        const { b, rise } = readTangent(p, a);
        for (const v of [a, a + 1, b, b + 1, b + rise]) {
          expect(v).toBeGreaterThanOrEqual(p.lo);
          expect(v).toBeLessThanOrEqual(p.lo + SPAN);
        }
      }
  });

  test('unit steps climb from P to the wall reading, and only for whole slopes above 1', () => {
    const steps = unitSteps(1.5, 2.25, 3);
    expect(steps).toHaveLength(6);
    expect(steps[0]).toEqual([1.5, 2.25, 1.5, 3.25]);
    expect(steps[5][2]).toBeCloseTo(2.5, 9);
    expect(steps[5][3]).toBeCloseTo(5.25, 9);
    for (const rise of [-2, 0.5, 1, 2.5]) expect(unitSteps(0, 0, rise)).toEqual([]);
  });

  test('clipToSheet stops at the first edge in each direction', () => {
    expect(clipToSheet({ x: 1, y: 1 }, { x: 1, y: 2 }, 0, 5)).toEqual([{ x: 0.5, y: 0 }, { x: 3, y: 5 }]);
    expect(clipToSheet({ x: 1, y: 1 }, { x: 1, y: 0 }, 0, 5)).toEqual([{ x: 0, y: 1 }, { x: 5, y: 1 }]);
    expect(clipToSheet({ x: 1, y: 1 }, { x: 1, y: -1 }, 0, 5)).toEqual([{ x: 0, y: 2 }, { x: 2, y: 0 }]);
  });

  test('closestInput follows the pointer along the curve and stops at its ends', () => {
    const p = preset('square');
    const place = (a: number) => ({ x: a, y: p.f(a) });
    expect(closestInput(p, place, { x: 1.2, y: 1.44 })).toBeCloseTo(1.2, 2);
    expect(closestInput(p, place, { x: -3, y: -1 })).toBe(0);
  });
});
