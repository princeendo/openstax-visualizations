import { describe, expect, test } from 'bun:test';
import {
  avoidZeroStretch,
  buildTransformEquationTex,
  evaluateParent,
  evaluateTransformed,
  mapSamplePoint,
  sampleTransformedCurve,
  TRANSFORM_BOUNDS,
} from './math';

describe('function-transformations math', () => {
  test('evaluates parent functions and sqrt domain boundary', () => {
    expect(evaluateParent('parabola', -2)).toBe(4);
    expect(evaluateParent('abs', -3)).toBe(3);
    expect(evaluateParent('sqrt', -0.5)).toBeNull();
    expect(evaluateParent('sqrt', 0)).toBe(0);
    expect(evaluateParent('sqrt', 9)).toBe(3);
    expect(evaluateParent('sine', Math.PI / 2)).toBeCloseTo(1, 8);
  });

  test('applies shifts, reflections, and stretches in g(x) = a*f(b(x-h)) + k', () => {
    const params = { a: -2, b: 2, h: 1.5, k: 3 };
    // At x = 2.5, b*(x - h) = 2*(1) = 2, f(2) = 4, g = -2*4 + 3 = -5
    expect(evaluateTransformed('parabola', params, 2.5)).toBeCloseTo(-5, 8);
    // Vertex (h, k) always maps from (0, 0)
    expect(evaluateTransformed('parabola', params, 1.5)).toBeCloseTo(3, 8);
  });

  test('sqrt reverses domain direction when b < 0', () => {
    const params = { a: 1, b: -1, h: 2, k: 1 };
    expect(evaluateTransformed('sqrt', params, 3)).toBeNull();
    expect(evaluateTransformed('sqrt', params, 2)).toBeCloseTo(1, 8);
    expect(evaluateTransformed('sqrt', params, -2)).toBeCloseTo(3, 8);

    const pts = sampleTransformedCurve('sqrt', params, TRANSFORM_BOUNDS, 60);
    expect(pts.length).toBeGreaterThan(10);
    expect(pts.every((p) => p.x <= 2 + 1e-9)).toBe(true);
    expect(pts.some((p) => Math.abs(p.x - 2) < 1e-6 && Math.abs(p.y - 1) < 1e-6)).toBe(true);
  });

  test('mapped sample point lies exactly on transformed curve g(x)', () => {
    const params = { a: 1.5, b: 2, h: -1, k: 0.5 };
    const mapped = mapSamplePoint('sine', params, Math.PI / 2)!;
    expect(mapped).not.toBeNull();
    expect(mapped.parent.y).toBeCloseTo(1, 8);
    expect(mapped.mapped.x).toBeCloseTo(Math.PI / 4 - 1, 8);
    expect(mapped.mapped.y).toBeCloseTo(2, 8);

    const gVal = evaluateTransformed('sine', params, mapped.mapped.x);
    expect(gVal).toBeCloseTo(mapped.mapped.y, 8);
  });

  test('avoidZeroStretch skips smoothly across zero', () => {
    expect(avoidZeroStretch(0, 0.2, 0.2)).toBe(-0.2);
    expect(avoidZeroStretch(0, -0.2, 0.2)).toBe(0.2);
    expect(avoidZeroStretch(1.4, 1.2, 0.2)).toBe(1.4);
  });

  test('formats KaTeX equation accurately with opposite-sign shift', () => {
    const tex = buildTransformEquationTex('parabola', { a: 1, b: 1, h: 2, k: -1 });
    expect(tex).toBe('g(x) = (x - 2.00)^2 - 1.00');
    const negShift = buildTransformEquationTex('abs', { a: -1, b: 2, h: -1, k: 0 });
    expect(negShift).toBe('g(x) = -|2.00(x + 1.00)|');
  });
});
