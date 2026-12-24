import { describe, expect, test } from 'bun:test';
import { DX, INTEGRANDS, STRIPS, carryStrip, flaps } from './math';

const all = Object.values(INTEGRANDS);

describe('trigonometric-integrals math', () => {
  test('area is the area under f', () => {
    for (const { f, area } of all) {
      expect(area(0)).toBeCloseTo(0, 12);
      for (let x = 0.1; x < 3.1; x += 0.3) expect((area(x + 1e-5) - area(x - 1e-5)) / 2e-5).toBeCloseTo(f(x), 7);
    }
  });

  test('f swings about its middle line', () => {
    for (const { f, wave } of all) {
      if (wave) for (let x = 0; x < 3.1; x += 0.2) expect(wave.middle * (1 - Math.cos(wave.turns * x))).toBeCloseTo(f(x), 12);
    }
  });

  test('each half crest fills the trough beside it after a half turn', () => {
    for (const { f, wave } of all) {
      if (!wave) continue;
      const covered: number[] = [];
      for (const { pivot, from, to } of flaps(wave)) {
        for (const x of [from, (from + to) / 2, to]) {
          expect(f(x)).toBeGreaterThanOrEqual(wave.middle - 1e-12);
          expect(2 * wave.middle - f(x)).toBeCloseTo(f(2 * pivot - x), 12);
        }
        covered.push(from, to, 2 * pivot - to, 2 * pivot - from);
      }
      expect(Math.min(...covered)).toBeCloseTo(0, 12);
      expect(Math.max(...covered)).toBeCloseTo(Math.PI, 12);
    }
  });

  test('a carried strip keeps its area and lands on the curve of what is left', () => {
    for (const fn of all) {
      let right = 1;
      for (let k = 0; k < STRIPS; k += 1) {
        const area = fn.area((k + 1) * DX) - fn.area(k * DX);
        for (const t of [0, 0.5, 1]) {
          const s = carryStrip(fn, k, t);
          expect(s.w * s.h).toBeCloseTo(area, 12);
        }
        const { u, w, h } = carryStrip(fn, k, 1);
        expect(u + w).toBeCloseTo(right, 12);
        right = u;
        const edges = [0, 0.25, 0.5, 0.75, 1].map((s) => fn.left(u + w * s));
        expect(h).toBeGreaterThanOrEqual(Math.min(...edges) - 1e-3);
        expect(h).toBeLessThanOrEqual(Math.max(...edges) + 1e-3);
      }
      expect(right).toBeCloseTo(-1, 12);
    }
  });
});
