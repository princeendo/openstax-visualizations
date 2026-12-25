import { describe, expect, test } from 'bun:test';
import {
  evaluateGreensTheorem,
  GREENS_FIELDS,
  GREENS_REGIONS,
  type GreensFieldId,
  type GreensRegionId,
} from './math';

describe('greens-theorem-circulation math', () => {
  test('Green theorem identity holds across all regions, fields, and grid refinements N', () => {
    const regions: GreensRegionId[] = ['square', 'quarter-disk'];
    const fields: GreensFieldId[] = ['rotation', 'shear', 'conservative'];
    const ns = [1, 2, 3, 5, 6];

    for (const region of regions) {
      for (const field of fields) {
        for (const n of ns) {
          const ev = evaluateGreensTheorem(region, field, n);
          expect(ev.cells.length).toBe(n * n);
          expect(Math.abs(ev.sumMicroCirculation - ev.boundaryCirculation)).toBeLessThan(1e-10);
          expect(Math.abs(ev.boundaryCirculation - ev.doubleIntegralCurl)).toBeLessThan(1e-10);
          expect(Math.abs(ev.interiorCancellationSum)).toBeLessThan(1e-11);
        }
      }
    }
  });

  test('matches exact closed-form integrals for square [0,2]^2', () => {
    const rot = evaluateGreensTheorem('square', 'rotation', 3);
    expect(rot.doubleIntegralCurl).toBeCloseTo(8, 10);
    expect(rot.boundaryCirculation).toBeCloseTo(8, 10);

    const shear = evaluateGreensTheorem('square', 'shear', 4);
    expect(shear.doubleIntegralCurl).toBeCloseTo(4, 10);
    expect(shear.boundaryCirculation).toBeCloseTo(4, 10);

    const cons = evaluateGreensTheorem('square', 'conservative', 3);
    expect(cons.doubleIntegralCurl).toBeCloseTo(0, 12);
    expect(cons.boundaryCirculation).toBeCloseTo(0, 12);
  });

  test('matches exact closed-form integrals for quarter disk x^2 + y^2 <= 4', () => {
    const rot = evaluateGreensTheorem('quarter-disk', 'rotation', 4);
    expect(rot.doubleIntegralCurl).toBeCloseTo(2 * Math.PI, 8);
    expect(rot.boundaryCirculation).toBeCloseTo(2 * Math.PI, 8);

    const shear = evaluateGreensTheorem('quarter-disk', 'shear', 4);
    expect(shear.doubleIntegralCurl).toBeCloseTo(8 / 3, 8);
    expect(shear.boundaryCirculation).toBeCloseTo(8 / 3, 8);

    const cons = evaluateGreensTheorem('quarter-disk', 'conservative', 4);
    expect(cons.doubleIntegralCurl).toBeCloseTo(0, 12);
  });

  test('every shared interior edge cancels pair-for-pair to zero', () => {
    for (const region of GREENS_REGIONS) {
      for (const field of GREENS_FIELDS) {
        const ev = evaluateGreensTheorem(region.id, field.id, 4);
        expect(ev.interiorPairs.length).toBe(2 * 4 * 3);
        for (const pair of ev.interiorPairs) {
          expect(Math.abs(pair.netSum)).toBeLessThan(1e-12);
          expect(pair.forwardCirculation).toBeCloseTo(-pair.backwardCirculation, 12);
        }
      }
    }
  });

  test('cell-level Green theorem holds for each individual micro-cell', () => {
    const ev = evaluateGreensTheorem('quarter-disk', 'shear', 3);
    for (const cell of ev.cells) {
      expect(cell.circulation).toBeCloseTo(cell.doubleIntegral, 9);
    }
  });
});

import { sharedWall } from './math';
test('every removable wall belongs to two distinct neighbors with opposite integrals', () => {
  for (const region of GREENS_REGIONS) {
    const grid = evaluateGreensTheorem(region.id, 'shear', 4);
    const pairs = new Set<string>();
    for (const a of grid.cells)
      for (const b of grid.cells) {
        const wall = sharedWall(a, b);
        expect(!!wall).toBe(Math.abs(a.i - b.i) + Math.abs(a.j - b.j) === 1);
        if (!wall) continue;
        pairs.add(wall.key);
        expect(wall.first + wall.second).toBeCloseTo(0, 11);
      }
    expect(pairs.size).toBe(grid.interiorPairs.length);
  }
});
