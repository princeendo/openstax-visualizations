import { describe, expect, test } from 'bun:test';
import { PRESETS, sharedHeight, signedParts, sliceCountAt, slices, sum, towerHeight } from './math';

const [rising, turning, crossing] = PRESETS;

describe('riemann-sums math', () => {
  test('the light pieces fill towers of width Δx and fixed height, on every curve', () => {
    for (const preset of PRESETS) {
      const height = preset.parts.reduce((acc, part) => acc + towerHeight(preset, part), 0);
      for (const n of [4, 10, 64]) {
        const gap = sum(preset, n, 'upper') - sum(preset, n, 'lower');
        expect(gap).toBeCloseTo((height * (preset.b - preset.a)) / n, 10);
      }
    }
  });

  test('the area is between the lower and upper totals, and they close in on it', () => {
    for (const preset of PRESETS) {
      expect(sum(preset, 8, 'lower')).toBeLessThan(preset.area);
      expect(sum(preset, 8, 'upper')).toBeGreaterThan(preset.area);
      expect(sum(preset, 2000, 'midpoint')).toBeCloseTo(preset.area, 5);
    }
  });

  test('left and right swap roles when the curve falls', () => {
    expect(sum(rising, 6, 'left')).toBeCloseTo(sum(rising, 6, 'lower'), 10);
    expect(sum(crossing, 6, 'left')).toBeCloseTo(sum(crossing, 6, 'upper'), 10);
  });

  test('left and right agree on the turning curve and are both wrong', () => {
    expect(sum(turning, 4, 'left')).toBeCloseTo(4.1, 10);
    expect(sum(turning, 4, 'right')).toBeCloseTo(4.1, 10);
    expect(turning.area).toBeCloseTo(3.8667, 4);
  });

  test('the slice that crosses the axis has no shared part', () => {
    const shared = slices(crossing, 4).map(sharedHeight);
    expect(shared[0]).toBeGreaterThan(0);
    expect(shared[3]).toBe(0);
    expect(sharedHeight(slices(crossing, 8)[7])).toBeLessThan(0);
  });

  test('the signed parts of the lower total subtract to give it', () => {
    const four = signedParts(crossing, 4);
    expect(four.above).toBeCloseTo(2.4328, 4);
    expect(four.below).toBeCloseTo(0.8625, 4);
    expect(four.belowShared).toBe(0);
    const eight = signedParts(crossing, 8);
    expect(eight.above - eight.below).toBeCloseTo(sum(crossing, 8, 'lower'), 10);
    expect(eight.belowShared).toBeGreaterThan(0);
  });

  test('the divider picks a slice count and keeps the turning point on a divider', () => {
    expect(sliceCountAt(rising, 0.625)).toBe(4);
    expect(sliceCountAt(rising, 9)).toBe(2);
    expect(sliceCountAt(rising, -1)).toBe(64);
    expect(sliceCountAt(turning, -2 + 4 / 7) % 2).toBe(0);
  });
});
