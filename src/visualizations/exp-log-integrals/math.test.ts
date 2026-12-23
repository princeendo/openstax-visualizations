import { describe, expect, test } from 'bun:test';
import { area, clampTurns, expArea, expScene, factorRange, height, snapRatio, stripEdges, tilesInside, turnRange } from './math';

/** Midpoint sum, which knows nothing about logarithms. */
function sum(f: (t: number) => number, from: number, to: number, n = 4000): number {
  const dt = (to - from) / n;
  let total = 0;
  for (let i = 0; i < n; i += 1) total += f(from + (i + 0.5) * dt) * dt;
  return total;
}

describe('exp-log-integrals math', () => {
  test('areas agree with strips in both directions', () => {
    for (const power of [1, 2] as const) {
      for (const [from, to] of [[1, 2], [2, 4], [1, 0.25]]) {
        expect(area(power, from, to)).toBeCloseTo(sum((t) => height(power, t), from, to), 5);
      }
    }
    for (const k of [-0.8, 0.5]) for (const x of [-2, 0, 1]) expect(expArea(k, x)).toBeCloseTo(sum((t) => Math.exp(k * t), 0, x), 5);
  });

  test('a stretch keeps the area under 1/t and halves it under 1/t²', () => {
    expect(area(1, 2, 4)).toBeCloseTo(area(1, 1, 2), 12);
    expect(area(2, 2, 4)).toBeCloseTo(area(2, 1, 2) / 2, 12);
  });

  test('tiles land exactly on the ends of both windows', () => {
    expect(tilesInside(2, 1, 8)).toEqual([0, 1, 2]);
    expect(tilesInside(2, 0.25, 2)).toEqual([-2, -1, 0]);
    expect(tilesInside(2, 1, 3.9)).toEqual([0]);
    expect(Math.floor(turnRange(2, false)[1])).toBe(2);
    expect(Math.ceil(turnRange(2, true)[0])).toBe(-2);
    expect(turnRange(2.8, false)[1]).toBeGreaterThan(1);
  });

  test('a tile dragged past either end lands exactly', () => {
    expect(clampTurns(-9, turnRange(2, true))).toBe(-2);
    expect(clampTurns(9, turnRange(2, false))).toBe(2);
    expect(clampTurns(1.3, turnRange(2, false))).toBe(1.3);
  });

  test('a dragged ratio catches on e and a product stays inside the window', () => {
    expect(area(1, 1, snapRatio(2.71, [1.2, 2.8], 0.012))).toBe(1);
    // An arrow key moves the slider from 2.72 to one of its neighbors.
    expect([2.71, 2.72, 2.73].map((value) => snapRatio(value, [1.2, 2.8]))).toEqual([2.71, Math.E, 2.73]);
    expect(snapRatio(9, [1.2, 2.8])).toBe(2.8);
    expect(factorRange(4)).toEqual([1.2, 2]);
  });

  test('each strip under e^(kt) has the area of a slab 1/|k| wide', () => {
    expect(stripEdges(1.2)).toEqual([0, 0.5, 1, 1.2]);
    expect(stripEdges(-1)).toEqual([0, -0.5, -1]);
    expect(stripEdges(0)).toEqual([0]);
    for (const [k, x] of [[-0.8, 2.4], [1.4, 0.85], [0.5, -2.5]]) {
      const edges = stripEdges(x);
      edges.slice(1).forEach((edge, i) => {
        const slab = Math.abs(Math.exp(k * edge) - Math.exp(k * edges[i])) / Math.abs(k);
        expect(slab).toBeCloseTo(Math.abs(sum((t) => Math.exp(k * t), edges[i], edge)), 5);
      });
    }
  });

  test('every reachable exponential point is inside its window', () => {
    for (const k of [-1.4, -0.5, 0.5, 1.4]) {
      const { x, y, total, range, box } = expScene(k);
      expect(box[1] - box[0]).toBeCloseTo(1 / Math.abs(k), 12);
      expect(box[0]).toBeGreaterThanOrEqual(x[0]);
      expect(box[1]).toBeLessThanOrEqual(x[1]);
      for (const end of range) {
        expect(Math.exp(k * end)).toBeLessThanOrEqual(y);
        expect(expArea(k, end)).toBeGreaterThanOrEqual(total[0]);
        expect(expArea(k, end)).toBeLessThanOrEqual(total[1]);
      }
    }
  });
});
