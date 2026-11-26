import { describe, expect, test } from 'bun:test';
import {
  computeMomentSummary,
  evaluateMomentHeight,
  getMomentPreset,
} from './math';

describe('moments-center-of-mass math', () => {
  test('right triangle centroid is at (4/3, 0.8) and balances with unequal left/right area', () => {
    const tri = computeMomentSummary('right-triangle', 4 / 3);
    expect(tri.xBar).toBeCloseTo(4 / 3, 8);
    expect(tri.yBar).toBeCloseTo(0.8, 8);
    expect(tri.isBalanced).toBe(true);
    expect(tri.tiltDegrees).toBe(0);
    // Left 1/3 of a right triangle holds 5/9 of its area, right 2/3 holds 4/9!
    expect(tri.leftMass).toBeGreaterThan(tri.rightMass);
    expect(tri.leftMass / tri.mass).toBeCloseTo(5 / 9, 4);
  });

  test('semicircle centroid is at (0, 8/(3*pi))', () => {
    const semi = computeMomentSummary('semicircle', 0);
    expect(semi.mass).toBeCloseTo(2 * Math.PI, 8);
    expect(semi.xBar).toBeCloseTo(0, 8);
    expect(semi.yBar).toBeCloseTo(8 / (3 * Math.PI), 8);
    expect(semi.isBalanced).toBe(true);
  });

  test('skewed lobe pulls xBar past geometric midpoint 1.25 to 1.50', () => {
    const meta = getMomentPreset('skew-lobe');
    const atMid = computeMomentSummary('skew-lobe', meta.geometricMidpoint);
    expect(atMid.xBar).toBeCloseTo(1.5, 8);
    expect(atMid.yBar).toBeCloseTo(25 / 28, 8);
    expect(atMid.isBalanced).toBe(false);
    expect(atMid.torque).toBeGreaterThan(0);
    expect(atMid.tiltDegrees).toBeGreaterThan(0);
  });

  test('closed-form moments match numerical Riemann slices across all presets', () => {
    for (const id of [
      'right-triangle',
      'semicircle',
      'asymmetric-arch',
      'skew-lobe',
    ] as const) {
      const meta = getMomentPreset(id);
      const summary = computeMomentSummary(id, meta.defaultFulcrum);
      const n = 600;
      const dx = (meta.b - meta.a) / n;
      let numM = 0;
      let numMy = 0;
      let numMx = 0;
      for (let i = 0; i < n; i += 1) {
        const x = meta.a + (i + 0.5) * dx;
        const y = evaluateMomentHeight(id, x);
        numM += y * dx;
        numMy += x * y * dx;
        numMx += 0.5 * y * y * dx;
      }
      expect(summary.mass).toBeCloseTo(numM, 3);
      expect(summary.momentY).toBeCloseTo(numMy, 3);
      expect(summary.momentX).toBeCloseTo(numMx, 3);
    }
  });

  test('torque reverses sign across xBar and snaps within tolerance', () => {
    const leftOfCom = computeMomentSummary('asymmetric-arch', 0.2);
    const rightOfCom = computeMomentSummary('asymmetric-arch', 1.3);
    const snapped = computeMomentSummary('asymmetric-arch', 0.77);

    expect(leftOfCom.torque).toBeGreaterThan(0);
    expect(leftOfCom.tiltDegrees).toBeGreaterThan(0);
    expect(rightOfCom.torque).toBeLessThan(0);
    expect(rightOfCom.tiltDegrees).toBeLessThan(0);
    expect(snapped.isBalanced).toBe(true);
    expect(snapped.tiltDegrees).toBe(0);
  });
});
