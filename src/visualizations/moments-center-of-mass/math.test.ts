import { describe, expect, test } from 'bun:test';
import { SHAPES, balancePoint, rateRange, sides } from './math';

const { triangle, halfDisk, lobe } = SHAPES;

describe('moments-center-of-mass math', () => {
  test('balance points match the exact centroids', () => {
    expect(balancePoint(triangle, 'x')).toBeCloseTo(4 / 3, 5);
    expect(balancePoint(triangle, 'y')).toBeCloseTo(0.8, 5);
    expect(balancePoint(halfDisk, 'x')).toBeCloseTo(0, 5);
    expect(balancePoint(halfDisk, 'y')).toBeCloseTo(8 / (3 * Math.PI), 4);
    expect(balancePoint(lobe, 'x')).toBeCloseTo(1.5, 5);
    expect(balancePoint(lobe, 'y')).toBeCloseTo(25 / 28, 5);
  });

  test('at the balance point the moments are equal and the weights are 5/9 and 4/9', () => {
    const s = sides(triangle, 'x', 4 / 3);
    expect(s.leftMoment).toBeCloseTo(s.rightMoment, 5);
    expect(s.leftWeight).toBeCloseTo((4.8 * 5) / 9, 2);
    expect(s.rightWeight).toBeCloseTo((4.8 * 4) / 9, 2);
  });

  test('the usual guesses fall to opposite sides', () => {
    const middle = sides(triangle, 'x', 2);
    expect(middle.leftMoment).toBeCloseTo(4, 4);
    expect(middle.rightMoment).toBeCloseTo(0.8, 4);
    const half = sides(triangle, 'x', 4 - 2 * Math.SQRT2);
    expect(half.leftWeight).toBeCloseTo(half.rightWeight, 2);
    expect(half.rightMoment).toBeGreaterThan(half.leftMoment);
  });

  test('net moment is weight times the distance to the balance point, in both directions', () => {
    for (const shape of [triangle, halfDisk, lobe]) {
      for (const view of ['x', 'y'] as const) {
        const s = sides(shape, view, 1);
        const weight = s.leftWeight + s.rightWeight;
        expect(s.rightMoment - s.leftMoment).toBeCloseTo(weight * (balancePoint(shape, view) - 1), 5);
      }
    }
  });

  test('from 0 nothing is on the left, and the right moment is the integral in the formula', () => {
    expect(sides(triangle, 'x', 0).leftMoment).toBe(0);
    expect(sides(triangle, 'x', 0).rightMoment).toBeCloseTo(6.4, 5);
    expect(sides(triangle, 'y', 0).rightMoment).toBeCloseTo(3.84, 5);
  });

  test('the graph range covers both ends of the rail', () => {
    const [low, high] = rateRange(triangle, 'x');
    expect(low).toBeCloseTo(-6, 6);
    expect(high).toBeCloseTo(2.4, 6);
  });
});
