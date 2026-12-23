import { describe, expect, test } from 'bun:test';
import { SCENES, settle } from './math';

const scenes = Object.values(SCENES);

describe('applied-optimization math', () => {
  test('gain minus loss is the slope of the value', () => {
    for (const { value, gain, loss, xEnd } of scenes) {
      for (const t of [0.1, 0.4, 0.8]) {
        const x = t * xEnd;
        const h = 1e-5;
        expect(gain(x) - loss(x)).toBeCloseTo((value(x + h) - value(x - h)) / (2 * h), 4);
      }
    }
  });

  test('best is the largest value among the allowed x, and the ends give nothing', () => {
    for (const { value, best, xMax, xEnd } of scenes) {
      for (let i = 0; i <= 400; i++) expect(value((i / 400) * xMax)).toBeLessThanOrEqual(value(best) + 1e-9);
      expect(value(0)).toBe(0);
      expect(value(xEnd)).toBe(0);
    }
  });

  test('gain and loss balance at an interior best, but not at the limit', () => {
    const { river, box, limit } = SCENES;
    expect([river.gain(30), river.loss(30), river.value(30)]).toEqual([60, 60, 1800]);
    expect(box.gain(box.best)).toBeCloseTo(box.loss(box.best), 9);
    expect(box.gain(box.best)).toBeCloseTo(35.66, 2);
    expect([limit.gain(20), limit.loss(20), limit.value(20)]).toEqual([80, 40, 1600]);
  });

  test('two corners separate a step on the river graph from its tangent', () => {
    const { value, gain, loss } = SCENES.river;
    expect(value(14) + (gain(14) - loss(14)) * 5 - value(19)).toBe(2 * 5 * 5);
  });

  test('settle rounds, clamps and lands on the best x without trapping the next step', () => {
    const { box, limit } = SCENES;
    expect(settle(box, 1.47)).toBe(box.best);
    expect(settle(box, 1.48)).toBeCloseTo(1.48, 9);
    expect(settle(box, 1.46)).toBeCloseTo(1.46, 9);
    expect(settle(limit, 35)).toBe(20);
    expect(settle(limit, -3)).toBe(0);
  });
});
