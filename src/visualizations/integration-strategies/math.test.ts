import { describe, expect, test } from 'bun:test';
import {
  clampBoundForIntegrand,
  computeExactStrategyIntegral,
  getIntegrand,
  getIntegrandsByGroup,
  sampleStrategyCurve,
} from './math';

function numericSimpson(id: Parameters<typeof getIntegrand>[0], a: number, b: number, n = 200): number {
  const fn = getIntegrand(id).evaluate;
  const h = (b - a) / n;
  let sum = (fn(a) ?? 0) + (fn(b) ?? 0);
  for (let i = 1; i < n; i += 1) {
    const x = a + i * h;
    sum += (i % 2 === 0 ? 2 : 4) * (fn(x) ?? 0);
  }
  return (h / 3) * sum;
}

describe('integration-strategies math', () => {
  test('closed-form antiderivatives match high-accuracy numerical integration across all 5 integrands', () => {
    const cases: Array<[Parameters<typeof getIntegrand>[0], number]> = [
      ['arctan', 1.7],
      ['arctan', -1.2],
      ['usub-rat', 2.3],
      ['usub-rat', -1.5],
      ['pfd-rat', 2.6],
      ['usub-exp', 2.1],
      ['parts-exp', 2.4],
    ];

    for (const [id, b] of cases) {
      const meta = getIntegrand(id);
      const exact = computeExactStrategyIntegral(id, b);
      const approx = numericSimpson(id, meta.lowerBound, b);
      expect(exact).not.toBeNull();
      expect(exact!).toBeCloseTo(approx, 7);
    }
  });

  test('group lookups return rational trio (3) and exponential pair (2)', () => {
    expect(getIntegrandsByGroup('rational-trio')).toHaveLength(3);
    expect(getIntegrandsByGroup('exponential-pair')).toHaveLength(2);
  });

  test('partial-fractions integrand clamps b strictly right of pole x = 1 and breaks curve at ±1', () => {
    expect(clampBoundForIntegrand('pfd-rat', 0.5)).toBeGreaterThan(1.05);
    expect(getIntegrand('pfd-rat').evaluate(1)).toBeNull();
    expect(getIntegrand('pfd-rat').evaluate(-1)).toBeNull();

    const pts = sampleStrategyCurve('pfd-rat');
    expect(pts.some((p) => Number.isNaN(p.x))).toBe(true);
  });

  test('exponential pair shows faster Gaussian decay vs linear-exponent decay at x = 2.5', () => {
    const gaussVal = getIntegrand('usub-exp').evaluate(2.5)!;
    const partsVal = getIntegrand('parts-exp').evaluate(2.5)!;
    expect(gaussVal).toBeLessThan(partsVal * 0.05);
  });
});
