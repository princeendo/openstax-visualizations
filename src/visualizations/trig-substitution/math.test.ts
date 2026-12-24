import { describe, expect, test } from 'bun:test';
import { carry, CASES, STEP } from './math';

const integrands = {
  sine: (x: number) => Math.sqrt(4 - x * x),
  tangent: (x: number) => 1 / Math.sqrt(4 + x * x),
  secant: (x: number) => 1 / (x * Math.sqrt(x * x - 4)),
};

/** Area under the carried edge between two angles, measured on the axis where it is now. */
function areaBetween(id: keyof typeof CASES, from: number, to: number, t: number, pays: boolean) {
  const n = 4000;
  let sum = 0;
  let last = carry(CASES[id], from, t, 5, pays);
  for (let i = 1; i <= n; i += 1) {
    const next = carry(CASES[id], from + ((to - from) * i) / n, t, 5, pays);
    sum += ((next.at - last.at) * (next.height + last.height)) / 2;
    last = next;
  }
  return sum;
}

describe('trigonometric substitution', () => {
  for (const c of Object.values(CASES)) {
    test(`${c.id}: heights, rates and angles agree with x`, () => {
      for (const a of [0.2, STEP * 4, 1]) {
        expect(c.height(a)).toBeCloseTo(integrands[c.id](c.x(a)), 9);
        expect(c.rate(a)).toBeCloseTo((c.x(a + 1e-5) - c.x(a - 1e-5)) / 2e-5, 6);
        expect(c.paid(a)).toBeCloseTo(c.height(a) * c.rate(a), 9);
        expect(c.angleAt(c.x(a))).toBeCloseTo(a, 9);
      }
    });

    test(`${c.id}: the area does not change on the way to θ`, () => {
      const [from, to] = [0.2, STEP * 8];
      for (const t of [0, 0.4, 1]) expect(areaBetween(c.id, from, to, t, true)).toBeCloseTo(c.area(to) - c.area(from), 5);
    });
  }

  test('dθ alone gives a different total', () => {
    for (const id of ['sine', 'tangent'] as const) {
      expect(areaBetween(id, 0, STEP * 4, 1, false)).toBeCloseTo(CASES[id].unpaidArea(STEP * 4), 5);
    }
    expect(CASES.sine.unpaidArea(STEP * 4)).toBeCloseTo(1, 9);
    expect(CASES.sine.area(STEP * 4)).toBeCloseTo(Math.sqrt(3) / 2 + Math.PI / 3, 9);
  });
});
