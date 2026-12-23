import { describe, expect, test } from 'bun:test';
import { A, B, shadow, sineHeights, waveInputs } from './math';

const product = (a: keyof typeof A, b: keyof typeof B) => (x: number) => A[a].f(x) * B[b].f(x);

describe('squeeze-theorem math', () => {
  test('the wave casts a full shadow for every window', () => {
    for (const r of [0.3, 0.05, 0.0006]) {
      const [low, high] = shadow(B.wave.f, r);
      expect(low).toBeCloseTo(-1, 3);
      expect(high).toBeCloseTo(1, 3);
    }
  });

  test('a product shadow closes when the factors settle or when A closes on 0', () => {
    const r = 0.0006;
    for (const [a, b, limit] of [['line', 'line', 1], ['corner', 'line', 0], ['corner', 'wave', 0], ['square', 'wave', 0]] as const) {
      const [low, high] = shadow(product(a, b), r);
      expect(low).toBeCloseTo(limit, 2);
      expect(high).toBeCloseTo(limit, 2);
    }
    const [low, high] = shadow(product('line', 'wave'), r);
    expect(high - low).toBeCloseTo(1, 2);
  });

  test('shadow finds a swing inside the window, not only at its edge', () => {
    // |x sin(1/x)| peaks near x = 0.2225, not at the window edge 0.3.
    expect(shadow(product('corner', 'wave'), 0.3)[1]).toBeCloseTo(3 * 0.2172, 2);
  });

  test('wave inputs run from one end to the other', () => {
    const xs = waveInputs(0.3, 0.01);
    expect(xs[0]).toBeCloseTo(0.3, 10);
    expect(xs.at(-1)).toBeCloseTo(0.01, 10);
  });

  test('the sine height stays between its bounds, and division moves the meeting place from 0 to 1', () => {
    for (const k of [0, 0.4, 1]) {
      for (const theta of [0.04, 0.5, 1]) {
        const h = sineHeights(theta, k);
        expect(h.low).toBeLessThan(h.sine);
        expect(h.sine).toBeLessThan(h.arc);
        expect(h.arc).toBeLessThan(h.tan);
      }
    }
    expect(sineHeights(0.01, 0).sine).toBeCloseTo(0, 1);
    expect(sineHeights(0.01, 1).low).toBeCloseTo(1, 3);
  });
});
