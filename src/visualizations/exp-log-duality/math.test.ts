import { describe, expect, test } from 'bun:test';
import { copies, exponentRange, fitExponent, nearestExponent, powerLabel, snapBase, turnPoint } from './math';

describe('exp-log-duality math', () => {
  test('bases 1 and e are exact stops', () => {
    expect(snapBase(1.01)).toBe(1);
    expect(snapBase(2.72)).toBe(Math.E);
    expect(snapBase(2)).toBe(2);
    expect(snapBase(9)).toBe(3.5);
  });

  test('p, q and p + q stay on the sheet for every base', () => {
    for (const b of [0.3, 0.7, 0.98, 1, 1.03, 2, Math.E, 3.5]) {
      const { lo, hi } = exponentRange(b);
      for (const [rawP, rawQ] of [[0.5, 1], [3, 3], [-3, -3], [2, -2], [-2, 3]]) {
        const p = fitExponent(rawP, b);
        const q = fitExponent(rawQ, b, p);
        for (const x of [p, q, p + q]) {
          expect(x).toBeGreaterThanOrEqual(lo - 1e-9);
          expect(x).toBeLessThanOrEqual(hi + 1e-9);
          expect(b ** x).toBeLessThanOrEqual(4.4 + 1e-9);
        }
      }
    }
  });

  test('turning the sheet over swaps the axes, and edge-on puts every point on y = x', () => {
    const back = turnPoint({ x: 2, y: 4 }, -1);
    expect(back.x).toBeCloseTo(4);
    expect(back.y).toBeCloseTo(2);
    const edge = turnPoint({ x: 2, y: 4 }, 0);
    expect(edge.x).toBeCloseTo(edge.y);
  });

  test('a pointer on the turned curve finds its exponent', () => {
    for (const b of [0.5, 2]) {
      for (const c of [1, 0.4, -1]) {
        const target = turnPoint({ x: 0.8, y: b ** 0.8 }, c);
        expect(nearestExponent(b, target, c, -2, 2)).toBeCloseTo(0.8, 1);
      }
    }
  });

  test('a bar is whole copies of the one before, then a part', () => {
    expect(copies(4, 2)).toEqual([[0, 2], [2, 4]]);
    expect(copies(5, 2)).toEqual([[0, 2], [2, 4], [4, 5]]);
    expect(copies(1, 2)).toEqual([[0, 1]]);
    expect(copies(Math.SQRT2 ** 3, Math.SQRT2)).toHaveLength(2);
  });

  test('a height is a fraction, a decimal or a power, and never 0', () => {
    expect(powerLabel(2, -6)).toBe('1/64');
    expect(powerLabel(0.5, 6)).toBe('1/64');
    expect(powerLabel(2, 4)).toBe('16');
    expect(powerLabel(2, 0)).toBe('1');
    expect(powerLabel(Math.E, -4)).toBe('0.018');
    expect(powerLabel(2, -40)).toBeNull();
    expect(powerLabel(2, -5000)).toBeNull();
    expect(powerLabel(2, 5000)).toBeNull();
  });
});
