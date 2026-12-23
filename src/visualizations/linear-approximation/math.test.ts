import { describe, expect, test } from 'bun:test';
import { CURVES, DX_MIN, clampStep, measureStep, moveAnchor, reach, stripWidth, takeAway, LEVEL_AT } from './math';

const { square, root, sine } = CURVES;

describe('linear-approximation math', () => {
  test('on x² the tangent counts two strips and the gap is the corner', () => {
    for (const [a, dx] of [[1, 0.5], [1, 0.25], [0.3, 1]]) {
      const step = measureStep(square, a, dx);
      expect(step.dy).toBeCloseTo(2 * a * stripWidth(square, a, dx), 12);
      expect(step.gap).toBeCloseTo(stripWidth(square, a, dx) ** 2, 12);
    }
  });

  test('on √x two strips use all of dx, and the estimate is too high by the unpaid corner', () => {
    for (const [a, dx] of [[4, 0.2], [4, 1], [1, 3.2]]) {
      const { line, x } = measureStep(root, a, dx);
      const t = stripWidth(root, a, dx);
      expect(2 * Math.sqrt(a) * t).toBeCloseTo(dx, 12);
      expect(line * line - x).toBeCloseTo(t * t, 12);
    }
    expect(measureStep(root, 4, 0.2).line).toBeCloseTo(2.05, 12);
    expect(measureStep(root, 1, 3.2).line).toBeCloseTo(2.6, 12);
  });

  test('halving dx divides the gap by 4, by almost 4, and by almost 8', () => {
    const ratio = (curve: typeof square, a: number) => measureStep(curve, a, 1).gap / measureStep(curve, a, 0.5).gap;
    expect(ratio(square, 1)).toBeCloseTo(4, 10);
    expect(ratio(root, 4)).toBeCloseTo(3.77, 1);
    expect(ratio(sine, 0)).toBeCloseTo(7.7, 1);
  });

  test('moving the anchor keeps the target on √x and keeps the step elsewhere', () => {
    const moved = moveAnchor(root, 1, 3.2, 4);
    expect(moved.a).toBe(4);
    expect(moved.dx).toBeCloseTo(0.2, 12);
    expect(moveAnchor(root, 1, 3.2, 9).dx).toBeCloseTo(DX_MIN, 12);
    expect(moveAnchor(square, 1, 0.5, 1.2)).toEqual({ a: 1.2, dx: 0.5 });
    expect(clampStep(root, 5, 3)).toBeCloseTo(0.2, 12);
  });

  test('the tangent is level before any height is enlarged', () => {
    expect(takeAway(0)).toEqual({ gone: 0, grow: 0 });
    expect(takeAway(0.3)).toEqual({ gone: 0.5, grow: 0 });
    expect(takeAway(LEVEL_AT)).toEqual({ gone: 1, grow: 0 });
    expect(takeAway(1)).toEqual({ gone: 1, grow: 1 });
  });

  test('the lens has room for every step, also when the curve ends below P', () => {
    expect(reach(square, 1)).toEqual({ low: 0, high: 3 });
    for (const curve of Object.values(CURVES)) {
      for (let a = curve.aMin; a <= curve.aMax; a += 0.1) {
        const { low, high } = reach(curve, a);
        for (let dx = DX_MIN; dx <= clampStep(curve, a, 9); dx += 0.07) {
          const { rise, dy } = measureStep(curve, a, dx);
          expect(Math.min(rise, dy) / dx).toBeGreaterThan(low - 0.01);
          expect(Math.max(rise, dy) / dx).toBeLessThan(high + 0.01);
        }
      }
    }
    expect(reach(sine, 1.5).low).toBeLessThan(-0.5);
  });

  test('each slope agrees with a small secant', () => {
    for (const curve of Object.values(CURVES)) {
      const { a } = curve.start;
      expect(curve.df(a)).toBeCloseTo((curve.f(a + 1e-5) - curve.f(a - 1e-5)) / 2e-5, 6);
    }
  });
});
