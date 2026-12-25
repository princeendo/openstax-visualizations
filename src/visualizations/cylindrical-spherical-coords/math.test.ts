import { describe, expect, test } from 'bun:test';
import {
  buildConeGenerators,
  buildCylinderRibs,
  dialAngle,
  degree,
  fromCylindrical,
  fromSpherical,
  sampleAzimuthArc,
  sampleHorizontalCircle,
  sampleMeridianArc,
  sampleZenithArc,
} from './math';

describe('cylindrical-spherical-coords math', () => {
  test('cylindrical to spherical round-trip preserves exact 3D position', () => {
    const p1 = fromCylindrical(2.1, 0.9, 1.4);
    expect(p1.x).toBeCloseTo(2.1 * Math.cos(0.9), 6);
    expect(p1.y).toBeCloseTo(2.1 * Math.sin(0.9), 6);
    expect(p1.rho).toBeCloseTo(Math.hypot(2.1, 1.4), 6);

    const p2 = fromSpherical(p1.rho, p1.theta, p1.phi);
    expect(p2.x).toBeCloseTo(p1.x, 6);
    expect(p2.y).toBeCloseTo(p1.y, 6);
    expect(p2.z).toBeCloseTo(p1.z, 6);
    expect(p2.r).toBeCloseTo(p1.r, 6);
    expect(p2.r).toBeCloseTo(p2.rho * Math.sin(p2.phi), 6);
    expect(p2.z).toBeCloseTo(p2.rho * Math.cos(p2.phi), 6);
  });

  test('equator phi = pi/2 sets r = rho and z = 0', () => {
    const eq = fromSpherical(2.5, 1.2, Math.PI / 2);
    expect(eq.r).toBeCloseTo(2.5, 6);
    expect(eq.z).toBeCloseTo(0, 6);
    expect(Math.hypot(eq.x, eq.y)).toBeCloseTo(2.5, 6);
  });

  test('north and south poles phi = 0 and pi collapse r to 0 while preserving theta', () => {
    const north = fromSpherical(2.4, 1.1, 0);
    expect(north.r).toBeCloseTo(0, 6);
    expect(north.z).toBeCloseTo(2.4, 6);
    expect(north.theta).toBeCloseTo(1.1, 6);

    const south = fromSpherical(2.4, 2.2, Math.PI);
    expect(south.r).toBeCloseTo(0, 6);
    expect(south.z).toBeCloseTo(-2.4, 6);
    expect(south.theta).toBeCloseTo(2.2, 6);
  });

  test('origin handles rho = 0 cleanly without NaN', () => {
    const origin = fromCylindrical(0, 0.5, 0);
    expect(origin.rho).toBe(0);
    expect(origin.phi).toBe(0);
    expect(Number.isFinite(origin.x)).toBe(true);
    expect(Number.isFinite(origin.y)).toBe(true);
    expect(Number.isFinite(origin.z)).toBe(true);
  });

  test('geometry builders produce expected curves and handle zero radii', () => {
    expect(sampleHorizontalCircle(2, 1, 16).length).toBe(17);
    expect(sampleHorizontalCircle(0, 1, 16)).toHaveLength(0);

    expect(sampleAzimuthArc(1.0, 0.7, 10).length).toBe(11);
    expect(sampleAzimuthArc(0, 0.7, 10)).toHaveLength(0);

    expect(sampleMeridianArc(2.5, 0.8, 20).length).toBe(21);
    expect(sampleZenithArc(0.8, 0.8, 0.7, 10).length).toBe(11);
    expect(sampleZenithArc(0, 0.8, 0.7, 10)).toHaveLength(0);

    expect(buildCylinderRibs(2, 1.5).length).toBe(4);
    expect(buildCylinderRibs(0, 1.5)).toHaveLength(0);

    expect(buildConeGenerators(2.5, 0.7).length).toBe(4);
    expect(buildConeGenerators(2.5, 0)).toHaveLength(0);
  });
});
test('turning the azimuth leaves each pole exactly fixed', () => {
  for (let theta = 0; theta < 360; theta += 15) {
    for (const phi of [0, Math.PI]) {
      const p = fromSpherical(3, theta * degree, phi);
      expect([p.x, p.y, p.z, p.r]).toEqual([0, 0, phi === 0 ? 3 : -3, 0]);
    }
    expect(dialAngle(Math.cos(theta * degree), Math.sin(theta * degree))).toBe(theta);
  }
});
