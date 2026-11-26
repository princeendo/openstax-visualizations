import { describe, expect, test } from 'bun:test';
import {
  evalNewtonDerivative,
  evalNewtonFunction,
  runNewtonMethod,
  sampleNewtonCurve,
} from './math';

describe('newtons-method math', () => {
  test('sqrt2 exhibits quadratic convergence from x0 = 2.6 toward sqrt(2)', () => {
    const trace = runNewtonMethod('sqrt2', 2.6, 4);
    expect(trace.stoppedReason).toBe('completed');
    expect(trace.isCyclicTrap).toBe(false);
    expect(trace.iterates).toHaveLength(5);

    const last = trace.iterates[trace.iterates.length - 1];
    expect(last).toBeCloseTo(Math.SQRT2, 7);
    expect(Math.abs(evalNewtonFunction('sqrt2', last))).toBeLessThan(1e-7);

    const trace5 = runNewtonMethod('sqrt2', 2.6, 5);
    expect(trace5.iterates[5]).toBeCloseTo(Math.SQRT2, 12);
  });

  test('cubic-trap oscillates 0 <-> 1 forever starting at x0 = 0', () => {
    const trace = runNewtonMethod('cubic-trap', 0, 5);
    expect(trace.stoppedReason).toBe('completed');
    expect(trace.isCyclicTrap).toBe(true);
    expect(trace.iterates[0]).toBeCloseTo(0, 8);
    expect(trace.iterates[1]).toBeCloseTo(1, 8);
    expect(trace.iterates[2]).toBeCloseTo(0, 8);
    expect(trace.iterates[3]).toBeCloseTo(1, 8);
  });

  test('cubic-trap converges rapidly to real root near -1.76929 from x0 = -1.6', () => {
    const trace = runNewtonMethod('cubic-trap', -1.6, 4);
    expect(trace.stoppedReason).toBe('completed');
    expect(trace.isCyclicTrap).toBe(false);

    const last = trace.iterates[trace.iterates.length - 1];
    expect(last).toBeCloseTo(-1.76929235, 6);
    expect(Math.abs(evalNewtonFunction('cubic-trap', last))).toBeLessThan(1e-6);
  });

  test('flat tangent guard stops iteration cleanly when |f\'(x_k)| < 1e-4', () => {
    // For sqrt2, f'(0) = 0
    const flatQuad = runNewtonMethod('sqrt2', 0, 4);
    expect(flatQuad.stoppedReason).toBe('flat-tangent');
    expect(flatQuad.steps).toHaveLength(1);
    expect(flatQuad.steps[0].isFlatTangent).toBe(true);
    expect(flatQuad.steps[0].xNext).toBeNull();

    // For trig, f'(-pi/6) = -sin(-pi/6) - 0.5 = 0
    const xFlat = -Math.PI / 6;
    expect(Math.abs(evalNewtonDerivative('trig', xFlat))).toBeLessThan(1e-10);
    const flatTrig = runNewtonMethod('trig', xFlat, 3);
    expect(flatTrig.stoppedReason).toBe('flat-tangent');
    expect(flatTrig.steps[0].isFlatTangent).toBe(true);
  });

  test('samples curve smoothly across NEWTON_BOUNDS', () => {
    const pts = sampleNewtonCurve('trig', 80);
    expect(pts).toHaveLength(81);
    expect(pts.every((p) => Number.isFinite(p.y))).toBe(true);
  });
});
