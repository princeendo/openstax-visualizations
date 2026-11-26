import { describe, expect, test } from 'bun:test';
import {
  computeSweptRangeSegments,
  DOMAIN_RANGE_BOUNDS,
  evaluateVerticalProbe,
  getDomainIntervals,
  getRangeIntervals,
  sampleRelationBranches,
} from './math';

describe('function-domain-range math', () => {
  test('sqrt evaluates for x >= -2 and is outside domain for x < -2', () => {
    const left = evaluateVerticalProbe('sqrt', -2.5);
    expect(left.inDomain).toBe(false);
    expect(left.yValues).toEqual([]);
    expect(left.status).toBe('outside-domain');

    const edge = evaluateVerticalProbe('sqrt', -2);
    expect(edge.inDomain).toBe(true);
    expect(edge.yValues).toEqual([0]);
    expect(edge.status).toBe('valid');

    const right = evaluateVerticalProbe('sqrt', 2);
    expect(right.inDomain).toBe(true);
    expect(right.yValues[0]).toBeCloseTo(2, 8);
  });

  test('reciprocal excludes vertical asymptote x = 0.5 and splits into two branches', () => {
    const atAsymptote = evaluateVerticalProbe('reciprocal', 0.5);
    expect(atAsymptote.inDomain).toBe(false);
    expect(atAsymptote.yValues).toEqual([]);
    expect(atAsymptote.status).toBe('outside-domain');

    const probe = evaluateVerticalProbe('reciprocal', 1.5);
    expect(probe.inDomain).toBe(true);
    expect(probe.yValues[0]).toBeCloseTo(1, 8);

    const branches = sampleRelationBranches('reciprocal', DOMAIN_RANGE_BOUNDS, 60);
    expect(branches.length).toBe(2);
    expect(branches[0].every((p) => p.x < 0.5 && p.y < 0)).toBe(true);
    expect(branches[1].every((p) => p.x > 0.5 && p.y > 0)).toBe(true);
  });

  test('bounded semicircle has domain [-2, 2] and single output', () => {
    expect(evaluateVerticalProbe('bounded', -2.2).inDomain).toBe(false);
    expect(evaluateVerticalProbe('bounded', 2.2).inDomain).toBe(false);
    expect(evaluateVerticalProbe('bounded', 0).yValues[0]).toBeCloseTo(2, 8);
    expect(evaluateVerticalProbe('bounded', -2).yValues[0]).toBeCloseTo(0, 8);
  });

  test('circle x^2 + y^2 = 4 fails vertical line test for |x| < 2', () => {
    const interior = evaluateVerticalProbe('circle', 1);
    expect(interior.inDomain).toBe(true);
    expect(interior.hitsMultiple).toBe(true);
    expect(interior.status).toBe('fails-vlt');
    expect(interior.yValues.length).toBe(2);
    expect(interior.yValues[0]).toBeCloseTo(Math.sqrt(3), 8);
    expect(interior.yValues[1]).toBeCloseTo(-Math.sqrt(3), 8);

    // At the tangent edge x = 2, only y = 0 hits
    const tangentEdge = evaluateVerticalProbe('circle', 2);
    expect(tangentEdge.inDomain).toBe(true);
    expect(tangentEdge.hitsMultiple).toBe(false);
    expect(tangentEdge.yValues).toEqual([0]);

    expect(evaluateVerticalProbe('circle', 2.5).inDomain).toBe(false);
  });

  test('domain/range intervals and swept range segments preserve asymptote gap', () => {
    const dom = getDomainIntervals('reciprocal');
    expect(dom.length).toBe(2);
    expect(dom[0].maxClosed).toBe(false);
    expect(dom[1].minClosed).toBe(false);

    const rng = getRangeIntervals('bounded');
    expect(rng).toEqual([{ min: 0, max: 2, minClosed: true, maxClosed: true }]);

    const swept = computeSweptRangeSegments('reciprocal', [-2, -0.5, 0.4, 3]);
    expect(swept).toEqual([
      { min: -2, max: -0.5 },
      { min: 0.4, max: 3 },
    ]);
  });
});
