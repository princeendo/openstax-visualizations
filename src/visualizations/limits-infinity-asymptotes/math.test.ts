import { describe, expect, test } from 'bun:test';
import {
  analyzeInfinityProbe,
  computeInfinityViewport,
  evaluateAsymptote,
  evaluateInfinityFunction,
  sampleInfinityBranches,
} from './math';

describe('limits-infinity-asymptotes math', () => {
  test('horizontal rational preset crosses y = 2 at x = 4/3 yet decays toward y = 2', () => {
    expect(evaluateInfinityFunction('horizontal', 4 / 3)).toBeCloseTo(2, 10);

    const near = analyzeInfinityProbe('horizontal', 5);
    const far = analyzeInfinityProbe('horizontal', 60);
    expect(near.error).not.toBeNull();
    expect(far.error).not.toBeNull();
    expect(far.error!).toBeLessThan(0.06);
    expect(far.error!).toBeLessThan(near.error!);
  });

  test('slant preset has pole at x = 1.5 and approaches x + 2.5 as |x| grows', () => {
    expect(evaluateInfinityFunction('slant', 1.5)).toBeNull();

    const posFar = analyzeInfinityProbe('slant', 50);
    const negFar = analyzeInfinityProbe('slant', -50);
    expect(posFar.lx).toBeCloseTo(52.5, 10);
    expect(posFar.error!).toBeCloseTo(1.75 / 48.5, 6);
    expect(negFar.lx).toBeCloseTo(-47.5, 10);
    expect(negFar.error!).toBeCloseTo(1.75 / 51.5, 6);

    const branches = sampleInfinityBranches('slant', computeInfinityViewport('slant', 20));
    expect(branches.length).toBe(2);
  });

  test('arctan approaches +pi/2 on right and -pi/2 on left', () => {
    expect(evaluateAsymptote('arctan', 10)).toBeCloseTo(Math.PI / 2, 10);
    expect(evaluateAsymptote('arctan', -10)).toBeCloseTo(-Math.PI / 2, 10);

    const rightProbe = analyzeInfinityProbe('arctan', 50);
    const leftProbe = analyzeInfinityProbe('arctan', -50);
    expect(rightProbe.error!).toBeLessThan(0.025);
    expect(leftProbe.error!).toBeLessThan(0.025);
  });

  test('damped sine is smooth at x = 0 and satisfies 2.5/|x| envelope bound', () => {
    expect(evaluateInfinityFunction('damped', 0)).toBeCloseTo(3.7, 10);

    for (const x of [-45, -12, 8, 55]) {
      const probe = analyzeInfinityProbe('damped', x);
      expect(probe.error!).toBeLessThanOrEqual(2.5 / Math.abs(x) + 1e-12);
    }
  });
});
