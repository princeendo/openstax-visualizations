import { describe, expect, test } from 'bun:test';
import { analyzeChord, CURVES, isLastTouch, signChanges, touchesAt, type CurveId } from './math';

const matches = (id: CurveId, a: number, b: number, rise = 0) =>
  analyzeChord(CURVES[id], a, b, rise).stops.filter((stop) => !stop.sides).map((stop) => stop.x);

describe('mean value theorem', () => {
  test('the cubic chord leaves at ±1.22 on [-2.2, 2], up on the left and down on the right', () => {
    const { stops, top, bottom } = analyzeChord(CURVES.cubic, -2.2, 2);
    const c = Math.sqrt((-2.2 * -2.2 + -2.2 * 2 + 2 * 2) / 3);
    expect(stops.map((stop) => stop.x)).toEqual([expect.closeTo(-c, 8), expect.closeTo(c, 8)]);
    expect(top).toBe(stops[0].gap);
    expect(bottom).toBe(stops[1].gap);
  });

  test('a parabola always matches halfway', () => {
    for (const [a, b] of [[-1.4, 2.2], [-2.4, 0.2], [0.3, 2.1]]) expect(matches('parabola', a, b)).toEqual([expect.closeTo((a + b) / 2, 8)]);
  });

  test('the drive reads its average speed of 60 km/h after √3 hours', () => {
    expect(analyzeChord(CURVES.drive, 0, 3).slope).toBeCloseTo(60, 10);
    expect(matches('drive', 0, 3)).toEqual([expect.closeTo(Math.sqrt(3), 8)]);
  });

  test('one corner: no match across it, every point matches beside it', () => {
    const across = analyzeChord(CURVES.tent, -1.8, 1.8);
    expect(across.stops).toEqual([{ x: 0, gap: expect.closeTo(1.8, 10), sides: [1, -1] }]);
    const beside = analyzeChord(CURVES.tent, 0.4, 2);
    expect(beside.straight).toBe(true);
    expect(beside.cornersInside).toEqual([]);
  });

  test('two corners: no promise, but the slope at 0 matches', () => {
    const { stops, bottom, cornersInside } = analyzeChord(CURVES.bounce, -1.5, 1.5);
    expect(cornersInside).toEqual([-1, 1]);
    expect(matches('bounce', -1.5, 1.5)).toEqual([expect.closeTo(0, 8)]);
    expect(stops.map((stop) => stop.gap)).toEqual([expect.closeTo(-1.25, 8), expect.closeTo(-0.25, 8), expect.closeTo(-1.25, 8)]);
    expect(bottom).toBeCloseTo(-1.25, 8);
  });

  test('a corner touch is not always the last touch', () => {
    const uneven = analyzeChord(CURVES.bounce, -1.5, 1.2);
    expect(touchesAt(uneven, -0.5).map((stop) => stop.x)).toEqual([1]);
    expect(isLastTouch(uneven, -0.5)).toBe(false);
    expect(touchesAt(uneven, uneven.bottom).map((stop) => stop.x)).toEqual([-1]);
    expect(isLastTouch(uneven, uneven.bottom)).toBe(true);
    // The chord meets both corners at once, whichever one it settled on.
    const even = analyzeChord(CURVES.bounce, -1.5, 1.5);
    for (const corner of [even.stops[0], even.stops[2]]) {
      expect(touchesAt(even, corner.gap)).toHaveLength(2);
      expect(isLastTouch(even, corner.gap)).toBe(true);
    }
  });

  test('a tilted chord needs a tilted tangent', () => {
    expect(analyzeChord(CURVES.level, -2, 2, 0).straight).toBe(true);
    const [c] = matches('level', -2, 2, 1.6);
    expect(CURVES.level.slope(c, 1.6)).toBeCloseTo(0.4, 8);
  });

  test('where no corner is inside, there is always a match', () => {
    for (const curve of Object.values(CURVES)) {
      const [lo, hi] = curve.reach;
      for (let a = lo; a < hi - 0.8; a += 0.13)
        for (let b = a + 0.8; b <= hi; b += 0.17) {
          const chord = analyzeChord(curve, a, b, 1);
          if (chord.cornersInside.length === 0) expect(chord.straight || chord.stops.length > 0).toBe(true);
        }
    }
  });

  test('a slid chord crosses the graph at two places that close on c', () => {
    const { gap, top } = analyzeChord(CURVES.cubic, -2.2, 2);
    const [left, right] = signChanges((x) => gap(x) - (top - 0.001), -2.2, 2);
    expect(right - left).toBeLessThan(0.1);
  });
});
