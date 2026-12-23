import { describe, expect, test } from 'bun:test';
import { CURVES, approach, candidates, placeBox, rest, stepSign } from './math';

const { cubic, flat, wells, corner } = CURVES;

describe('maxima-minima math', () => {
  test('the ceiling jumps from the hill to b when b passes 2√1.2', () => {
    expect(rest(cubic, -1.9, 2.19, false, 1).spots).toEqual([{ x: -Math.sqrt(1.2), kind: 'level' }]);
    expect(rest(cubic, -1.9, 2.2, false, 1).spots).toEqual([{ x: 2.2, kind: 'end' }]);
  });

  test('an open interval can leave a height that no point has', () => {
    const top = rest(cubic, -1.9, 2.6, true, 1);
    expect(top.spots).toEqual([]);
    expect(top.missing).toEqual([2.6]);
    expect(top.height).toBeCloseTo(2.654, 6);
    expect(rest(cubic, -1.9, 2.6, true, -1).spots).toHaveLength(1);
  });

  test('halving toward a removed end is only promised where every halving gains', () => {
    expect(approach(cubic, 2.2, 2.6, 1).always).toBe(true);
    // From the hill, the first halvings land in the valley.
    const hill = approach(cubic, -1.1, 2.6, 1);
    expect(hill.always).toBe(false);
    expect(hill.x).toBeCloseTo(2.36875, 9);
    expect(cubic.f(hill.x)).toBeGreaterThan(cubic.f(-1.1));
  });

  test('from every P there is a better point near a removed end, for both slabs', () => {
    for (const curve of Object.values(CURVES))
      for (const [a, b] of [[-curve.reach, curve.reach], [-1.9, 1.3], [-1.2, 1.9], [-1.6, 0]])
        for (const side of [1, -1] as const)
          for (const end of rest(curve, a, b, true, side).missing)
            for (let p = a + 0.01; p < b - 0.005; p += 0.01)
              expect(side * (curve.f(approach(curve, p, end, side).x) - curve.f(p))).toBeGreaterThan(0);
  });

  test('a level spot that is neither top nor bottom', () => {
    expect(candidates(flat, -1.6, 1.6, false)).toHaveLength(3);
    expect(rest(flat, -1.6, 1.6, false, 1).spots[0].x).toBe(1.6);
    expect(rest(flat, -1.6, 1.6, false, -1).spots[0].x).toBe(-1.6);
    expect([stepSign(flat, 0, -1), stepSign(flat, 0, 1)]).toEqual([-1, 1]);
  });

  test('the floor lands on both wells, and on a corner with no slope', () => {
    expect(rest(wells, -2.4, 2.1, false, -1).spots).toHaveLength(2);
    expect(rest(wells, -2.4, 2.1, false, 1).spots[0].x).toBe(-2.4);
    expect(rest(corner, -1.2, 1.9, false, -1).spots).toEqual([{ x: 0.5, kind: 'corner' }]);
    expect(corner.df(0.5)).toBeNull();
  });

  test('level spots have slope zero, and every piece fits the picture', () => {
    for (const curve of Object.values(CURVES)) {
      for (const c of curve.critical) if (c.kind === 'level') expect(curve.df(c.x)).toBeCloseTo(0, 9);
      expect(rest(curve, -curve.reach, curve.reach, false, 1).height).toBeLessThan(3.4);
      expect(rest(curve, -curve.reach, curve.reach, false, -1).height).toBeGreaterThan(-2.2);
    }
  });

  test('the enlarged view goes to the nearest place that covers nothing', () => {
    const frame = { x: 0, y: 0, w: 100, h: 100 };
    const near = { x: 100, y: 0 };
    expect(placeBox(frame, { w: 20, h: 20 }, [], near)).toEqual({ x: 80, y: 0 });
    const wall = Array.from({ length: 11 }, (_, i) => ({ x: 70, y: i * 10 }));
    expect(placeBox(frame, { w: 60, h: 20 }, wall, near)).toEqual({ x: 0, y: 0 });
  });
});
