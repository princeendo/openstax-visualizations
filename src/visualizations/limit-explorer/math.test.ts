import { describe, expect, test } from 'bun:test';
import { CASES, MAX_REACH, MIN_REACH, edge, roundReach, shadow, twoSidedLimit, type Side } from './math';

const SIDES: Side[] = [0, 1];

describe('limit-explorer math', () => {
  test('every sampled output in the window lies in its shadow', () => {
    for (const item of CASES)
      for (const side of SIDES)
        for (const reach of [MAX_REACH, 0.3, MIN_REACH]) {
          const [lo, hi] = shadow(item, side, reach);
          for (let i = 1; i <= 500; i += 1) {
            const y = item.f(edge(side, (reach * i) / 500));
            expect(y).toBeGreaterThanOrEqual(lo - 1e-9);
            expect(y).toBeLessThanOrEqual(hi + 1e-9);
          }
        }
  });

  test('finite one-sided limits are what the narrow window closes on', () => {
    for (const item of CASES.slice(0, 2))
      for (const side of SIDES) {
        const [lo, hi] = shadow(item, side, MIN_REACH);
        expect(hi - lo).toBeLessThan(MIN_REACH * 1.01);
        expect(item.f(edge(side, 1e-6))).toBeCloseTo(item.limits![side], 4);
      }
  });

  test('the wave reaches both ends of its shadow however narrow the window', () => {
    const wave = CASES[3];
    for (const side of SIDES)
      for (const peak of [1, -1]) {
        const u = (side ? 1 : -1) * (400.5 * Math.PI);
        const near = [0, Math.PI].map((d) => wave.f(1 + 1 / (u + (side ? d : -d))));
        expect(near.some((y) => Math.abs(y - peak) < 1e-6)).toBe(true);
      }
  });

  test('the shown edge and output are a true pair', () => {
    for (const item of CASES)
      for (const side of SIDES)
        for (const raw of [0.0512, 0.0687, 0.2049, 0.7951]) {
          const x = edge(side, roundReach(raw));
          expect(item.f(Number(x.toFixed(2)))).toBeCloseTo(item.f(x), 8);
        }
  });

  test('the narrowest window pushes both runaway shadows past every height in the frame', () => {
    expect(shadow(CASES[2], 0, MIN_REACH)[1]).toBeCloseTo(-11, 8);
    expect(shadow(CASES[2], 1, MIN_REACH)[0]).toBeCloseTo(13, 8);
  });

  test('only the hole has a two-sided limit', () => {
    expect(CASES.map(twoSidedLimit)).toEqual([2, null, null, null]);
  });
});
