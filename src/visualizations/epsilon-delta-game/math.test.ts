import { describe, expect, test } from 'bun:test';
import { A, CURVES, DELTA, EPSILON, escapingInput, L_START, largestDelta, reach, SIDES, wins } from './math';

const [line, quadratic, jump] = CURVES;

describe('epsilon-delta-game math', () => {
  test('wins agrees with the definition at sampled inputs', () => {
    for (const curve of CURVES) {
      for (const L of curve === jump ? [1.4, 1.75, L_START, 2.6] : [L_START]) {
        for (let epsilon = EPSILON.min; epsilon <= EPSILON.max; epsilon += 0.0137) {
          for (let delta = DELTA.min; delta <= DELTA.max; delta += 0.0213) {
            const holds = SIDES.every((side) =>
              Array.from({ length: 200 }, (_, i) => A + (side * delta * (i + 0.999)) / 200).every(
                (x) => Math.abs(curve.f(x, side) - L) < epsilon,
              ),
            );
            const best = largestDelta(curve, L, epsilon);
            // Sampling cannot settle a δ that is within one sample of the threshold.
            if (best !== null && Math.abs(best - delta) < 1e-4) continue;
            expect(wins(curve, L, epsilon, delta)).toBe(holds);
          }
        }
      }
    }
  });

  test('halving ε on the line halves the largest δ, and that δ itself wins', () => {
    expect(largestDelta(line, 2, 0.64)).toBeCloseTo(0.4, 9);
    expect(largestDelta(line, 2, 0.32)).toBeCloseTo(0.2, 9);
    expect(wins(line, 2, 0.64, 0.4)).toBe(true);
    expect(wins(line, 2, 0.32, 0.4)).toBe(false);
  });

  test('the bending curve allows less room on its steeper side', () => {
    expect(reach(quadratic, 2, 0.5, -1)).toBeCloseTo(0.433, 3);
    expect(reach(quadratic, 2, 0.5, 1)).toBeCloseTo(0.333, 3);
  });

  test('no L rescues the jump at ε = 0.6, but ε = 0.8 has an answer at L = 2', () => {
    for (let L = 1.4; L <= 2.6; L += 0.05) expect(largestDelta(jump, L, 0.6)).toBeNull();
    expect(largestDelta(jump, 2, 0.8)).toBeCloseTo(0.4, 9);
  });

  test('the printed escaping input is in the window and its output is outside the band', () => {
    expect(escapingInput(line, 2, 0.64, 0.41, 1)).toEqual({ x: 1.905, y: 2.648 });
    expect(escapingInput(quadratic, 2, 0.5, 0.34, 1)).toEqual({ x: 1.837, y: 2.506 });
    for (const curve of CURVES) {
      for (const L of curve === jump ? [1.4, 1.75, L_START, 2.6] : [L_START]) {
        for (let start = 16; start <= 180; start++) {
          for (let epsilon = start / 200; epsilon >= EPSILON.min; epsilon /= 2) {
            for (let step = 1; step <= 100; step++) {
              const delta = step / 100;
              for (const side of SIDES) {
                if (delta <= reach(curve, L, epsilon, side) + 1e-9) continue;
                const { x, y } = escapingInput(curve, L, epsilon, delta, side);
                const ok = side * (x - A) > 0 && side * (x - A) < delta - 1e-10 && Math.abs(y - L) > epsilon + 1e-10;
                if (!ok || String(x).length > 9) throw new Error(`${curve.id} L=${L} ε=${epsilon} δ=${delta}: f(${x}) = ${y}`);
              }
            }
          }
        }
      }
    }
  });
});
