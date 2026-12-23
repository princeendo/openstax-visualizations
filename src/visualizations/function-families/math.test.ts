import { describe, expect, test } from 'bun:test';
import { clusterRoots, evaluateCubic, HOME, intervalSigns, powerTex, ROOT_LIMIT, stripReach, zoomView, type Roots } from './math';

describe('function-families math', () => {
  test('clusterRoots counts the factors at each root', () => {
    expect(clusterRoots([1.8, -1, -1])).toEqual([{ x: -1, multiplicity: 2 }, { x: 1.8, multiplicity: 1 }]);
    expect(clusterRoots([0.5, 0.5, 0.5])).toEqual([{ x: 0.5, multiplicity: 3 }]);
  });

  test('p keeps its sign at a double root and changes it at single and triple roots', () => {
    expect(intervalSigns([-2, 0, 1.5], 0.4)).toEqual([-1, 1, -1, 1]);
    expect(intervalSigns([-1, -1, 1.8], 0.35)).toEqual([-1, -1, 1]);
    expect(intervalSigns([-1, -1, 1.8], -0.35)).toEqual([1, 1, -1]);
    expect(intervalSigns([1, 1, 1], 1)).toEqual([-1, 1]);
  });

  test('zoom 0 is the opening view whatever the root', () => {
    const { bounds } = zoomView([-1, -1, 1.8], 0.35, { x: -1, multiplicity: 2 }, 0);
    expect(bounds.xMin).toBeCloseTo(-HOME.x, 10);
    expect(bounds.xMax).toBeCloseTo(HOME.x, 10);
    expect(bounds.yMax).toBeCloseTo(HOME.y, 10);
  });

  test('p approaches the matching power function close in and far out', () => {
    const cases: Array<[Roots, number]> = [[[-1, -1, 1.8], 0.35], [[-2, 0, 1.5], -0.4], [[0.5, 0.55, 3], 1]];
    for (const [roots, c] of cases) {
      for (const focus of clusterRoots(roots)) {
        for (const zoom of [1, -1]) {
          const { match, half, bounds, close } = zoomView(roots, c, focus, zoom);
          const x = zoom > 0 ? match.at + half / 2 : half;
          expect(Math.abs(evaluateCubic(roots, c, x) / (match.k * (x - match.at) ** match.power) - 1)).toBeLessThan(0.15);
          expect(match.at).toBeGreaterThan(bounds.xMin);
          expect(match.at).toBeLessThan(bounds.xMax);
          expect(close).toBe(zoom > 0);
        }
      }
    }
    expect(zoomView([-1, -1, 1.8], 0.35, { x: -1, multiplicity: 2 }, 1).match.k).toBeCloseTo(-0.98, 10);
  });

  test('a triple root is its own power function at every zoom', () => {
    const { match, bounds } = zoomView([1, 1, 1], 0.5, { x: 1, multiplicity: 3 }, 1);
    expect(match).toEqual({ at: 1, power: 3, k: 0.5 });
    expect(bounds.xMax - bounds.xMin).toBeCloseTo(0.5, 10);
  });

  test('strips share one scale until zooming in, and their lines always fit', () => {
    for (const zoom of [-1, -0.5, 0, 0.3, 1]) {
      const roots: Roots = [-ROOT_LIMIT, 0, ROOT_LIMIT];
      const { half, center, bounds } = zoomView(roots, 1, { x: ROOT_LIMIT, multiplicity: 1 }, zoom);
      const reaches = roots.map((r) => stripReach(r, half, center, zoom));
      expect(new Set(reaches).size).toBe(zoom > 0 ? 3 : 1);
      roots.forEach((r, i) => {
        expect(reaches[i] + 1e-9).toBeGreaterThanOrEqual(Math.max(Math.abs(bounds.xMin - r), Math.abs(bounds.xMax - r)));
      });
      if (zoom === 1) expect(reaches[2]).toBeLessThan(0.3);
    }
  });

  test('powerTex drops a scale of 1, trims zeros and keeps small constants', () => {
    expect(powerTex(0.000125, [{ at: 0, power: 1 }])).toBe('0.000125x');
    expect(powerTex(-0.98, [{ at: -1, power: 2 }])).toBe('-0.98(x + 1)^2');
    expect(powerTex(1, [{ at: 0, power: 1 }, { at: 1.5, power: 1 }])).toBe('x(x - 1.5)');
    expect(powerTex(-1, [{ at: 0, power: 3 }])).toBe('-x^3');
  });
});
