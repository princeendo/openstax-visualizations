import { describe, expect, test } from 'bun:test';
import { CURVES, isRight, lensScale, secantSlope, slopeDigits, tangentSlope } from './math';

const { square, sine, corner } = CURVES;

describe('secantToTangent math', () => {
  test('the slope on x² is 2a + h, with no value at h = 0', () => {
    expect(secantSlope(square, 1, 1)).toBeCloseTo(3, 9);
    expect(secantSlope(square, 1, -0.5)).toBeCloseTo(1.5, 9);
    expect(secantSlope(square, 1, 0)).toBeNull();
  });

  test('secant slopes close on the stated value from each side', () => {
    for (const curve of [square, sine, corner]) {
      for (const a of [-1, -0.3, 0, 0.7]) {
        const [left, right] = curve.sides(a);
        expect(secantSlope(curve, a, -1e-6)).toBeCloseTo(left, 4);
        expect(secantSlope(curve, a, 1e-6)).toBeCloseTo(right, 4);
      }
    }
    expect(tangentSlope(corner, 0)).toBeNull();
  });

  test('answers: 0 and "none" are wrong on x² at 1, and 0 is wrong at the corner', () => {
    expect(isRight(square, 1, 2)).toBe(true);
    expect(isRight(square, 1, 0)).toBe(false);
    expect(isRight(square, 1, 'none')).toBe(false);
    expect(isRight(corner, 0, 0)).toBe(false);
    expect(isRight(corner, 0, 'none')).toBe(true);
    expect(isRight(corner, 0.5, 1)).toBe(true);
  });

  test('a printed slope never equals its limit, and the printed division is true', () => {
    for (const curve of [square, sine]) {
      for (let p = -10; p <= 10; p++) {
        for (let i = -100; i <= 100; i++) {
          if (i === 0) continue;
          const [a, h] = [p / 10, i / 100];
          const digits = slopeDigits(curve, a, h);
          const slope = secantSlope(curve, a, h)!;
          const rise = Number((slope * h).toFixed(digits + 2));
          expect(Math.abs(rise / h - Number(slope.toFixed(digits)))).toBeLessThan(1.01 * 10 ** -digits);
          if (Math.abs(h) <= 0.1) expect(slope.toFixed(digits)).not.toBe(tangentSlope(curve, a)!.toFixed(digits));
        }
      }
    }
  });

  test('the full lens makes the run 1 and the rise the slope', () => {
    const h = 0.2;
    const scale = lensScale(h, 1);
    expect(h * scale).toBeCloseTo(1, 9);
    expect((square.f(1 + h) - 1) * scale).toBeCloseTo(secantSlope(square, 1, h)!, 9);
    expect(lensScale(-0.2, 1)).toBeCloseTo(5, 9);
    expect(lensScale(h, 0)).toBe(1);
  });
});
