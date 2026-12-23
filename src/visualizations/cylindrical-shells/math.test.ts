import { describe, expect, test } from 'bun:test';
import { EXAMPLES, sheetArea, slabArea, stripX, volumeOverPi, wall } from './math';

const integrate = (g: (v: number) => number, to: number, n = 4000) =>
  Array.from({ length: n }, (_, i) => g(((i + 0.5) * to) / n)).reduce((a, b) => a + b, 0) * (to / n);

describe('cylindrical-shells math', () => {
  test('shells and level slabs both give the exact volume', () => {
    for (const ex of Object.values(EXAMPLES)) {
      for (const axis of ex.id === 'moved' ? [0, -0.5, -1] : [0]) {
        const exact = volumeOverPi(ex, axis) * Math.PI;
        expect(integrate((x) => sheetArea(ex, x, axis), ex.xMax)).toBeCloseTo(exact, 3);
        expect(integrate((y) => slabArea(ex, y, axis), ex.yMax)).toBeCloseTo(exact, 3);
      }
    }
    expect(volumeOverPi(EXAMPLES.moved, -1)).toBeCloseTo(56 / 3, 9);
  });

  test('both graphs fit their frames', () => {
    for (const ex of Object.values(EXAMPLES)) {
      const axis = ex.id === 'moved' ? -1 : 0;
      for (let i = 0; i <= 100; i += 1) {
        expect(sheetArea(ex, (i * ex.xMax) / 100, axis)).toBeLessThan(ex.sheetMax);
        expect(slabArea(ex, (i * ex.yMax) / 100, axis)).toBeLessThanOrEqual(ex.slabMax + 1e-9);
      }
    }
  });

  test('the largest shell is not the tallest strip', () => {
    const best = (id: 'dome' | 'arch') => {
      const areas = Array.from({ length: 10 }, (_, k) => sheetArea(EXAMPLES[id], stripX(EXAMPLES[id], k), 0));
      return areas.indexOf(Math.max(...areas));
    };
    expect(best('dome')).toBe(5);
    expect(best('arch')).toBe(6);
  });

  test('the wall keeps its length while it opens', () => {
    const closed = wall(1.5, 0);
    for (const end of [closed[0], closed[72]]) {
      expect(end.x).toBeCloseTo(1.5, 6);
      expect(end.z).toBeCloseTo(0, 6);
    }
    for (const open of [0, 0.3, 0.7, 1]) {
      const points = wall(1.5, open, 400);
      const length = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.z - points[i].z), 0);
      expect(length).toBeCloseTo(3 * Math.PI, 2);
    }
    const flat = wall(1.5, 1);
    expect(flat[72].x - flat[0].x).toBeCloseTo(3 * Math.PI, 6);
    expect(flat.every((p) => Math.abs(p.z) < 1e-9)).toBe(true);
  });
});
