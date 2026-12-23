import { describe, expect, test } from 'bun:test';
import { CHAINS, DX_MAX, maxLens, SPAN, takeStep } from './math';

const all = Object.values(CHAINS).flatMap((chain) =>
  Array.from({ length: 41 }, (_, i) => ({ chain, x: chain.xMin + ((chain.xMax - chain.xMin) * i) / 40 })),
);

describe('chain rule', () => {
  test('the exact stretches are the limits of the finite ones', () => {
    for (const { chain, x } of all) {
      const step = takeStep(chain, x, 1e-6);
      expect(step.innerRatio).toBeCloseTo(step.inner, 4);
      expect(step.ratio).toBeCloseTo(step.slope, 4);
    }
  });

  test('finite stretches multiply, unless the step in u is 0', () => {
    const step = takeStep(CHAINS['sin-square'], -1.65, 0.25);
    expect(step.innerRatio * step.outerRatio).toBeCloseTo(step.ratio, 12);
    const folded = takeStep(CHAINS['sin-square'], -0.1, 0.2);
    expect(folded.outerRatio).toBeNaN();
    expect(folded.ratio).toBeCloseTo(0, 12);
  });

  test('two reversals restore the direction', () => {
    const step = takeStep(CHAINS['sin-square'], -1.65, 0.05);
    expect(step.du).toBeLessThan(0);
    expect(step.dy).toBeGreaterThan(0);
    expect(step.slope).toBeCloseTo(3.01, 2);
  });

  test('two equal steps stay in view when enlarged, and the place alone changes the result', () => {
    const chain = CHAINS['sin-square'];
    const { u, du, outerRatio } = takeStep(chain, 1.45, 0.05);
    const lens = maxLens(chain, 1.45, 0.05);
    expect(lens).toBeGreaterThanOrEqual(0.45);
    expect((u - 1.45) * Math.pow(20, lens)).toBeLessThan(SPAN);
    expect(maxLens(chain, -1.65, 0.05)).toBeLessThan(lens);
    expect(outerRatio).toBeCloseTo(-0.57, 2);
    expect((chain.f(1.45 + du) - chain.f(1.45)) / du).toBeCloseTo(0.05, 2);
  });

  test('every step and tangent fits in the window, enlarged or not', () => {
    for (const { chain, x } of all) {
      const { u, y, du, dy, slope, innerRatio, ratio } = takeStep(chain, x, DX_MAX);
      for (const v of [x, x + DX_MAX, u, u + du, y, y + dy, y + slope]) {
        expect(v).toBeGreaterThanOrEqual(chain.low);
        expect(v).toBeLessThanOrEqual(chain.low + SPAN);
      }
      for (const length of [innerRatio, ratio, slope]) expect(Math.abs(length)).toBeLessThanOrEqual(SPAN / 2);
    }
  });
});
