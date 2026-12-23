import { describe, expect, test } from 'bun:test';
import { flatten, RELATIONS, type Relation } from './math';

const get = (id: string): Relation => RELATIONS.find((r) => r.id === id)!;

describe('function-domain-range math', () => {
  test('every sampled point is one of the outputs at its x', () => {
    for (const relation of RELATIONS) {
      for (const p of relation.branches.flat()) {
        const error = Math.min(...relation.outputs(p.x).map((y) => Math.abs(y - p.y)));
        expect(error / Math.max(1, Math.abs(p.y))).toBeLessThan(1e-6);
      }
    }
  });

  test('the x-shadow is doubled exactly when some input has two outputs', () => {
    for (const relation of RELATIONS) {
      const most = Math.max(...relation.branches.flat().map((p) => relation.outputs(p.x).length));
      expect(relation.doubled.x).toBe(most === 2);
    }
  });

  test('the circle has two outputs inside, one at each end and none outside', () => {
    expect([-2.05, -2, 1, 2, 2.05].map((x) => get('circle').outputs(x).length)).toEqual([0, 1, 2, 1, 0]);
  });

  test('a doubled y-shadow pairs x with −x, at the same height', () => {
    for (const relation of RELATIONS.filter((r) => r.doubled.y)) {
      for (const x of [0.5, 1, 2]) expect(relation.outputs(-x)).toEqual(relation.outputs(x));
    }
  });

  test('missing inputs have no output', () => {
    expect(get('reciprocal').outputs(0.5)).toEqual([]);
    expect(get('root').outputs(-2.05)).toEqual([]);
    expect(get('root').outputs(-2)).toEqual([0]);
  });

  test('flattening lands points on the axis, in two layers only where two land', () => {
    const circle = get('circle');
    expect(flatten({ x: 1, y: 1.7 }, circle, 'x', 0)).toEqual({ x: 1, y: 1.7, layer: 0 });
    expect(flatten({ x: 1, y: 1.7 }, circle, 'x', 1)).toEqual({ x: 1, y: 0, layer: 1 });
    expect(flatten({ x: 1, y: -1.7 }, circle, 'x', 1).layer).toBe(-1);
    expect(flatten({ x: 2, y: 0 }, circle, 'x', 1).layer).toBe(0);
    expect(flatten({ x: -1, y: 1.7 }, get('semicircle'), 'y', 1)).toEqual({ x: -0, y: 1.7, layer: -1 });
  });
});
