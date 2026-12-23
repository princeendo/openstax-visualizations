import { describe, expect, test } from 'bun:test';
import {
  ANGLE_UNIT, buildSlices, formatPiUnits, POLAR_AREA_PRESETS, sampleRepeats, sliceOutline, sliceSpan, sliceSum, staggered, sweptArea, unwrapUnit,
} from './math';

const [cardioid, rose, limacon] = POLAR_AREA_PRESETS;
const U = ANGLE_UNIT;

describe('polar-area-wedges math', () => {
  test('exact areas match the textbook values', () => {
    expect(sweptArea(cardioid, 0, 2 * Math.PI)).toBeCloseTo(1.5 * Math.PI, 9);
    expect(sweptArea(rose, -4 * U, 4 * U)).toBeCloseTo(Math.PI / 3, 9);
    expect(sweptArea(limacon, 16 * U, 32 * U)).toBeCloseTo(Math.PI - 1.5 * Math.sqrt(3), 9);
  });

  test('inner and outer sums bracket the area, and the cardioid gap halves when Δθ halves', () => {
    for (const p of POLAR_AREA_PRESETS) {
      for (const width of [4, 2, 0.5]) {
        const slices = buildSlices(p, p.first + 1, p.first + 41, width);
        const exact = sweptArea(p, (p.first + 1) * U, (p.first + 41) * U);
        expect(sliceSum(slices, 'inner')).toBeLessThan(exact);
        expect(sliceSum(slices, 'outer')).toBeGreaterThan(exact);
      }
    }
    const gap = (width: number) => {
      const slices = buildSlices(cardioid, 0, 48, width);
      return sliceSum(slices, 'outer') - sliceSum(slices, 'inner');
    };
    expect(gap(4)).toBeCloseTo((2 * Math.PI) / 3, 9);
    expect(gap(2)).toBeCloseTo(Math.PI / 3, 9);
  });

  test('end slices are trimmed to α and β; the inner loop is drawn backward', () => {
    expect(buildSlices(rose, -3, 6, 4).map(sliceSpan)).toEqual([3, 4, 2]);
    // The bar the callout describes: height × the slice's own width, not × Δθ.
    const end = buildSlices(cardioid, 0, 33, 4)[8];
    expect(formatPiUnits(sliceSpan(end))).toBe('π/24');
    expect((end.outer ** 2 / 2) * sliceSpan(end) * U).toBeCloseTo(sliceSum([end], 'outer'), 9);
    expect(buildSlices(limacon, 16, 32, 2).every((s) => s.negative)).toBe(true);
  });

  test('repeated ground: none on a cardioid, a whole rose, the limaçon inner loop', () => {
    expect(sampleRepeats(cardioid, 0, 48).area).toBe(0);
    expect(sampleRepeats(rose, -4, 20).area).toBeCloseTo(0, 9);
    expect(sampleRepeats(rose, -4, 44).area).toBeCloseTo(Math.PI, 5);
    expect(sampleRepeats(limacon, -16, 32).area).toBeCloseTo(Math.PI - 1.5 * Math.sqrt(3), 4);
  });

  test('a slice keeps its area all the way from wedge to bar', () => {
    for (const [r, d] of [[2, Math.PI / 2], [1.3, 0.2]]) {
      for (let t = 0; t <= 1.0001; t += 0.05) {
        const pts = sliceOutline(r, d, 0.6 * d, t);
        const doubled = pts.reduce((sum, [x, y], i) => {
          const [nx, ny] = pts[(i + 1) % pts.length];
          return sum + x * ny - nx * y;
        }, 0);
        expect(Math.abs(doubled) / 2 / (0.5 * r * r * d)).toBeCloseTo(1, 2);
      }
    }
    expect(sliceOutline(0, 0.2, 0.1, 1)[1][1]).toBe(0);
  });

  test('carried together, slices leave and land in order of θ', () => {
    const at = (t: number) => [0, 5, 11].map((i) => staggered(t, i, 12));
    expect(at(0)).toEqual([0, 0, 0]);
    expect(at(1)).toEqual([1, 1, 1]);
    const [a, b, c] = at(0.5);
    expect(a).toBe(1);
    expect(b).toBeGreaterThan(c);
    expect(staggered(1, 0, 1)).toBe(1);
  });

  test('twice the radius gives four times the height, on the slices the prompt compares', () => {
    const slices = buildSlices(cardioid, 0, 48, 4);
    expect(slices[0].outer).toBeCloseTo(2, 9);
    expect(slices[3].outer).toBeCloseTo(1, 9);
  });

  test('angles unwrap to the current turn and print as fractions of π', () => {
    expect(unwrapUnit(0.01, 47)).toBe(48);
    expect(unwrapUnit(-Math.PI / 2, 34)).toBe(36);
    expect([0, -16, 24, 48, 7, 44, 0.5].map(formatPiUnits)).toEqual(['0', '−2π/3', 'π', '2π', '7π/24', '11π/6', 'π/48']);
  });
});
