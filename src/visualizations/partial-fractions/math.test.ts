import { describe, expect, test } from 'bun:test';
import { areaOf, branches, FRACTIONS, isWall, snapDistance, snapSize, spread, strength, takeAway, valueAt } from './math';

const FORMULAS: Record<string, (x: number) => number> = {
  split: (x) => (3 * x - 1) / ((x + 1) * (x - 2)),
  cancel: (x) => 4 / (x * x - 1),
  repeated: (x) => (x + 3) / (x - 1) ** 2,
};

describe('partial-fractions math', () => {
  test('the pieces add up to each fraction', () => {
    for (const { id, pieces } of FRACTIONS) {
      for (const x of [-4.5, -1.5, 0, 0.4, 1.7, 2.6, 5]) expect(valueAt(pieces, x)).toBeCloseTo(FORMULAS[id](x), 10);
    }
  });

  test('only the right size at the right wall removes a wall', () => {
    const { pieces } = FRACTIONS[0];
    expect(isWall(takeAway(pieces, { c: -1, k: snapSize(1.34), m: 1 }), -1)).toBe(false);
    expect(isWall(takeAway(pieces, { c: -1, k: 1.25, m: 1 }), -1)).toBe(true);
    for (let k = -5; k <= 5; k += 0.5) expect(isWall(takeAway(pieces, { c: 2, k, m: 1 }), -1)).toBe(true);
  });

  test('no simple piece removes the repeated wall, and the square piece leaves a simple one', () => {
    const { pieces } = FRACTIONS[2];
    for (let i = -60; i <= 60; i += 1) expect(isWall(takeAway(pieces, { c: 1, k: i / 12, m: 1 }), 1)).toBe(true);
    const left = takeAway(pieces, { c: 1, k: 4, m: 2 });
    expect(strength(left, 1, 2)).toBe(0);
    expect(strength(left, 1, 1)).toBe(1);
  });

  test('piece areas add up to the area under R', () => {
    for (const { id, pieces, bounds: [a, b] } of FRACTIONS) {
      const n = 2000;
      const dx = (b - a) / n;
      let sum = 0;
      for (let i = 0; i < n; i += 1) sum += FORMULAS[id](a + (i + 0.5) * dx) * dx;
      expect(pieces.reduce((total, p) => total + areaOf(p, a, b), 0)).toBeCloseTo(sum, 5);
    }
  });

  test('a distance steps across the wall and never stops on it', () => {
    expect(snapDistance(0, 0.05, 1.5)).toBe(-0.05);
    expect(snapDistance(0, -0.05, 1.5)).toBe(0.05);
    expect(snapDistance(0.01, 0.4, 1.5)).toBe(0.05);
    expect(snapDistance(-3, 0.4, 1.5)).toBe(-1.5);
  });

  test('three labels stay apart and in order, also when heights are equal', () => {
    expect(spread([50, 50, 50], 16)).toEqual([34, 50, 66]);
    expect(spread([80, 50, 48], 16)).toEqual([80, 50, 34]);
    expect(spread([10, 90, 50], 16)).toEqual([10, 90, 50]);
  });

  test('branches stop at the walls and come close to them', () => {
    const parts = branches(-5, 6, [-1, 2]);
    expect(parts).toHaveLength(3);
    expect(parts[0].at(-1)).toBeCloseTo(-1.001, 6);
    expect(parts[1][0]).toBeCloseTo(-0.999, 6);
    expect(parts[2].at(-1)).toBe(6);
  });
});
