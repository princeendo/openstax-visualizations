import { describe, expect, test } from 'bun:test';
import { cutSpike, digitsApart, doublingsToFill, doublingsToTest, factor, isFull, packBox, tailArea, tileArea, wholeTail } from './math';

describe('improper-integrals math', () => {
  test('tail areas match the antiderivative and are continuous at p = 1', () => {
    expect(tailArea(2, 3)).toBeCloseTo(1 - 1 / 8, 12);
    expect(tailArea(0.5, 4)).toBeCloseTo(6, 12);
    expect(tailArea(1, 10)).toBeCloseTo(Math.log(1024), 12);
    expect(tailArea(1.1, 10)).toBeCloseTo(5, 12);
    expect(tailArea(1 + 1e-7, 10)).toBeCloseTo(Math.log(1024), 5);
  });

  test('each doubling multiplies the tile by the same factor', () => {
    for (const p of [0.5, 1, 1.1, 2]) {
      for (const n of [0, 3, 9]) {
        expect(tileArea(p, n)).toBeCloseTo(tailArea(p, n + 1) - tailArea(p, n), 9);
        expect(tileArea(p, n + 1) / tileArea(p, n)).toBeCloseTo(factor(p), 12);
      }
    }
  });

  test('a spike with p is a unit square and a tail with 1/p', () => {
    // From 0 to 1, x^(−p) has area 1/(1 − p) for p < 1.
    for (const p of [0.4, 0.5, 0.8]) expect(1 + wholeTail(1 / p)).toBeCloseTo(1 / (1 - p), 12);
    expect(wholeTail(1)).toBe(Infinity);
    expect(wholeTail(0.5)).toBe(Infinity);
  });

  test('a box fills after a finite number of doublings only when the tail is larger', () => {
    expect(doublingsToFill(2, 1)).toBe(Infinity);
    expect(doublingsToFill(1.1, 10)).toBe(Infinity);
    expect(doublingsToFill(1, 10)).toBe(15);
    for (const [p, capacity] of [[1, 3], [0.5, 12], [1.1, 9.9], [2, 0.9], [2, 0.5]]) {
      const n = doublingsToFill(p, capacity);
      expect(tailArea(p, n)).toBeGreaterThanOrEqual(capacity - 1e-9);
      expect(tailArea(p, n - 1)).toBeLessThan(capacity);
    }
  });

  test('an answer is tested when the box is full or the tiles have faded', () => {
    expect(doublingsToTest(1, 3)).toBe(5);
    expect(doublingsToTest(1, 10)).toBe(15);
    expect(doublingsToTest(2, 1)).toBe(5);
    expect(doublingsToTest(1.1, 10)).toBe(34);
    // Full only after 67 doublings, which is past the end of the long ruler.
    expect(doublingsToTest(1.1, 9.9)).toBe(34);
    // Every tail and spike on the sliders can be tested on the long ruler.
    for (let p = 0.5; p <= 2.5; p += 0.05) {
      for (const box of [0.5, 5, 12]) expect(doublingsToTest(p, box)).toBeLessThanOrEqual(40);
    }
  });

  test('a tail that closes on the box never counts as full', () => {
    expect(isFull(2, 40, 1)).toBe(false);
    expect(isFull(1.1, 40, 10)).toBe(false);
    expect(isFull(1, 14, 10)).toBe(false);
    expect(isFull(1, 15, 10)).toBe(true);
  });

  test('the cut spike is the area from a to 1 and a strip', () => {
    expect(cutSpike(0.5, 2)).toEqual({ a: 1 / 16, strip: 0.25, fromA: 1.5 });
    for (const p of [0.4, 0.8, 1.5, 2]) {
      const { a, strip, fromA } = cutSpike(p, 5);
      expect(strip).toBeCloseTo(a * 32, 9);
      expect(fromA).toBeCloseTo((1 - a ** (1 - p)) / (1 - p), 9);
    }
  });

  test('digits separate a partial area from its limit', () => {
    expect(digitsApart(tailArea(2.25, 10), 0.8)).toBe(4);
    expect(digitsApart(0.5, 1)).toBe(3);
    expect(digitsApart(tailArea(2, 40), 1)).toBeNull();
  });

  test('pieces in the box keep their areas, and an overflow fills it', () => {
    const areas = [0.5, 0.25, 0.125];
    expect(packBox(areas, 1).map((r) => r.w * r.h)).toEqual(areas);
    const full = packBox([1, 1, 1, 1], 2.5);
    expect(full).toHaveLength(3);
    expect(full.reduce((sum, r) => sum + r.w * r.h, 0)).toBeCloseTo(1, 12);
  });
});
