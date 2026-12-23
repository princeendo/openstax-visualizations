import { describe, expect, test } from 'bun:test';
import { CURVES, joins, liftRange, printed, stretch, total } from './math';

const curves = Object.values(CURVES);

describe('ftc-accumulation math', () => {
  test('base is an antiderivative of f, and the bell matches the known integral', () => {
    const h = 1e-4;
    for (const { f, base } of curves) {
      for (const x of [-1.7, -0.4, 0, 1, 1.4]) expect((base(x + h) - base(x - h)) / (2 * h)).toBeCloseTo(f(x), 5);
    }
    expect(total(CURVES.bell, 0, 1)).toBeCloseTo(0.746824, 5);
  });

  test('the stretched strip on t − 1 at x = 2 closes on f(2) = 1', () => {
    expect(stretch(CURVES.line, 2, 0.5, 0)).toEqual({ width: 0.5, rise: 0.625 });
    expect(stretch(CURVES.line, 2, 0.5, 1).rise).toBeCloseTo(1.25, 10);
    expect(stretch(CURVES.line, 2, 0.1, 1).rise).toBeCloseTo(1.05, 10);
  });

  test('the area of the stretched strip equals the rise of the enlarged step', () => {
    for (const curve of curves) {
      const [x, dx] = [-0.3, 0.6];
      const { width, rise } = stretch(curve, x, dx, 0.4);
      let area = 0;
      for (let i = 0; i < 1000; i += 1) area += (curve.f(x + ((i + 0.5) / 1000) * dx) * width) / 1000;
      expect(rise).toBeCloseTo(area, 5);
    }
  });

  test('the printed subtraction F(x) − F(a) is true as written for every a, x and C', () => {
    const steps = ([from, to]: [number, number]) => Array.from({ length: Math.round((to - from) * 10) + 1 }, (_, i) => Math.round(from * 10 + i) / 10);
    const show = (value: number) => Math.round(Number(value.toFixed(3)) * 1000);
    for (const curve of [CURVES.line, CURVES.square]) {
      for (const a of steps(curve.starts)) {
        for (const x of steps(curve.domain)) {
          const [from, to] = [printed(curve, a), printed(curve, x)];
          const wrong = steps(liftRange(curve, 0)).filter((c) => show(to + c) - show(from + c) !== show(to - from));
          expect(wrong).toEqual([]);
          expect(Math.abs(to - from - total(curve, a, x))).toBeLessThan(curve.id === 'line' ? 1e-9 : 0.001 + 1e-9);
        }
      }
    }
  });

  test('exactly one step of 0.1 joins A to F, and it is in reach', () => {
    for (const curve of [CURVES.line, CURVES.square]) {
      const [low, high] = liftRange(curve, 0);
      for (let c = Math.round(low * 10) + 1; c < Math.round(high * 10); c += 1) {
        for (let a = curve.starts[0]; a <= curve.starts[1] + 1e-9; a += 0.1) {
          const [from, to] = liftRange(curve, -curve.base(a));
          const steps = Array.from({ length: Math.round((to - from) * 10) + 1 }, (_, i) => Math.round(from * 10 + i) / 10);
          expect(steps.filter((lift) => joins(lift, curve.base(a) + c / 10))).toHaveLength(1);
        }
      }
    }
  });
});
