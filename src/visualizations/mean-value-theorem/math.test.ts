import { describe, expect, test } from 'bun:test';
import {
  analyzeMvt,
  evaluateMvtDerivative,
  evaluateMvtFunction,
  findMvtPoints,
  isDifferentiableOnOpenInterval,
  sampleMvtCurve,
} from './math';

describe('mean-value-theorem math', () => {
  test('parabola always satisfies MVT at exact midpoint (a + b) / 2', () => {
    const pairs: Array<[number, number]> = [
      [-1.6, 2.4],
      [-2.8, 0.2],
      [0.3, 2.7],
    ];
    for (const [a, b] of pairs) {
      const pts = findMvtPoints('parabola', a, b);
      expect(pts.length).toBe(1);
      expect(pts[0]).toBeCloseTo((a + b) / 2, 10);

      const analysis = analyzeMvt('parabola', a, b, pts[0]);
      expect(analysis.isParallelMatch).toBe(true);
      expect(analysis.slopeDiff).toBeCloseTo(0, 10);
    }
  });

  test('cubic can produce two distinct MVT points and satisfies Rolle theorem when f(a) = f(b)', () => {
    // Two MVT points on [-2.2, 2.0]
    const two = findMvtPoints('cubic', -2.2, 2.0);
    expect(two.length).toBe(2);
    const analysis0 = analyzeMvt('cubic', -2.2, 2.0, two[0]);
    const analysis1 = analyzeMvt('cubic', -2.2, 2.0, two[1]);
    expect(analysis0.slopeDiff).toBeCloseTo(0, 8);
    expect(analysis1.slopeDiff).toBeCloseTo(0, 8);

    // Rolle's theorem: f(0) = f(sqrt(3.6)) = 0.5 -> c = sqrt(1.2)
    const bRolle = Math.sqrt(3.6);
    const rollePts = findMvtPoints('cubic', 0, bRolle);
    expect(rollePts.length).toBe(1);
    expect(rollePts[0]).toBeCloseTo(Math.sqrt(1.2), 6);
    expect(evaluateMvtDerivative('cubic', rollePts[0])).toBeCloseTo(0, 8);
  });

  test('sine wave finds exact MVT points inside (a, b)', () => {
    const a = 0.3;
    const b = Math.PI - 0.3;
    const pts = findMvtPoints('sine', a, b);
    expect(pts.length).toBe(1);
    expect(pts[0]).toBeCloseTo(Math.PI / 2, 6);

    const analysis = analyzeMvt('sine', a, b, pts[0]);
    expect(analysis.secantSlope).toBeCloseTo(0, 8);
    expect(analysis.tangentSlope).toBeCloseTo(0, 8);
    expect(analysis.isParallelMatch).toBe(true);
  });

  test('corner 1.6 - |x| breaks MVT when 0 is inside (a, b), but holds on one side', () => {
    expect(isDifferentiableOnOpenInterval('corner', -1.8, 1.8)).toBe(false);
    expect(evaluateMvtDerivative('corner', 0)).toBeNull();

    const broken = analyzeMvt('corner', -1.8, 1.8, -0.6);
    expect(broken.secantSlope).toBeCloseTo(0, 8);
    expect(broken.tangentSlope).toBe(1);
    expect(broken.mvtPoints).toEqual([]);
    expect(broken.cornerBroken).toBe(true);
    expect(broken.isParallelMatch).toBe(false);

    // Non-symmetric across 0 still breaks MVT because |m_sec| < 1
    const asymmetric = analyzeMvt('corner', -1.0, 2.0, 0.5);
    expect(asymmetric.mvtPoints).toEqual([]);
    expect(asymmetric.cornerBroken).toBe(true);

    // Completely on the right side (x > 0): differentiable and linear
    const rightSide = analyzeMvt('corner', 0.4, 2.4, 1.2);
    expect(rightSide.differentiableOnOpen).toBe(true);
    expect(rightSide.cornerBroken).toBe(false);
    expect(rightSide.mvtPoints.length).toBe(1);
    expect(rightSide.isParallelMatch).toBe(true);
  });

  test('sampleMvtCurve includes sharp apex at x = 0 for corner preset', () => {
    const pts = sampleMvtCurve('corner');
    const apex = pts.find((p) => Math.abs(p.x) < 1e-9);
    expect(apex).toBeDefined();
    expect(apex?.y).toBeCloseTo(1.6, 8);
    expect(evaluateMvtFunction('corner', 0)).toBeCloseTo(1.6, 8);
  });
});
