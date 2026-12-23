import { describe, expect, test } from 'bun:test';
import { CURVES, LIFT, isHit, snap } from './math';

const curves = Object.values(CURVES);

describe('derivative-grapher math', () => {
  test('slope matches a central difference', () => {
    const h = 1e-5;
    for (const { f, slope, reach } of curves) {
      for (const x of [-reach, -0.4, 0.75, reach]) {
        expect(slope(x)!).toBeCloseTo((f(x + h) - f(x - h)) / (2 * h), 6);
      }
    }
    expect(CURVES.corner.slope(0)).toBeNull();
  });

  test('marker answers are true, and copying f misses at least one', () => {
    for (const curve of curves) {
      curve.markers.forEach(({ x, truth }, i) => {
        if (curve.markerKind === 'height') expect(curve.slope(x)!).toBeCloseTo(truth, 8);
        expect(isHit(curve, i, truth)).toBe(true);
      });
      expect(curve.markers.every(({ start }, i) => isHit(curve, i, start))).toBe(false);
    }
  });

  test('the quartic is steepest at -1 and 1 on the whole interval', () => {
    const slope = (x: number) => CURVES.quartic.slope(x)!;
    expect(slope(-1)).toBeCloseTo(1.2, 8);
    expect(slope(1)).toBeCloseTo(-1.2, 8);
    for (let i = -196; i <= 196; i += 1) {
      if (Math.abs(i) !== 100) expect(Math.abs(slope(i / 100))).toBeLessThan(1.2);
    }
  });

  test('slider steps land on each stop and can leave it', () => {
    for (const curve of curves) {
      const steps = Math.round(curve.reach / 0.02);
      const reached = Array.from({ length: 2 * steps + 1 }, (_, i) => snap(curve, (i - steps) * 0.02, 0.01));
      expect(new Set(reached).size).toBe(reached.length);
      for (const stop of curve.stops) {
        expect(reached).toContain(stop);
        expect(curve.slope(stop) ?? 0).toBeCloseTo(0, 12);
      }
    }
  });

  test('the slope bar stays inside both graphs at every lift', () => {
    for (const { f, slope, reach, heights, slopes } of curves) {
      for (let i = -100; i <= 100; i += 1) {
        const x = (i / 100) * reach;
        const m = slope(x) ?? 0;
        expect(m).toBeGreaterThan(slopes[0]);
        expect(m).toBeLessThan(slopes[1]);
        for (const y of [f(x), f(x) + m]) {
          expect(y + LIFT[0]).toBeGreaterThan(heights[0]);
          expect(y + LIFT[1]).toBeLessThan(heights[1]);
        }
      }
    }
  });
});
