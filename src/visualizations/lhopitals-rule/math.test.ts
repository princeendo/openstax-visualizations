import { describe, expect, test } from 'bun:test';
import { PAIRS, limitAtZero, nearestInput, ratioText } from './math';

describe('lhopitals-rule math', () => {
  test('the limit agrees with the ratio close to 0, from both sides', () => {
    for (const pair of Object.values(PAIRS)) {
      for (const x of [-1e-4, 1e-4]) expect(pair.f(x) / pair.g(x)).toBeCloseTo(limitAtZero(pair), 3);
    }
  });

  test('the slopes match the graphs, and the slopes of "flat" are the heights of "again"', () => {
    const h = 1e-5;
    for (const { f, g, df, dg } of Object.values(PAIRS)) {
      for (const x of [-0.5, 0, 0.7]) {
        expect((f(x + h) - f(x - h)) / (2 * h)).toBeCloseTo(df(x), 6);
        expect((g(x + h) - g(x - h)) / (2 * h)).toBeCloseTo(dg(x), 6);
      }
    }
    expect(PAIRS.again.f(0.7)).toBeCloseTo(PAIRS.flat.df(0.7), 12);
    expect(PAIRS.again.g(0.7)).toBeCloseTo(PAIRS.flat.dg(0.7), 12);
  });

  test('without 0/0 the slopes give a different, wrong number', () => {
    const { df, dg } = PAIRS.filled;
    expect(limitAtZero(PAIRS.filled)).toBe(0.5);
    expect(df(0) / dg(0)).toBe(1);
  });

  test('a ratio near the limit is never written as the limit', () => {
    const { f, g } = PAIRS.sine;
    expect(ratioText(f(1.5) / g(1.5), 2)).toBe('1.33');
    expect(ratioText(f(0.04) / g(0.04), 2)).toBe('1.999');
    expect(ratioText(f(0.001) / g(0.001), 2)).not.toBe('2');
    expect(ratioText(0.5, 0.5)).toBe('0.5');
  });

  test('dragging the point finds its input and keeps the side on a path that is traced twice', () => {
    const { f, g } = PAIRS.flat;
    const pointer = { x: g(0.9), y: f(0.9) };
    expect(nearestInput(PAIRS.flat, pointer, 1.2, -1.5, 1.5)).toBeCloseTo(0.9, 2);
    expect(nearestInput(PAIRS.flat, pointer, -1.2, -1.5, 1.5)).toBeCloseTo(-0.9, 2);
  });
});
