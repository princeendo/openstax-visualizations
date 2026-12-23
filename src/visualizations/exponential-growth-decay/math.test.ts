import { describe, expect, test } from 'bun:test';
import { END, TOP, dodge, floorRange, footAt, gapAt, lastStart, slopeAt, stairTimes, valueAt, type Model } from './math';

const coffee: Model = { floor: 22, gap: 70, period: 10, growth: false };
const cells: Model = { floor: 0, gap: 5, period: 20, growth: true };

describe('exponential growth and decay', () => {
  test('the gap halves, not the reading', () => {
    expect([0, 10, 20].map((t) => valueAt(coffee, t))).toEqual([92, 57, 39.5]);
    expect(valueAt({ ...coffee, floor: 74, gap: -70 }, 10)).toBe(39);
  });

  test('the step is the same from every start', () => {
    for (const p of [0, 3.5, 17, 40]) expect(gapAt(coffee, p + 10) / gapAt(coffee, p)).toBeCloseTo(0.5, 12);
  });

  test('twice the rate squares the factor', () => {
    expect(valueAt(cells, 40) / 5).toBeCloseTo(4, 10);
    expect(valueAt({ ...cells, period: 10 }, 40) / 5).toBeCloseTo(16, 10);
  });

  test('the tangent meets the floor at the foot', () => {
    for (const model of [coffee, cells, { ...coffee, floor: 74, gap: -70 }]) {
      for (const t of [0, 12, 30]) expect(valueAt(model, t) + slopeAt(model, t) * (footAt(model, t) - t)).toBeCloseTo(model.floor, 10);
    }
  });

  test('the last start leaves one whole step in the window', () => {
    for (const model of [coffee, cells, { ...cells, gap: 20, period: 4 }, { ...cells, gap: 2, period: 25 }, { ...coffee, period: 25 }]) {
      const p = lastStart(model);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p + model.period).toBeLessThanOrEqual(END);
      expect(valueAt(model, p + model.period)).toBeLessThanOrEqual(TOP + 1e-9);
      expect(stairTimes(model, p).length).toBeGreaterThanOrEqual(2);
    }
  });

  test('the floor range keeps the start in the window', () => {
    for (const gap of [70, -70, 0]) for (const floor of floorRange(gap)) {
      expect(floor + gap).toBeGreaterThanOrEqual(0);
      expect(floor + gap).toBeLessThanOrEqual(TOP);
    }
  });

  test('a label keeps its side and its distance', () => {
    expect([50, 60, 65, 90].map((y) => dodge(y, 60, 18))).toEqual([42, 78, 78, 90]);
  });
});
