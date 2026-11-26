import { describe, expect, test } from 'bun:test';
import {
  computeViewport,
  evaluateCurve,
  sampleCurvePoints,
  secantSlope,
} from './math';

describe('secantToTangent math', () => {
  test('evaluates smooth curves and derivatives accurately', () => {
    const cubic = evaluateCurve('cubic', 2);
    expect(cubic.y).toBeCloseTo(0.4, 8);
    expect(cubic.derivative).toBeCloseTo(2.0, 8);

    const parabola = evaluateCurve('parabola', -1.5);
    expect(parabola.y).toBeCloseTo(0.525, 8);
    expect(parabola.derivative).toBeCloseTo(-1.5, 8);

    const sine = evaluateCurve('sine', 0);
    expect(sine.y).toBeCloseTo(0, 8);
    expect(sine.derivative).toBeCloseTo(1.35, 8);
  });

  test('secant slope converges toward analytic derivative as h shrinks', () => {
    const x0 = 1.2;
    const exact = evaluateCurve('cubic', x0).derivative!;
    const coarse = secantSlope('cubic', x0, 0.5)!;
    const fine = secantSlope('cubic', x0, 1e-4)!;

    expect(Math.abs(fine - exact)).toBeLessThan(Math.abs(coarse - exact));
    expect(Math.abs(fine - exact)).toBeLessThan(1e-3);
    expect(secantSlope('cubic', x0, 0)).toBeNull();
  });

  test('corner curve is non-differentiable at x = 0 and smooth elsewhere', () => {
    const atOrigin = evaluateCurve('corner', 0);
    expect(atOrigin.y).toBe(0);
    expect(atOrigin.leftSlope).toBe(-1);
    expect(atOrigin.rightSlope).toBe(1);
    expect(atOrigin.derivative).toBeNull();

    expect(evaluateCurve('corner', -0.5).derivative).toBe(-1);
    expect(evaluateCurve('corner', 0.5).derivative).toBe(1);
    expect(secantSlope('corner', 0, -0.4)).toBeCloseTo(-1, 8);
    expect(secantSlope('corner', 0, 0.4)).toBeCloseTo(1, 8);
  });

  test('sampleCurvePoints includes exact vertex at x = 0 across sign changes', () => {
    const pts = sampleCurvePoints('corner', -2, 2, 31);
    expect(pts.some((p) => p.x === 0 && p.y === 0)).toBe(true);
  });

  test('computeViewport centers tightly around anchor point at high zoom', () => {
    const low = computeViewport(2.2, 1.1, 1);
    const high = computeViewport(2.2, 1.1, 25);

    expect(low.xMax - low.xMin).toBeGreaterThan(high.xMax - high.xMin);
    expect((high.xMin + high.xMax) / 2).toBeCloseTo(2.2, 5);
    expect((high.yMin + high.yMax) / 2).toBeCloseTo(1.1, 5);
  });
});
