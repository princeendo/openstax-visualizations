import { describe, expect, test } from 'bun:test';
import { BASE_MAX, BASE_MIN, CLEAR_MOVE, baseThatFits, baseWithFootprint, fitInput, footprint, inputRange, snapBase, snapTo } from './math';

const slope = (f: (x: number) => number, x: number) => (f(x + 1e-5) - f(x - 1e-5)) / 2e-5;

describe('footprint', () => {
  test('height divided by the slope is the same at every x, for rising and falling curves', () => {
    for (const b of [0.5, 1.4, 2, Math.E, 4]) {
      for (const x of [-1.5, 0, 0.7, 2]) expect(b ** x / slope((t) => b ** t, x)).toBeCloseTo(footprint(b), 5);
    }
    expect(footprint(Math.E)).toBe(1);
  });

  test('on the turned sheet the footprint is the rise over a run of x', () => {
    for (const b of [0.5, 2, Math.E]) {
      for (const x of [0.4, 1, 3]) expect(slope((t) => Math.log(t) / Math.log(b), x)).toBeCloseTo(footprint(b) / x, 5);
    }
  });

  test('dragging the foot sets the base, stops at e and never crosses P', () => {
    expect(footprint(baseWithFootprint(1.44, true))).toBeCloseTo(1.44, 10);
    expect(footprint(baseWithFootprint(-1.5, false))).toBeCloseTo(-1.5, 10);
    expect(baseWithFootprint(1.03, true)).toBe(Math.E);
    expect(baseWithFootprint(-2, true)).toBeCloseTo(BASE_MAX, 10);
    expect(baseWithFootprint(2, false)).toBeCloseTo(BASE_MIN, 10);
  });
});

test('heights and slopes stay on the sheet for every base', () => {
  for (let b = BASE_MIN; b <= BASE_MAX; b += 0.05) {
    const { lo, hi } = inputRange(b);
    expect(lo).toBeLessThan(hi);
    for (const x of [lo, hi]) {
      expect(b ** x).toBeLessThan(4.31);
      expect(b ** x * Math.log(b)).toBeLessThan(4.31);
      expect(b ** x * Math.log(b)).toBeGreaterThan(-2.31);
    }
  }
  expect(fitInput(9, 1)).toBe(2.5);
});

test('a climb from where the prompts start P is a clear move', () => {
  for (const [b, start] of [[Math.E, 0.5], [Math.E, 1], [BASE_MAX, 0]]) {
    // A drag moves P in steps of 0.05.
    expect(fitInput(9, b) - 0.05 - start).toBeGreaterThan(CLEAR_MOVE);
  }
});

test('a foot drag stops at the last base that keeps P on the sheet', () => {
  const b = baseThatFits(2, Math.E, 2);
  expect(b ** 2).toBeCloseTo(4.3, 6);
  expect(fitInput(2, b)).toBeCloseTo(2, 6);
  expect(baseThatFits(2, Math.E, 0.5)).toBe(Math.E);
  expect(fitInput(-1.5, baseThatFits(0.9, BASE_MIN, -1.5))).toBeCloseTo(-1.5, 6);
});

test('e^x widened until height b sits at 1 is b^x, with footprint 1/ln b', () => {
  for (const b of [1.5, 2, 4]) {
    const width = footprint(b);
    expect(width * Math.log(b)).toBeCloseTo(1, 10);
    for (const x of [-1, 0.5, 2]) expect(Math.exp(x / width)).toBeCloseTo(b ** x, 10);
  }
});

test('arrow keys reach and leave the exact stops', () => {
  expect(snapBase(2.7)).toBe(Math.E);
  expect(snapBase(2.75)).toBe(2.75);
  expect(snapBase(2.65)).toBe(2.65);
});

test('a slid curve lands on the original only when the stretch is b^s', () => {
  const k = snapTo(1.4, 2 ** 0.5, 0.0249);
  for (const x of [-1, 0, 2]) expect(k * 2 ** (x - 0.5)).toBeCloseTo(2 ** x, 10);
  expect(snapTo(1.45, 2 ** 0.5, 0.0249)).toBe(1.45);
});
