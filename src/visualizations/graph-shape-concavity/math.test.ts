import { describe, expect, test } from 'bun:test';
import { CURVES, REACH, bendsAt, chain, matchInput, onCircle, pieces, share } from './math';

const names = (id: keyof typeof CURVES) => pieces(CURVES[id]).map(({ rise, bend }) => `${rise > 0 ? 'rise' : 'fall'}${bend > 0 ? '∪' : '∩'}`);

describe('graph-shape-concavity math', () => {
  test('derivatives and their listed zeros agree with f', () => {
    const h = 1e-4;
    for (const { f, slope, second, levels, flats } of Object.values(CURVES)) {
      for (const x of [-2.1, -0.7, 0.25, 1.3]) {
        expect(slope(x)).toBeCloseTo((f(x + h) - f(x - h)) / (2 * h), 5);
        expect(second(x)).toBeCloseTo((slope(x + h) - slope(x - h)) / (2 * h), 5);
      }
      for (const x of levels) expect(slope(x)).toBeCloseTo(0, 9);
      for (const x of flats) expect(second(x)).toBeCloseTo(0, 9);
    }
  });

  test('each piece is one quarter, and slope and bend keep one sign inside it', () => {
    expect(names('cubic')).toEqual(['rise∩', 'fall∩', 'fall∪', 'rise∪']);
    expect(names('quartic')).toEqual(['fall∪', 'rise∪', 'rise∩', 'fall∩', 'fall∪', 'rise∪']);
    expect(names('flat')).toEqual(['rise∩', 'rise∪']);
    expect(names('fourth')).toEqual(['fall∪', 'rise∪']);
    expect(names('bell')).toEqual(['rise∪', 'rise∩', 'fall∩', 'fall∪']);
    for (const curve of Object.values(CURVES)) {
      for (const { from, to, rise, bend } of pieces(curve)) {
        for (let i = 1; i < 20; i += 1) {
          const x = from + ((to - from) * i) / 20;
          expect(Math.sign(curve.slope(x))).toBe(rise);
          expect(Math.sign(curve.second(x))).toBe(bend);
        }
      }
    }
  });

  test('f″ = 0 is an inflection only when the bend changes', () => {
    expect(bendsAt(pieces(CURVES.flat), 0)).toEqual([-1, 1]);
    expect(bendsAt(pieces(CURVES.fourth), 0)).toEqual([1]);
    expect(bendsAt(pieces(CURVES.cubic), -1)).toEqual([-1]);
  });

  test('the circle has the same slope at R, and opposite bends give opposite points', () => {
    for (const m of [-3, -0.9, 0, 2]) {
      const [u, v] = onCircle(m, -1);
      expect(v).toBeGreaterThan(0);
      expect(-u / v).toBeCloseTo(m, 9);
      const [s, t] = onCircle(m, 1);
      expect(s + u).toBeCloseTo(0, 9);
      expect(t + v).toBeCloseTo(0, 9);
    }
  });

  test('a point on the circle finds its way back to the graph', () => {
    for (const curve of Object.values(CURVES)) {
      const parts = pieces(curve);
      for (const x of [-2.2, -1.4, -0.5, 0.6, 1.5, 2.3]) {
        const [bend] = bendsAt(parts, x);
        expect(Math.abs(matchInput(curve, parts, ...onCircle(curve.slope(x), bend), x) - x)).toBeLessThan(0.01);
      }
    }
    // 0.15x³ never falls, so the falling quarters lead only to its level spot.
    expect(matchInput(CURVES.flat, pieces(CURVES.flat), 0.7, 0.7, -1)).toBeCloseTo(0, 1);
    expect(matchInput(CURVES.bell, pieces(CURVES.bell), 0.1, -1, 2)).toBeLessThanOrEqual(REACH);
  });

  test('a chain keeps its proportions and stays in the frame', () => {
    expect(chain([1, -0.5], 0, [-1, 2])).toEqual([0, 1, 0.5]);
    const long = chain([-2, -2, 1], 1, [-1, 1]);
    expect(Math.min(...long)).toBeCloseTo(-1, 9);
    expect(Math.max(...long)).toBeCloseTo(1, 9);
    expect(long[0] - long[1]).toBeCloseTo(2 * (long[3] - long[2]), 9);
  });

  test('correct pieces meet at an inflection with one finite slope', () => {
    for (const curve of Object.values(CURVES)) {
      const parts = pieces(curve);
      const end = (i: number) => {
        const [angle, { from, to }] = [share(curve, parts, i, parts[i]), parts[i]];
        // The stretched arc: x = rx sin a, y = ry (1 − cos a).
        const [rx, ry] = [(to - from) / Math.sin(angle), Math.abs(curve.f(to) - curve.f(from)) / (1 - Math.cos(angle))];
        return (ry / rx) * Math.tan(angle);
      };
      parts.forEach((part, i) => {
        expect(end(i)).toBeLessThan(8);
        if (i > 0 && parts[i - 1].bend !== part.bend && !curve.levels.includes(part.from)) expect(end(i)).toBeCloseTo(end(i - 1), 9);
      });
    }
  });
});
