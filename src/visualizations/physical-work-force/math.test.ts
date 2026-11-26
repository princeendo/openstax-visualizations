import { describe, expect, test } from 'bun:test';
import {
  TANK_HEIGHT,
  TANK_TOP_RADIUS,
  WATER_SPECIFIC_WEIGHT_KN,
  computePumpSummary,
  computeSpringSummary,
  evaluatePumpWorkDensity,
} from './math';

describe('physical-work-force math', () => {
  test('Hooke law work scales quadratically: doubling stretch quadruples work', () => {
    const w2 = computeSpringSummary(6, 2.0);
    const w4 = computeSpringSummary(6, 4.0);
    expect(w2.force).toBe(12);
    expect(w2.work).toBe(12);
    expect(w4.force).toBe(24);
    expect(w4.work).toBe(48);
    expect(w4.work / w2.work).toBeCloseTo(4, 10);
    expect(w4.halfStretchWork).toBeCloseTo(w2.work, 10);
  });

  test('full cylinder pumping work matches weight * centroid lift and bottom slices cost more', () => {
    const cyl = computePumpSummary('cylinder', TANK_HEIGHT, 1.0);
    const expectedVol = Math.PI * TANK_TOP_RADIUS * TANK_TOP_RADIUS * TANK_HEIGHT;
    const expectedWork = WATER_SPECIFIC_WEIGHT_KN * expectedVol * (TANK_HEIGHT / 2);
    expect(cyl.waterVolumeM3).toBeCloseTo(expectedVol, 8);
    expect(cyl.totalWorkKj).toBeCloseTo(expectedWork, 8);

    const lowSlice = evaluatePumpWorkDensity('cylinder', 0.5);
    const highSlice = evaluatePumpWorkDensity('cylinder', 3.5);
    expect(lowSlice).toBeGreaterThan(highSlice * 5);
  });

  test('full cone pumping work equals 1/6 of cylinder and matches numerical Riemann sum', () => {
    const cyl = computePumpSummary('cylinder', TANK_HEIGHT, 2.0);
    const cone = computePumpSummary('cone', TANK_HEIGHT, 2.0);
    expect(cone.totalWorkKj).toBeCloseTo(cyl.totalWorkKj / 6, 8);

    // Verify against midpoint Riemann sum over [0, 3.2]
    const H = 3.2;
    const conePartial = computePumpSummary('cone', H, 1.5);
    const n = 500;
    const dy = H / n;
    let riemann = 0;
    for (let i = 0; i < n; i += 1) {
      const yMid = (i + 0.5) * dy;
      riemann += evaluatePumpWorkDensity('cone', yMid) * dy;
    }
    expect(conePartial.totalWorkKj).toBeCloseTo(riemann, 4);
  });

  test('conical tank slice work density peaks at y = 2/3 * H_tank', () => {
    const yPeak = (2 / 3) * TANK_HEIGHT;
    const peakVal = evaluatePumpWorkDensity('cone', yPeak);
    expect(peakVal).toBeGreaterThan(evaluatePumpWorkDensity('cone', yPeak - 0.3));
    expect(peakVal).toBeGreaterThan(evaluatePumpWorkDensity('cone', yPeak + 0.3));
  });
});
