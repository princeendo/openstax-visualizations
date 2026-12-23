import { describe, expect, test } from 'bun:test';
import { boundFor, CUBIC, legsOf, LINE, nextLine, walkThrough, type Curve } from './math';

const total = (curve: Curve, stops: number[], dx = 0.5) =>
  walkThrough(curve, stops, dx).reduce((sum, { height, x0, x1 }) => sum + height * (x1 - x0), 0);

describe('definite-integral-signed math', () => {
  test('the walk on the line goes left, then right', () => {
    const legs = legsOf(walkThrough(LINE, [0, 3], 0.5));
    expect(legs.map((leg) => leg[leg.length - 1].p1 - leg[0].p0)).toEqual([-0.5, 2]);
  });

  test('a step to the left changes the sign, on both sides of the axis', () => {
    expect(total(LINE, [3, 2])).toBeCloseTo(-1.5, 10);
    expect(total(LINE, [1, 0])).toBeCloseTo(0.5, 10);
  });

  test('swapping the bounds cuts the same strips and negates the total, also off the strip lines', () => {
    for (const dx of [1, 0.5, 0.25, 0.1]) {
      const there = walkThrough(CUBIC, [-1.35, 2.2], dx);
      const back = walkThrough(CUBIC, [2.2, -1.35], dx);
      expect(back.length).toBe(there.length);
      expect(total(CUBIC, [2.2, -1.35], dx)).toBeCloseTo(-total(CUBIC, [-1.35, 2.2], dx), 10);
    }
  });

  test('a stop at c does not change the total, inside or outside', () => {
    for (const c of [2, 4]) expect(total(LINE, [0, c, 3])).toBeCloseTo(1.5, 10);
    expect(total(LINE, [2, 0, 3])).toBeCloseTo(total(LINE, [2, 3]), 10);
  });

  test('the line has the exact total and the cubic cancels at every strip width', () => {
    for (const dx of [1, 0.5, 0.25, 0.1]) {
      expect(total(LINE, [0, 3], dx)).toBeCloseTo(1.5, 10);
      expect(total(CUBIC, [-2, 2], dx)).toBeCloseTo(0, 10);
    }
  });

  test('thinner strips bring half of the cubic closer to 2', () => {
    const ends = [1, 0.5, 0.25, 0.1].map((dx) => total(CUBIC, [-2, 0], dx));
    [2.25, 2.0625, 2.015625, 2.0025].forEach((end, i) => expect(ends[i]).toBeCloseTo(end, 10));
  });

  test('no steps give no strips', () => {
    expect(walkThrough(LINE, [1.4, 1.4], 0.5)).toEqual([]);
  });

  test('a step from a strip line goes to the next line', () => {
    expect(nextLine(0.3, 0.1, 1)).toBe(0.4);
    expect(nextLine(0.3, 0.1, -1)).toBe(0.2);
    expect(nextLine(0.3, 0.5, 1)).toBe(0.5);
  });

  test('the end of the walk finds the nearest bound and stops at the turn', () => {
    expect(boundFor(LINE, 0, 0.2)).toBeCloseTo(0, 6);
    expect(boundFor(LINE, 0, 1.8)).toBeCloseTo(2, 6);
    expect(boundFor(LINE, 1.5, 0.2)).toBeCloseTo(3, 6);
    expect(boundFor(LINE, -3, 2)).toBeCloseTo(1, 6);
    expect(boundFor(LINE, -0.375, 1)).toBeCloseTo(1.5, 6);
  });
});
