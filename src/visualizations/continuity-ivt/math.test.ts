import { describe, expect, test } from 'bun:test';
import { bentCurve, BREAK_X, BROKEN, findCrossings, isBetween, isContinuousOn, monotonePieces, shadowGap, valueAt } from './math';

const { hole, jump, overlap } = BROKEN;
const smooth = bentCurve(0.35);

describe('continuity-ivt math', () => {
  test('all curves share the ends f(−2) = 0.6 and f(2) = 1.8', () => {
    for (const curve of [bentCurve(-0.2), bentCurve(0), smooth, hole, jump, overlap]) {
      expect(valueAt(curve, curve.startValue, -2)).toBeCloseTo(0.6, 10);
      expect(valueAt(curve, curve.startValue, 2)).toBeCloseTo(1.8, 10);
    }
  });

  test('the cubic meets 1.2 three times, and 1.9 twice outside the promise', () => {
    const c = findCrossings(smooth, null, -2, 2, 1.2);
    const r = Math.sqrt(1.1 / 0.35);
    expect(c).toHaveLength(3);
    [-r, 0, r].forEach((x, i) => expect(c[i]).toBeCloseTo(x, 8));
    expect(isBetween(1.9, 0.6, 1.8)).toBe(false);
    expect(findCrossings(smooth, null, -2, 2, 1.9)).toHaveLength(2);
  });

  test('a turning point and an endpoint each count once', () => {
    const [first] = monotonePieces(smooth, -2, 2);
    expect(findCrossings(smooth, null, -2, 2, first.f(first.to))).toEqual([first.to]);
    expect(findCrossings(smooth, null, -2, 2, 0.6)[0]).toBeCloseTo(-2, 8);
  });

  test('a height in the jump has no c, but a height on the lower piece does', () => {
    for (const L of [0.88, 1.2]) expect(findCrossings(jump, 1.5, -2, 2, L)).toEqual([]);
    expect(findCrossings(jump, 1.5, -2, 2, 0.7)[0]).toBeCloseTo(-1, 8);
    expect(findCrossings(jump, 1.5, -2, 2, 1.5)).toEqual([BREAK_X]);
  });

  test('one point repairs the hole and cannot repair the jump', () => {
    expect(findCrossings(hole, 2.1, -2, 2, 1.44)).toEqual([]);
    expect(isContinuousOn(hole, 2.1, -2, 2)).toBe(false);
    expect(findCrossings(hole, 1.44, -2, 2, 1.44)).toEqual([BREAK_X]);
    expect(isContinuousOn(hole, 1.44, -2, 2)).toBe(true);
    for (const v of [0.88, 1.2, 1.5]) expect(isContinuousOn(jump, v, -2, 2)).toBe(false);
  });

  test('an interval that starts at or after the jump is judged from inside only', () => {
    expect(isContinuousOn(jump, 1.5, BREAK_X, 2)).toBe(true);
    expect(isContinuousOn(jump, 1.2, BREAK_X, 2)).toBe(false);
    expect(isContinuousOn(jump, 1.2, 0.85, 2)).toBe(true);
  });

  test('no bend removes every c for a height between the ends', () => {
    const counts = new Set<number>();
    for (let i = -20; i <= 45; i += 1) {
      const n = findCrossings(bentCurve(i / 100), null, -2, 2, 1).length;
      expect(n).toBeGreaterThan(0);
      counts.add(n);
    }
    expect(counts.has(1) && counts.has(3)).toBe(true);
  });

  test('an overlapping jump leaves no gap, but is not continuous for any value', () => {
    expect(shadowGap(overlap, 1.44, -2, 2)).toBeNull();
    for (let L = 0.6; L <= 1.8; L += 0.05) expect(findCrossings(overlap, 1.44, -2, 2, L).length).toBeGreaterThan(0);
    for (const v of [0.9, 1.2, 1.44]) expect(isContinuousOn(overlap, v, -2, 2)).toBe(false);
  });

  test('the gap is a range on the jump, one height on the hole, and opens on a short overlap', () => {
    const near = (gap: [number, number] | null, low: number, high: number) => {
      expect(gap![0]).toBeCloseTo(low, 10);
      expect(gap![1]).toBeCloseTo(high, 10);
    };
    near(shadowGap(jump, 1.2, -2, 2), 0.88, 1.5);
    near(shadowGap(hole, 2.1, -2, 2), 1.44, 1.44);
    near(shadowGap(overlap, 1.44, 0.7, 1), 1.05, 1.41);
    expect(shadowGap(hole, 1.44, -2, 2)).toBeNull();
  });

  test('the formula carries the current value of the movable point', () => {
    expect(hole.tex(1.44)).toContain('1.44 & x = 0.8');
  });
});
