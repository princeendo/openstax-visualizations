import { describe, expect, test } from 'bun:test';
import { CURVES, constantFor, heightAt, liftRange, trail } from './math';

const curves = Object.values(CURVES);

describe('antiderivatives-family math', () => {
  test('the slope of every base curve is f', () => {
    const h = 1e-5;
    for (const { f, base } of curves) {
      for (const x of [-1.8, -0.4, 0, 0.7, 1.9]) {
        expect((base(x + h) - base(x - h)) / (2 * h)).toBeCloseTo(f(x), 6);
      }
    }
  });

  test('a pin at (0, 1) needs C = -0.4 for 0.7e^(0.5x)', () => {
    expect(constantFor(CURVES.exponential, { x: 0, y: 1 })).toBeCloseTo(-0.4, 10);
  });

  test('each step uses the slope at its start', () => {
    const { points, zero } = trail(CURVES.line, { x: 0, y: 1 }, 1);
    expect(zero).toBe(2);
    expect(points).toEqual([
      { x: -2, y: 2 },
      { x: -1, y: 1 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ]);
  });

  test('coarse steps on cos x peak after π/2 and still climb there', () => {
    const { points } = trail(CURVES.cosine, CURVES.cosine.pin, 0.5);
    const top = points.reduce((a, b) => (b.y > a.y ? b : a));
    expect(top.x).toBeCloseTo(2, 9);
    expect(heightAt(points, 1.75)).toBeCloseTo((heightAt(points, 1.5) + top.y) / 2, 9);
    expect(heightAt(points, Math.PI / 2)).toBeLessThan(top.y);
  });

  test('smaller steps end closer to the true curve', () => {
    const { pin, base } = CURVES.line;
    const miss = (dx: number) => {
      const end = trail(CURVES.line, pin, dx).points.at(-1)!;
      expect(end.x).toBeCloseTo(2, 9);
      return Math.abs(end.y - base(2) - constantFor(CURVES.line, pin));
    };
    expect(miss(0.5)).toBeCloseTo(1, 9);
    expect(miss(0.1)).toBeCloseTo(0.2, 9);
  });

  test('a pin inside its range keeps the whole curve in the picture', () => {
    for (const curve of curves) {
      const [low, high] = liftRange(curve, curve.base(curve.pin.x));
      expect(curve.pin.y).toBeGreaterThanOrEqual(low);
      expect(curve.pin.y).toBeLessThanOrEqual(high);
      for (const y of [low, high]) {
        const c = constantFor(curve, { x: curve.pin.x, y });
        for (let x = -curve.reach; x <= curve.reach; x += 0.05) {
          expect(curve.base(x) + c).toBeGreaterThan(curve.heights[0] - 0.01);
          expect(curve.base(x) + c).toBeLessThan(curve.heights[1] + 0.01);
        }
      }
    }
    expect(liftRange(CURVES.line, 0)).toEqual([-2, 1]);
  });

  test('a walk stays in the picture for every pin', () => {
    for (const curve of curves) {
      for (let x = -curve.reach; x <= curve.reach; x += 0.5) {
        for (const y of liftRange(curve, curve.base(x))) {
          for (const point of trail(curve, { x, y }, 0.1).points) {
            expect(point.y).toBeGreaterThanOrEqual(curve.heights[0]);
            expect(point.y).toBeLessThanOrEqual(curve.heights[1]);
          }
        }
      }
    }
  });
});
