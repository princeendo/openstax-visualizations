import { describe, expect, test } from 'bun:test';
import { T_MAX, besideAxis, cuts, onSheet, sector, sheetToT, turnSheet, type Point2D } from './math';

const area = (points: Point2D[]) =>
  Math.abs(points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length];
    return sum + p.x * q.y - q.x * p.y;
  }, 0)) / 2;

describe('hyperbolic-functions math', () => {
  test('the turned sheet carries (e^-t, e^t) to (cosh t, sinh t)', () => {
    for (const t of [-1.3, 0, 0.8]) {
      expect(turnSheet(onSheet(t), 0)).toEqual(onSheet(t));
      const p = turnSheet(onSheet(t), 1);
      expect(p.x).toBeCloseTo(Math.cosh(t), 10);
      expect(p.y).toBeCloseTo(Math.sinh(t), 10);
    }
  });

  test('eᵗ on the first old ruler moves eᵗ/2 across and up, and e⁻ᵗ on the other moves e⁻ᵗ/2 across and down', () => {
    const [up, down] = [turnSheet({ x: 0, y: Math.exp(0.7) }, 1), turnSheet({ x: Math.exp(-0.7), y: 0 }, 1)];
    expect(up.x).toBeCloseTo(Math.exp(0.7) / 2, 10);
    expect(up.y).toBeCloseTo(Math.exp(0.7) / 2, 10);
    expect(down.x).toBeCloseTo(Math.exp(-0.7) / 2, 10);
    expect(down.y).toBeCloseTo(-Math.exp(-0.7) / 2, 10);
  });

  test('a pointer on the curve gives its t at every turn', () => {
    for (const turn of [0, 0.4, 1]) {
      for (const t of [-1.3, 0, 0.8]) expect(sheetToT(turnSheet(onSheet(t), turn), turn)).toBeCloseTo(t, 10);
    }
    expect(sheetToT({ x: 0, y: 50 }, 0)).toBe(T_MAX);
  });

  test('the region beside the axis and the sector both have area |t|, and t/2 after the turn', () => {
    for (const t of [1.2, -0.7]) {
      for (const shape of [besideAxis(0, t), sector(0, t)]) {
        expect(area(shape)).toBeCloseTo(Math.abs(t), 2);
        expect(area(shape.map((p) => turnSheet(p, 1)))).toBeCloseTo(Math.abs(t) / 2, 2);
      }
    }
  });

  test('cuts end exactly at the end', () => {
    expect(cuts(0.5, 0.2)).toEqual([0, 0.2, 0.4, 0.5]);
    expect(cuts(-0.4, 0.2)).toEqual([-0, -0.2, -0.4]);
    expect(cuts(0, 0.2)).toHaveLength(1);
  });

  test('the chain from its lowest point to t is sinh t long', () => {
    let length = 0;
    for (let i = 0; i < 400; i += 1) length += Math.hypot(1.5 / 400, Math.cosh((1.5 * (i + 1)) / 400) - Math.cosh((1.5 * i) / 400));
    expect(length).toBeCloseTo(Math.sinh(1.5), 4);
  });
});
