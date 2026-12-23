import { describe, expect, test } from 'bun:test';
import { INVERSE_PRESETS, formatOutput, inputsFor, moveAlongAxis, nearest, turnPoint } from './math';

const [cubic, quadratic, sine] = INVERSE_PRESETS;

describe('inverse-reflection math', () => {
  test('every solution returns to b, and every kept piece has at most one', () => {
    for (const preset of INVERSE_PRESETS) {
      for (let i = 0; i <= 40; i++) {
        const b = preset.bMin + ((preset.bMax - preset.bMin) * i) / 40;
        const all = inputsFor(preset, b, null);
        expect(all.length).toBeGreaterThan(0);
        for (const x of all) expect(preset.f(x)).toBeCloseTo(b, 9);
        preset.pieces.forEach((_, piece) => expect(inputsFor(preset, b, piece).length).toBeLessThanOrEqual(1));
        // The principal piece alone still reaches every output.
        expect(inputsFor(preset, b, 0).length).toBe(1);
      }
    }
  });

  test('the round trip returns only to the kept piece', () => {
    expect(inputsFor(cubic, cubic.f(-1.2), null)[0]).toBeCloseTo(-1.2, 9);
    expect(inputsFor(quadratic, quadratic.f(-1.5), 0)).toEqual([1.5]);
    expect(inputsFor(quadratic, quadratic.f(-1.5), 1)).toEqual([-1.5]);
    expect(inputsFor(sine, Math.sin((5 * Math.PI) / 6), 0)[0]).toBeCloseTo(Math.PI / 6, 9);
  });

  test('turning points give one input, not a repeated one', () => {
    expect(inputsFor(quadratic, -1, null)).toEqual([0]);
    expect(inputsFor(sine, 1, null)).toEqual([Math.PI / 2]);
    expect(inputsFor(quadratic, -1.2, null)).toEqual([]);
  });

  test('an output never prints as a whole number it only comes near', () => {
    expect([0.15, 0.05, -0.05, 0.2, 0, 1, 1.2].map((a) => formatOutput(cubic.f(a)))).toEqual([
      '0.0034', '0.00013', '−0.00013', '0.008', '0.00', '1.00', '1.73',
    ]);
    expect(formatOutput(quadratic.f(0.05))).toBe('−0.9975');
    expect(formatOutput(quadratic.f(0.2))).toBe('−0.96');
    expect(formatOutput(Math.sin(Math.PI))).toBe('0.00');
    expect(formatOutput(-0.5)).toBe('−0.50');
  });

  test('nearest keeps the first of two equal distances', () => {
    expect(nearest([1.5, -1.5], 0)).toBe(1.5);
    expect(nearest([1.5, -1.5], -0.1)).toBe(-1.5);
  });

  test('turning swaps coordinates, passes through the mirror line and fixes it', () => {
    const p = { x: 1.2, y: 1.7 };
    expect(turnPoint(p, 0)).toEqual(p);
    const edge = turnPoint(p, 0.5);
    expect(edge.x).toBeCloseTo(edge.y, 12);
    const back = turnPoint(p, 1);
    expect(back.x).toBeCloseTo(1.7, 12);
    expect(back.y).toBeCloseTo(1.2, 12);
    expect(turnPoint({ x: 2, y: 2 }, 0.3)).toEqual({ x: 2, y: 2 });
  });

  test('a drag follows its axis at every stage of the turn', () => {
    for (const turn of [0, 0.3, 0.5, 1]) {
      const axis = { x: 1, y: 0 };
      const e = turnPoint({ x: 0.7, y: 0 }, turn);
      expect(moveAlongAxis(e, axis, turn)).toBeCloseTo(0.7, 12);
    }
  });
});
