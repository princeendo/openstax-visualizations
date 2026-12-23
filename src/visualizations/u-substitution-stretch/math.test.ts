import { describe, expect, test } from 'bun:test';
import { carry, EXAMPLES, front, hasPartner, rideFor, rideOf, strip, total } from './math';

const all = Object.values(EXAMPLES);

describe('u-substitution strips', () => {
  test('a strip keeps its area for the whole ride and stays between its threads', () => {
    for (const ex of all) {
      for (let k = ex.kMin; k < ex.kMax; k += 1) {
        const s = strip(ex, k);
        for (const t of [0, 0.3, 0.7, 1]) {
          const parts = carry(ex, k, t);
          expect(parts.reduce((sum, r) => sum + r.w * r.h, 0)).toBeCloseTo(Math.abs(s.area), 10);
          if (s.u1 < s.u0) continue; // these threads cross
          expect(parts[0].x).toBeCloseTo(s.x0 + (s.u0 - s.x0) * t, 10);
          const last = parts[parts.length - 1];
          const room = s.x1 + (s.u1 - s.x1) * t;
          if (ex.id === 'single') expect(last.x + last.w).toBeLessThanOrEqual(room + 1e-9);
          else expect(last.x + last.w).toBeCloseTo(room, 10);
        }
      }
    }
  });

  test('in the fold the strips land one after another, and the path grows with them', () => {
    const { fold, double } = EXAMPLES;
    const [ka, kb] = [-8, 4];
    for (let k = ka; k < kb; k += 1) {
      expect(rideOf(fold, k, ka, kb, 0)).toBe(0);
      expect(rideOf(fold, k, ka, kb, 1)).toBe(1);
      expect(rideOf(fold, k, ka, kb, rideFor(fold, k, ka, kb, 0.4))).toBeCloseTo(0.4, 10);
      const lands = rideFor(fold, k, ka, kb, 1);
      expect(front(fold, ka, kb, lands)).toBeCloseTo(k + 1, 10);
      if (k + 1 < kb) expect(rideOf(fold, k + 1, ka, kb, lands)).toBeLessThan(1);
    }
    expect(front(fold, ka, kb, 0)).toBe(ka);
    expect(rideOf(double, 7, 0, 12, 0.3)).toBe(0.3);
  });

  test('strips add up to the integral of the drawn curve', () => {
    for (const ex of all) {
      const [ka, kb] = ex.id === 'fold' ? [-8, 4] : [0, 12];
      let sum = 0;
      let numeric = 0;
      for (let k = ka; k < kb; k += 1) {
        sum += strip(ex, k).area;
        for (let i = 0; i < 100; i += 1) numeric += ex.y((k + (i + 0.5) / 100) * ex.dx) * (ex.dx / 100);
      }
      expect(sum).toBeCloseTo(total(ex, ka, kb), 10);
      expect(numeric).toBeCloseTo(sum, 4);
    }
  });

  test('the totals quoted in the text', () => {
    const { double, single, fold } = EXAMPLES;
    expect(total(double, 0, 12)).toBeCloseTo(2, 10);
    expect(total(double, 0, 6)).toBeCloseTo(1, 10);
    expect(total(single, 0, 12)).toBeCloseTo(1, 10);
    expect(total(fold, -8, 0)).toBeCloseTo(-0.763, 3);
    expect(total(fold, 0, 4)).toBeCloseTo(0.302, 3);
    expect(total(fold, -8, 8)).toBeCloseTo(0, 12);
  });

  test('strips at x and −x land on the same place with opposite signs', () => {
    const { fold } = EXAMPLES;
    const [left] = carry(fold, -4, 1);
    const [right] = carry(fold, 3, 1);
    for (const key of ['x', 'w', 'y', 'h'] as const) expect(left[key]).toBeCloseTo(right[key], 10);
    expect(strip(fold, -4).area).toBeCloseTo(-strip(fold, 3).area, 12);
    expect(hasPartner(fold, -4, -8, 4)).toBe(true);
    expect(hasPartner(fold, -5, -8, 4)).toBe(false);
  });
});
