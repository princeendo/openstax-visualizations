import { describe, expect, test } from 'bun:test';
import { TANK_DEPTH, depthOf, depthRate, marksUpTo, surfaceArea, surfaceReading, topAt, topRate, volumeAt } from './math';

const falls = (heights: number[]) => heights.slice(1).map((h, i) => Math.abs(h - heights[i]));

describe('ladder', () => {
  test('the top speed is the slope of the circle times the foot speed', () => {
    expect(topRate(3, 1)).toBeCloseTo(-0.75, 10);
    expect(topRate(3, 2)).toBeCloseTo(-1.5, 10);
    expect(topRate(5 / Math.SQRT2, 1)).toBeCloseTo(-1, 10);
    expect(topRate(0, 1)).toBeCloseTo(0, 10);
    const dt = 1e-5;
    expect(topRate(4.2, 1.5)).toBeCloseTo((topAt(4.2 + 1.5 * dt) - topAt(4.2 - 1.5 * dt)) / (2 * dt), 5);
  });

  test('equal steps on the floor are growing steps on the wall', () => {
    const steps = falls(marksUpTo(4.5, 0.5, topAt));
    expect(steps).toHaveLength(9);
    [0.43, 0.57, 0.82].forEach((fall, i) => expect(steps[6 + i]).toBeCloseTo(fall, 2));
    expect(marksUpTo(Infinity, 0.5, topAt)).toEqual([]);
  });
});

describe('tank', () => {
  test('depth and volume undo each other, and the rate matches a small step', () => {
    expect(depthOf(volumeAt(3.3))).toBeCloseTo(3.3, 10);
    expect(depthOf(0)).toBe(0);
    const dt = 1e-5;
    const v = volumeAt(2.5);
    expect(depthRate(2.5, 2)).toBeCloseTo((depthOf(v + 2 * dt) - depthOf(v - 2 * dt)) / (2 * dt), 5);
    expect(surfaceArea(2.5)).toBeCloseTo(Math.PI, 10);
  });

  test('the printed division agrees with its printed result at every slider step', () => {
    expect(surfaceReading(0.05, 2)).toEqual({ area: 0.001257, rate: 1590 });
    for (let i = 1; i <= 100; i++) {
      for (const inflow of [2, 2.5, 3, 3.5, 4]) {
        const { area, rate } = surfaceReading(i / 20, inflow);
        expect(Number((inflow / area).toPrecision(3))).toBe(rate);
        expect(Math.abs(rate / depthRate(i / 20, inflow) - 1)).toBeLessThan(0.006);
      }
    }
  });

  test('equal water makes thinner and thinner layers', () => {
    const layers = falls(marksUpTo(2, 1, (t) => depthOf(2 * t)));
    expect(layers[0]).toBeCloseTo(2.29, 2);
    expect(layers[1]).toBeCloseTo(0.59, 1);
    expect(depthOf(volumeAt(TANK_DEPTH) / 2)).toBeCloseTo(3.97, 2);
  });
});
