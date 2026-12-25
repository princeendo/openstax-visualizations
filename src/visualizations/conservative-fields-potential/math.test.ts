import { describe, expect, test } from 'bun:test';
import {
  CONSERVATIVE_BOUNDS,
  analyzeCompetingPaths,
  buildPotentialContours,
  evalConservativeField,
  evalPotential,
} from './math';

describe('conservative-fields-potential math', () => {
  test('saddle-grad obeys Fundamental Theorem of Line Integrals regardless of detours', () => {
    const a = { x: -2.0, y: -1.1 };
    const b = { x: 2.1, y: 1.4 };
    const m1 = { x: -0.7, y: 2.3 };
    const m2 = { x: 1.2, y: -2.2 };

    const res = analyzeCompetingPaths('saddle-grad', a, m1, m2, b);
    expect(res.potentialDiff).not.toBeNull();
    expect(res.workC1).toBeCloseTo(res.potentialDiff!, 10);
    expect(res.workC2).toBeCloseTo(res.potentialDiff!, 10);
    expect(res.loopCirculation).toBeCloseTo(0, 10);
  });

  test('radial-gravity obeys path independence and matches exp(-0.3 r^2) difference', () => {
    const a = { x: -1.8, y: 0.4 };
    const b = { x: 0.5, y: 0.3 };
    const m1 = { x: -0.5, y: 2.4 };
    const m2 = { x: 0.2, y: -2.0 };

    const res = analyzeCompetingPaths('radial-gravity', a, m1, m2, b);
    const phiA = evalPotential('radial-gravity', a.x, a.y)!;
    const phiB = evalPotential('radial-gravity', b.x, b.y)!;

    expect(res.potentialDiff).toBeCloseTo(phiB - phiA, 10);
    expect(res.workC1).toBeCloseTo(phiB - phiA, 7);
    expect(res.workC2).toBeCloseTo(phiB - phiA, 7);
    expect(res.loopCirculation).toBeCloseTo(0, 7);
  });

  test('nonconservative-vortex breaks path independence and obeys Green theorem W(C1-C2) = 2 * Area', () => {
    const a = { x: -2.0, y: 0.0 };
    const b = { x: 2.0, y: 0.0 };
    const m1 = { x: 0.0, y: 1.8 };
    const m2 = { x: 0.0, y: -1.4 };

    expect(evalPotential('nonconservative-vortex', 1, 1)).toBeNull();
    expect(evalConservativeField('nonconservative-vortex', 1, 2)).toEqual({
      x: -1.6,
      y: 1,
    });

    const narrow = analyzeCompetingPaths('nonconservative-vortex', a, m1, { x: 0, y: -0.2 }, b);
    const wide = analyzeCompetingPaths('nonconservative-vortex', a, m1, m2, b);

    expect(wide.potentialDiff).toBeNull();
    expect(Math.abs(wide.loopCirculation)).toBeGreaterThan(Math.abs(narrow.loopCirculation));
    // curl(F) = 1 - (-1) = 2 everywhere -> loopCirculation === 2 * signedLoopArea
    expect(wide.loopCirculation).toBeCloseTo(2 * wide.signedLoopArea, 7);
    expect(narrow.loopCirculation).toBeCloseTo(2 * narrow.signedLoopArea, 7);
  });

  test('buildPotentialContours produces contours for conservative fields and none for vortex', () => {
    expect(
      buildPotentialContours('saddle-grad', undefined, CONSERVATIVE_BOUNDS).length,
    ).toBeGreaterThan(20);
    expect(
      buildPotentialContours('radial-gravity', undefined, CONSERVATIVE_BOUNDS).length,
    ).toBeGreaterThan(20);
    expect(
      buildPotentialContours('nonconservative-vortex', undefined, CONSERVATIVE_BOUNDS),
    ).toEqual([]);
  });
});

import { angularField, puncturedLoop } from './math';
test('zero local curl admits clockwise circulation around a puncture', () => {
  expect(angularField(0, 0)).toBeNull();
  expect(puncturedLoop(1).loopCirculation).toBeNull();
  for (const h of [0, 0.5, 1.5, 2]) {
    const loop = puncturedLoop(h);
    expect(loop.loopCirculation).toBeCloseTo(h < 1 ? -2 * Math.PI : 0, 10);
    for (const [k, path] of [loop.c1Points, loop.c2Points].entries()) {
      const sum = path.slice(1).reduce((s, b, i) => {
        const a = path[i],
          f = angularField((a.x + b.x) / 2, (a.y + b.y) / 2)!;
        return s + f.x * (b.x - a.x) + f.y * (b.y - a.y);
      }, 0);
      expect(sum).toBeCloseTo(k ? loop.workC2! : loop.workC1, 2);
    }
  }
});
