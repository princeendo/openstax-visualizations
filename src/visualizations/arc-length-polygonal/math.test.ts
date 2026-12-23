import { describe, expect, test } from 'bun:test';
import { CURVES, barAt, carry, chordPath, cover, pathLength, stairPath, stripAt, unfold, type CurveId } from './math';

const ids = Object.keys(CURVES) as CurveId[];
const lengthOf = (id: CurveId, n: number) => pathLength(chordPath(CURVES[id], n));

describe('arc length', () => {
  test('the smooth path has the known lengths', () => {
    expect(lengthOf('parabola', Infinity)).toBeCloseTo(Math.sqrt(5) + Math.asinh(2) / 2, 3);
    expect(lengthOf('wave', Infinity)).toBeCloseTo(7.6404, 3);
    expect(lengthOf('circle', Infinity)).toBeCloseTo(Math.PI / 2, 3);
    expect(lengthOf('chain', Infinity)).toBeCloseTo(2 * Math.sinh(1.5), 3);
  });

  test('halving the strips never shortens the chords, and they stay below the curve', () => {
    for (const id of ids) {
      const lengths = [1, 2, 4, 8, 16, 32, Infinity].map((n) => lengthOf(id, n));
      lengths.slice(1).forEach((length, i) => expect(length).toBeGreaterThanOrEqual(lengths[i] - 1e-9));
    }
  });

  test('stairs on the parabola are 4 long for every number of steps', () => {
    for (const n of [1, 2, 8, 32]) expect(pathLength(stairPath(chordPath(CURVES.parabola, n)))).toBeCloseTo(4, 10);
  });

  test('the areas of the bars are the lengths of the chords', () => {
    for (const id of ids) {
      for (const n of [1, 4, 32]) {
        const { from, to } = CURVES[id];
        const width = (to - from) / n;
        const area = Array.from({ length: n }, (_, k) => stripAt(CURVES[id], n, from + (k + 0.5) * width).stretch * width);
        expect(area.reduce((a, b) => a + b)).toBeCloseTo(lengthOf(id, n), 10);
      }
    }
  });

  test('strips include both ends and the vertical end of the circle', () => {
    expect(stripAt(CURVES.parabola, 4, 2).to).toBe(2);
    expect(stripAt(CURVES.parabola, 4, 1).from).toBe(1);
    expect(stripAt(CURVES.circle, Infinity, 1).stretch).toBe(Infinity);
    expect(stripAt(CURVES.parabola, Infinity, 1).stretch).toBeCloseTo(Math.SQRT2, 12);
  });

  test('straightening keeps every length and ends level on the floor', () => {
    for (const path of [chordPath(CURVES.wave, 8), stairPath(chordPath(CURVES.chain, 4))]) {
      expect(unfold(path, 0).at(-1)!.y).toBeCloseTo(path.at(-1)!.y, 10);
      expect(pathLength(unfold(path, 0.4))).toBeCloseTo(pathLength(path), 10);
      const flat = unfold(path, 1);
      expect(flat.every((p) => Math.abs(p.y) < 1e-12)).toBe(true);
      expect(flat.at(-1)!.x - flat[0].x).toBeCloseTo(pathLength(path), 10);
    }
  });

  test('while the path straightens, each bar stays below its piece and keeps its area', () => {
    for (const id of ids) {
      const chords = chordPath(CURVES[id], 4);
      for (const amount of [0, 0.3, 1]) {
        const now = unfold(chords, amount);
        chords.slice(1).forEach((p, k) => {
          const width = p.x - chords[k].x;
          const bar = barAt((p.y - chords[k].y) / width, amount);
          const wide = now[k + 1].x - now[k].x;
          expect(bar.top * wide).toBeCloseTo(pathLength([chords[k], p]), 10);
          expect(bar.floor * wide).toBeCloseTo(width, 10);
          if (amount === 1) expect(bar.top).toBeCloseTo(1, 12);
        });
      }
    }
  });

  test('a point is carried with its piece, both ways, and stays on the path', () => {
    const chords = chordPath(CURVES.parabola, 4);
    const flat = unfold(chords, 1);
    const there = carry(chords, flat, 1.25);
    expect(there.x).toBeCloseTo((flat[2].x + flat[3].x) / 2, 12);
    expect(carry(flat, chords, there.x).x).toBeCloseTo(1.25, 12);
    expect(carry(flat, chords, 99).x).toBe(2);
    expect(carry(flat, chords, -99).x).toBe(0);
  });

  test('the seen floor grows by whole strips and stays whole when the strips change', () => {
    const { parabola } = CURVES;
    const first = cover(parabola, 4, null, 1.25);
    expect(first).toEqual([1, 1.5]);
    expect(cover(parabola, 4, first, 1.25)).toEqual(first);
    expect(cover(parabola, 4, first, 0.25)).toEqual([0, 1.5]);
    expect(cover(parabola, 2, first, 1.25)).toEqual([1, 2]);
    expect(cover(parabola, Infinity, null, 0.7)).toEqual([0.7, 0.7]);
    expect(cover(parabola, Infinity, [0.7, 0.9], 2)).toEqual([0.7, 2]);
  });
});
