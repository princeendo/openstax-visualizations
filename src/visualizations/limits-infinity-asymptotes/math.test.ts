import { describe, expect, test } from 'bun:test';
import { ALL_TRACED, CURVES, INPUTS, shadow, staysWithin, tidyInput, trace, X_MAX } from './math';

const [rational, wave, arctan, slant] = CURVES;

describe('limits-infinity-asymptotes math', () => {
  test('dividing by x² gives the same height in u = 1/x', () => {
    for (const x of [-40, -1, 4 / 3, 7]) {
      const u = 1 / x;
      expect(rational.f(x, 0)).toBeCloseTo((2 + 3 * u - 2 * u * u) / (1 + u * u), 10);
    }
    expect(rational.f(4 / 3, 0)).toBeCloseTo(2, 10);
  });

  test('the shadow includes a peak that lies beyond x, and closes on the limit', () => {
    const [low, high] = shadow(rational, 1, 0);
    expect(low).toBeCloseTo(1.5, 10);
    expect(high).toBe(2.5);
    const far = shadow(rational, 1000, 0);
    expect(far[1] - far[0]).toBeLessThan(0.004);
  });

  test('the first x that answers a band', () => {
    expect(staysWithin(rational, 10.3, 0, 0.25)).toBe(false);
    expect(staysWithin(rational, 10.4, 0, 0.25)).toBe(true);
    expect(staysWithin(rational, 28.5, 0, 0.1)).toBe(false);
    expect(staysWithin(rational, 28.6, 0, 0.1)).toBe(true);
    // At x = 4π the wave is exactly on its limit, but it leaves the band again later.
    expect(staysWithin(wave, 4 * Math.PI, 0, 0.1)).toBe(false);
    expect(staysWithin(wave, 25, 0, 0.1)).toBe(true);
  });

  test('a height exactly epsilon away is not closer than epsilon', () => {
    expect(staysWithin(rational, 2, 0, 0.5)).toBe(false);
    expect(staysWithin(rational, 3, 0, 0.5)).toBe(false);
    expect(staysWithin(rational, 3.01, 0, 0.5)).toBe(true);
    for (const [x, epsilon] of [[5, 0.5], [8.5, 0.25], [19, 0.1]]) {
      expect(staysWithin(slant, x, 1, epsilon)).toBe(false);
      expect(staysWithin(slant, x + 0.1, 1, epsilon)).toBe(true);
    }
  });

  test('the right graph is drawn only over the inputs that x passed', () => {
    const start = trace([null, null], 2, 2, false);
    expect(start).toEqual([null, [2, 2]]);
    expect(trace(start, 2, 12, false)).toEqual([null, [2, 12]]);
    expect(trace(start, 2, 60, false)).toEqual([null, [2, X_MAX]]);
    expect(trace(start, 2, -7, false)).toEqual([[1, 7], [1, 2]]);
    expect(trace(start, 2, -7, true)).toEqual([[7, X_MAX], [2, X_MAX]]);
    expect(trace(ALL_TRACED, 5, -9, false)).toEqual(ALL_TRACED);
  });

  test('arctan has a different limit on each side', () => {
    expect(shadow(arctan, 10, 0)[1]).toBeCloseTo(Math.PI / 2, 10);
    expect(shadow(arctan, -10, 0)[0]).toBeCloseTo(-Math.PI / 2, 10);
  });

  test('the slanted curve has a limit only after the whole line is taken away', () => {
    expect(slant.f(4, 0)).toBeCloseTo((16 + 4 - 2) / 2.5, 10);
    expect(staysWithin(slant, 1000, 0.99, 0.5)).toBe(false);
    expect(staysWithin(slant, 20, 1, 0.1)).toBe(true);
    const [low, high] = shadow(slant, 1, 1);
    expect(low).toBeLessThan(-100);
    expect(high).toBeGreaterThan(100);
  });

  test('inputs stay where both graphs have them', () => {
    expect(tidyInput(-0.2, 'rational')).toBe(-1);
    expect(tidyInput(1e6, 'rational')).toBe(1000);
    expect(tidyInput(1.5, 'slant')).toBe(1.51);
    expect(INPUTS.every((x, i) => i === 0 || x >= INPUTS[i - 1])).toBe(true);
  });
});
