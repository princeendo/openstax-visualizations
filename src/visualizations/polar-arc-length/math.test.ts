import { describe, expect, test } from 'bun:test';
import {
  computeLocalPolarTriangle,
  evaluatePolarArcDr,
  getPolarArcPreset,
  integratePolarArcLength,
} from './math';

describe('polar-arc-length math', () => {
  test('off-center circle 2.6 cos(theta) has exact circumference 2.6 * pi', () => {
    const meta = getPolarArcPreset('circle-offcenter');
    const total = integratePolarArcLength(
      'circle-offcenter',
      meta.thetaMin,
      meta.thetaMax,
    );
    expect(total).toBeCloseTo(2.6 * Math.PI, 6);

    // At theta = 0, dr/dtheta = 0 so local wedge is almost purely angular r * dTheta
    const atZero = computeLocalPolarTriangle('circle-offcenter', 0, 0.05);
    expect(evaluatePolarArcDr('circle-offcenter', 0)).toBeCloseTo(0, 8);
    expect(Math.abs(atZero.dr)).toBeLessThan(0.005);
    expect(atZero.dsApprox).toBeCloseTo(atZero.angularLeg, 4);
  });

  test('cardioid 1.3(1 + cos theta) has exact perimeter 8 * 1.3 = 10.4', () => {
    const meta = getPolarArcPreset('cardioid');
    const total = integratePolarArcLength('cardioid', meta.thetaMin, meta.thetaMax, 600);
    expect(total).toBeCloseTo(10.4, 4);

    // Pinch at theta = pi: r = 0 and r' = 0
    const pinch = computeLocalPolarTriangle('cardioid', Math.PI, 0.1);
    expect(pinch.r1).toBeCloseTo(0, 8);
    expect(pinch.angularLeg).toBeCloseTo(0, 8);
  });

  test('orthogonal legs r*dTheta and dr satisfy Pythagorean hypotenuse dsApprox', () => {
    const tri = computeLocalPolarTriangle('spiral', 3.0, 0.2);
    expect(tri.dsApprox).toBeCloseTo(Math.hypot(tri.angularLeg, tri.dr), 10);
    // Relative gap between chord length ||P2 - P1|| and dsApprox shrinks as dTheta -> 0
    const medTri = computeLocalPolarTriangle('spiral', 3.0, 0.1);
    const smallTri = computeLocalPolarTriangle('spiral', 3.0, 0.005);
    const medRelErr = Math.abs(medTri.chordLength - medTri.dsApprox) / medTri.dsApprox;
    const smallRelErr =
      Math.abs(smallTri.chordLength - smallTri.dsApprox) / smallTri.dsApprox;
    expect(smallRelErr).toBeLessThan(medRelErr);
    expect(smallRelErr).toBeLessThan(0.001);
  });
});
