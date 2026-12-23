import { expect, test } from 'bun:test';
import { enlargedStep, height, slope, wrapOrder } from './math';

const ANGLES = [0, 0.4, Math.PI / 2, 2.5, 4, 6];

test('the enlarged step is the real step divided by its size', () => {
  for (const phi of ANGLES) {
    for (const step of [1, 0.3, 0.02]) {
      const tip = enlargedStep(phi, step);
      expect(tip.x).toBeCloseTo((Math.cos(phi + step) - Math.cos(phi)) / step, 9);
      expect(tip.y).toBeCloseTo((Math.sin(phi + step) - Math.sin(phi)) / step, 9);
    }
  }
});

test('a step of 0 gives the unit arrow at a right angle to the spoke, the limit of small steps', () => {
  for (const phi of ANGLES) {
    const limit = enlargedStep(phi, 0);
    expect(Math.hypot(limit.x, limit.y)).toBeCloseTo(1, 12);
    expect(limit.x * Math.cos(phi) + limit.y * Math.sin(phi)).toBeCloseTo(0, 12);
    expect(enlargedStep(phi, 1e-6).y).toBeCloseTo(limit.y, 5);
  }
});

test('each slope is the next wave, and the fourth slope is sine again', () => {
  for (const theta of ANGLES) {
    [Math.cos(theta), -Math.sin(theta), -Math.cos(theta), Math.sin(theta)].forEach((expected, order) => {
      expect(slope(theta, order, 0)).toBeCloseTo(expected, 12);
      expect(height(theta, wrapOrder(order + 1))).toBeCloseTo(expected, 12);
    });
  }
});
