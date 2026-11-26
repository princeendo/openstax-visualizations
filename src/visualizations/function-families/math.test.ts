import { describe, expect, test } from 'bun:test';
import {
  buildFactoredCubicTex,
  clusterRoots,
  evaluateCubicRoots,
  evaluateGrowthFamily,
  evaluateGrowthRace,
  sampleCubicPolynomial,
} from './math';

describe('function-families math', () => {
  test('evaluates factored cubic and includes exact zero at each root', () => {
    const roots: [number, number, number] = [-2, 0.5, 2];
    expect(evaluateCubicRoots(roots, 0.5, -2)).toBeCloseTo(0, 8);
    expect(evaluateCubicRoots(roots, 0.5, 0.5)).toBeCloseTo(0, 8);
    expect(evaluateCubicRoots(roots, 0.5, 2)).toBeCloseTo(0, 8);
    expect(evaluateCubicRoots(roots, 0.5, 1)).toBeCloseTo(0.5 * 3 * 0.5 * -1, 8);

    const pts = sampleCubicPolynomial(roots, 0.5);
    expect(pts.some((p) => p.x === 0.5 && Math.abs(p.y) < 1e-12)).toBe(true);
  });

  test('clusterRoots distinguishes cross, bounce, and triple inflection', () => {
    const distinct = clusterRoots([-2, 0, 1.5]);
    expect(distinct.map((c) => c.behavior)).toEqual(['cross', 'cross', 'cross']);

    const doubleRoot = clusterRoots([-1, -1, 2]);
    expect(doubleRoot.length).toBe(2);
    expect(doubleRoot[0].multiplicity).toBe(2);
    expect(doubleRoot[0].behavior).toBe('bounce');
    expect(doubleRoot[1].multiplicity).toBe(1);
    expect(doubleRoot[1].behavior).toBe('cross');

    const tripleRoot = clusterRoots([1, 1.02, 0.99]);
    expect(tripleRoot.length).toBe(1);
    expect(tripleRoot[0].multiplicity).toBe(3);
    expect(tripleRoot[0].behavior).toBe('inflect-cross');
  });

  test('buildFactoredCubicTex groups repeated roots cleanly', () => {
    expect(buildFactoredCubicTex([-1, -1, 2], 0.5)).toBe(
      'p(x) = 0.50(x + 1.00)^2(x - 2.00)',
    );
    expect(buildFactoredCubicTex([0, 0, 0], -1)).toBe('p(x) = -x^3');
  });

  test('growth race flips winner between 0 < x < 1 and x > 1', () => {
    // At x = 0.25: 1/(1+x^2) ≈ 0.941 > sqrt(0.25) = 0.5 > 0.25 > 0.0625 > 0.0156
    const small = evaluateGrowthRace(0.25);
    expect(small[0].id).toBe('rational');
    expect(small[1].id).toBe('radical');
    expect(small[small.length - 1].id).toBe('cubic');

    // At x = 0.8: sqrt(0.8) ≈ 0.894 beats linear, quadratic, rational, cubic
    const midSmall = evaluateGrowthRace(0.8);
    expect(midSmall[0].id).toBe('radical');

    // At x = 2: cubic (8) dominates quadratic (4) > linear (2) > radical (1.414) > rational (0.2)
    const large = evaluateGrowthRace(2);
    expect(large.map((row) => row.id)).toEqual([
      'cubic',
      'quadratic',
      'linear',
      'radical',
      'rational',
    ]);
    expect(evaluateGrowthFamily('rational', 2)).toBeCloseTo(0.2, 8);
  });
});
