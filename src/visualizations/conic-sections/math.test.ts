import { describe, expect, test } from 'bun:test';
import {
  classifyConic,
  CONIC_SEMI_LATUS_RECTUM,
  evaluateConicPoint,
  pickConicThetaFromPointer,
  sampleConicBranches,
} from './math';

describe('conic-sections math', () => {
  test('classifies circle, ellipse, parabola, and hyperbola by eccentricity', () => {
    expect(classifyConic(0)).toBe('circle');
    expect(classifyConic(0.6)).toBe('ellipse');
    expect(classifyConic(1.0)).toBe('parabola');
    expect(classifyConic(1.5)).toBe('hyperbola');
  });

  test('circle limit e = 0 stays at constant radius p = 1.6 with no finite directrix', () => {
    for (const theta of [0, 0.7, Math.PI / 2, Math.PI, 4.1]) {
      const pt = evaluateConicPoint(0, theta);
      expect(pt.valid).toBe(true);
      expect(pt.r).toBeCloseTo(CONIC_SEMI_LATUS_RECTUM, 8);
      expect(pt.directrixX).toBeNull();
    }
  });

  test('focus-directrix ratio PF / PD equals eccentricity e across ellipse, parabola, and both hyperbola branches', () => {
    // Ellipse e = 0.6
    for (const theta of [0, 0.8, 1.9, Math.PI, 4.5]) {
      const pt = evaluateConicPoint(0.6, theta);
      expect(pt.valid).toBe(true);
      expect(pt.ratio).toBeCloseTo(0.6, 8);
    }

    // Parabola e = 1.0 -> PF === PD everywhere
    for (const theta of [-1.8, -0.5, 0, 0.9, 2.1]) {
      const pt = evaluateConicPoint(1.0, theta);
      expect(pt.valid).toBe(true);
      expect(pt.pf).toBeCloseTo(pt.pd!, 8);
      expect(pt.ratio).toBeCloseTo(1.0, 8);
    }

    // Hyperbola e = 1.5 -> both near branch (theta=0.4) and far branch (theta=pi) satisfy PF/PD = 1.5
    const nearPt = evaluateConicPoint(1.5, 0.4);
    const farPt = evaluateConicPoint(1.5, Math.PI);
    expect(nearPt.r).toBeGreaterThan(0);
    expect(farPt.r).toBeLessThan(0);
    expect(farPt.x).toBeCloseTo(3.2, 8);
    expect(nearPt.ratio).toBeCloseTo(1.5, 8);
    expect(farPt.ratio).toBeCloseTo(1.5, 8);
  });

  test('sampleConicBranches splits hyperbola into two separate branches with asymptotes', () => {
    const hyper = sampleConicBranches(1.5);
    expect(hyper.kind).toBe('hyperbola');
    expect(hyper.branches.length).toBe(2);
    expect(hyper.asymptotes.length).toBe(2);
    expect(hyper.branches[0].length).toBeGreaterThan(20);
    expect(hyper.branches[1].length).toBeGreaterThan(20);
  });

  test('pickConicThetaFromPointer snaps onto far hyperbola branch when pointer is right of directrix', () => {
    const thetaFar = pickConicThetaFromPointer(1.5, 3.2, 0.2);
    const pt = evaluateConicPoint(1.5, thetaFar);
    expect(pt.x).toBeGreaterThan(2.5);
    expect(pt.ratio).toBeCloseTo(1.5, 6);
  });
});
