import { describe, expect, test } from 'bun:test';
import {
  computeExactSurfaceArea,
  computeSurfaceAreaSummary,
} from './math';

describe('surface-area-frustums math', () => {
  test('straight cone frustum sum matches exact surface area even at n = 2', () => {
    const s2 = computeSurfaceAreaSummary('cone', 0, 3, 2);
    const s16 = computeSurfaceAreaSummary('cone', 0, 3, 16);
    expect(s2.frustumTotal).toBeCloseTo(s2.exactArea, 9);
    expect(s2.frustumError).toBeLessThan(1e-9);
    expect(s16.frustumTotal).toBeCloseTo(s2.exactArea, 9);
  });

  test('flat cylinder rings underestimate sloped surfaces even as n grows large (staircase paradox)', () => {
    const coneHighN = computeSurfaceAreaSummary('cone', 0, 3, 200);
    const expectedRatio = 1 / Math.hypot(1, 0.6);
    expect(coneHighN.cylinderTotal / coneHighN.exactArea).toBeCloseTo(expectedRatio, 5);
    expect(coneHighN.cylinderError).toBeGreaterThan(4);

    const paraHighN = computeSurfaceAreaSummary('parabola', 0, 2.4, 200);
    expect(paraHighN.cylinderTotal).toBeLessThan(paraHighN.exactArea - 2);
    expect(paraHighN.frustumError).toBeLessThan(0.01);
  });

  test('spherical zone obeys Archimedes hat-box theorem 4*pi*(b - a) and frustums converge', () => {
    const exact = computeExactSurfaceArea('sphere', -1.8, 1.8);
    expect(exact).toBeCloseTo(4 * Math.PI * 3.6, 8);

    const s4 = computeSurfaceAreaSummary('sphere', -1.8, 1.8, 4);
    const s24 = computeSurfaceAreaSummary('sphere', -1.8, 1.8, 24);
    expect(s24.frustumError).toBeLessThan(s4.frustumError);
    expect(s24.frustumError).toBeLessThan(0.1);
  });

  test('each frustum band satisfies 2*pi*rAvg*ds and sums to total', () => {
    const summary = computeSurfaceAreaSummary('parabola', 0, 2.4, 8);
    let total = 0;
    for (const band of summary.bands) {
      expect(band.ds).toBeCloseTo(Math.hypot(band.dx, band.dr), 10);
      expect(band.frustumArea).toBeCloseTo(2 * Math.PI * band.rAvg * band.ds, 10);
      expect(band.cylinderArea).toBeCloseTo(2 * Math.PI * band.rAvg * band.dx, 10);
      total += band.frustumArea;
    }
    expect(total).toBeCloseTo(summary.frustumTotal, 10);
  });
});
