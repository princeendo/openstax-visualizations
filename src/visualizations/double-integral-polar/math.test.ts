import { describe, expect, test } from 'bun:test';
import {
  computePolarGrid,
  exactPolarIntegral,
  POLAR_INTEGRANDS,
  POLAR_SECTOR_PRESETS,
  unwrapAngleInSector,
} from './math';

describe('double-integral-polar math', () => {
  test('polar patch area rMid * dr * dTheta equals exact annulus sector area 0.5*(r1^2 - r0^2)*dTheta', () => {
    for (const preset of POLAR_SECTOR_PRESETS) {
      const grid = computePolarGrid(preset.id, 'one', 5, 8);
      for (const patch of grid.patches) {
        const exactSectorArea = 0.5 * (patch.r1 * patch.r1 - patch.r0 * patch.r0) * patch.dTheta;
        expect(patch.polarArea).toBeCloseTo(exactSectorArea, 12);
      }
      expect(grid.riemannSum).toBeCloseTo(grid.exactIntegral, 12);
    }
  });

  test('outer patch area scales linearly with midpoint radius rMid at fixed dr and dTheta', () => {
    const grid = computePolarGrid('annular-sector', 'one', 5, 8);
    const inner = grid.patches.find((p) => p.rIdx === 0 && p.thetaIdx === 0)!;
    const outer = grid.patches.find((p) => p.rIdx === 4 && p.thetaIdx === 0)!;

    expect(outer.polarArea / inner.polarArea).toBeCloseTo(outer.rMid / inner.rMid, 12);
    expect(outer.arcLengthMid / inner.arcLengthMid).toBeCloseTo(outer.rMid / inner.rMid, 12);
  });

  test('origin wedge innermost ring pinches to triangle area 0.5 * dr^2 * dTheta', () => {
    const grid = computePolarGrid('origin-wedge', 'one', 6, 10);
    const inner = grid.patches.find((p) => p.rIdx === 0 && p.thetaIdx === 0)!;
    expect(inner.r0).toBe(0);
    expect(inner.rMid).toBeCloseTo(0.5 * grid.dr, 12);
    expect(inner.polarArea).toBeCloseTo(0.5 * grid.dr * grid.dr * grid.dTheta, 12);
  });

  test('refining nr and nTheta converges polar Riemann sum to exact integral for all integrands', () => {
    for (const preset of POLAR_SECTOR_PRESETS) {
      for (const integ of POLAR_INTEGRANDS) {
        const coarse = computePolarGrid(preset.id, integ.id, 3, 4);
        const fine = computePolarGrid(preset.id, integ.id, 40, 60);
        const exact = exactPolarIntegral(preset.id, integ.id);

        expect(fine.exactIntegral).toBeCloseTo(exact, 12);
        expect(fine.absError).toBeLessThan(0.005);
        if (integ.id !== 'one') {
          expect(fine.absError).toBeLessThanOrEqual(coarse.absError + 1e-12);
        }
      }
    }
  });

  test('naive dr * dTheta sum diverges from true polar integral because factor r is missing', () => {
    const grid = computePolarGrid('annular-sector', 'one', 6, 10);
    expect(Math.abs(grid.naiveSum - grid.exactIntegral)).toBeGreaterThan(1.5);
  });

  test('unwrapAngleInSector maps angles cleanly into [tMin, tMax]', () => {
    const tMin = Math.PI / 10;
    const tMax = (4 * Math.PI) / 5;
    expect(unwrapAngleInSector(Math.PI / 2, tMin, tMax)).toBeCloseTo(Math.PI / 2, 12);
    expect(unwrapAngleInSector(-Math.PI / 2, tMin, tMax)).toBeCloseTo(tMin, 12);
  });
});

test('any pinned pair shares the midpoint radius, arc and area ratios', () => {
  for (const preset of POLAR_SECTOR_PRESETS) {
    const { patches, dr } = computePolarGrid(preset.id, 'cos-mod', 8, 14);
    const pin = patches[0];
    for (const p of patches) {
      const ratio = p.rMid / pin.rMid;
      expect(p.arcLengthMid / pin.arcLengthMid).toBeCloseTo(ratio, 10);
      expect(p.polarArea / pin.polarArea).toBeCloseTo(ratio, 10);
      expect(p.arcLengthMid * dr).toBeCloseTo(p.polarArea, 12);
    }
  }
});
