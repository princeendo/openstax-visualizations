import { describe, expect, test } from 'bun:test';
import {
  computeExactShellVolume,
  evaluateShell,
  evaluateShellHeight,
  sampleUnrollingProfile,
} from './math';

describe('cylindrical-shells math', () => {
  test('evaluateShell computes height, circumference, and shell area accurately', () => {
    const bump = evaluateShell('bump', 1.5);
    expect(bump.height).toBeCloseTo(2.25, 6);
    expect(bump.circumference).toBeCloseTo(3 * Math.PI, 6);
    expect(bump.shellArea).toBeCloseTo(6.75 * Math.PI, 6);

    const sine = evaluateShell('sine-mound', 1.5);
    expect(sine.height).toBeCloseTo(1.8, 6);

    const cone = evaluateShell('cone-frustum', 2.0);
    expect(cone.height).toBeCloseTo(1.0, 6);
    expect(cone.shellArea).toBeCloseTo(4 * Math.PI, 6);
  });

  test('shell area on bump peaks at x = 2.0 even though height peaks at x = 1.5', () => {
    const at15 = evaluateShell('bump', 1.5);
    const at20 = evaluateShell('bump', 2.0);
    const at25 = evaluateShell('bump', 2.5);

    expect(evaluateShellHeight('bump', 1.5)).toBeGreaterThan(evaluateShellHeight('bump', 2.0));
    expect(at20.shellArea).toBeGreaterThan(at15.shellArea);
    expect(at20.shellArea).toBeGreaterThan(at25.shellArea);
  });

  test('computeExactShellVolume matches analytical integrals', () => {
    // bump: 2*pi * [x^3 - x^4/4]_{0.2}^{2.8} = 13.156 * pi
    expect(computeExactShellVolume('bump')).toBeCloseTo(13.156 * Math.PI, 5);

    // cone-frustum: 2*pi * \int_{0.2}^{2.8} (2.6x - 0.8x^2) dx = 2*pi * [1.3x^2 - (0.8/3)x^3]_{0.2}^{2.8}
    const coneAnti = (x: number) => 1.3 * x * x - (0.8 / 3) * x * x * x;
    const expectedCone = 2 * Math.PI * (coneAnti(2.8) - coneAnti(0.2));
    expect(computeExactShellVolume('cone-frustum')).toBeCloseTo(expectedCone, 5);
  });

  test('sampleUnrollingProfile transitions continuously from closed cylinder to flat slab', () => {
    const r = 1.5;
    const dx = 0.2;
    const rolled = sampleUnrollingProfile(r, dx, 0, 64);
    const first = rolled[0];
    const last = rolled[rolled.length - 1];
    // Seam meets at unroll = 0
    expect(first.xOuter).toBeCloseTo(last.xOuter, 5);
    expect(first.zOuter).toBeCloseTo(last.zOuter, 5);

    // Midline radius should equal r
    for (const pt of rolled) {
      const midX = 0.5 * (pt.xOuter + pt.xInner);
      const midZ = 0.5 * (pt.zOuter + pt.zInner);
      expect(Math.hypot(midX, midZ)).toBeCloseTo(r, 4);
    }

    // At unroll = 1, slab is flat with width 2*pi*r
    const flat = sampleUnrollingProfile(r, dx, 1, 64);
    const flatStart = flat[0];
    const flatEnd = flat[flat.length - 1];
    expect(flatEnd.xOuter - flatStart.xOuter).toBeCloseTo(2 * Math.PI * r, 5);
    expect(Math.abs(flatStart.zOuter - flatStart.zInner)).toBeCloseTo(dx, 5);

    // Intermediate unroll = 0.5 preserves midline arc length 2*pi*r
    const half = sampleUnrollingProfile(r, dx, 0.5, 120);
    let arcLen = 0;
    for (let i = 1; i < half.length; i += 1) {
      const mx0 = 0.5 * (half[i - 1].xOuter + half[i - 1].xInner);
      const mz0 = 0.5 * (half[i - 1].zOuter + half[i - 1].zInner);
      const mx1 = 0.5 * (half[i].xOuter + half[i].xInner);
      const mz1 = 0.5 * (half[i].zOuter + half[i].zInner);
      arcLen += Math.hypot(mx1 - mx0, mz1 - mz0);
    }
    expect(arcLen).toBeCloseTo(2 * Math.PI * r, 2);
  });
});
