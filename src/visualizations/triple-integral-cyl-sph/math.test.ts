import { describe, expect, test } from 'bun:test';
import {
  buildCylindricalVoxelQuads,
  buildSphericalVoxelQuads,
  cylindricalToCartesian,
  getCylindricalMetrics,
  getSphericalIntervals,
  getSphericalMetrics,
  sphericalToCartesian,
} from './math';

describe('triple-integral-cyl-sph math', () => {
  test('cylindrical voxel scales linearly with r and converges to exact volume as delta shrinks', () => {
    const m1 = getCylindricalMetrics({ r: 1.0, theta: 0.7, z: 0.5, delta: 0.4 });
    const m2 = getCylindricalMetrics({ r: 2.0, theta: 0.7, z: 0.5, delta: 0.4 });
    expect(m1.jacobian).toBeCloseTo(1.0, 8);
    expect(m2.jacobian).toBeCloseTo(2.0, 8);
    expect(m2.approxVolume / m1.approxVolume).toBeCloseTo(2.0, 8);

    const fine = getCylindricalMetrics({ r: 1.5, theta: 0.7, z: 0.5, delta: 0.15 });
    const relErr = Math.abs(fine.exactVolume - fine.approxVolume) / fine.exactVolume;
    expect(relErr).toBeLessThan(0.06);
  });

  test('spherical voxel pinches at poles (sin phi -> 0) and peaks at equator (phi = pi/2)', () => {
    const pole = getSphericalMetrics({ rho: 2.0, theta: 0.8, phi: 0.12, delta: 0.35 });
    const mid = getSphericalMetrics({ rho: 2.0, theta: 0.8, phi: 0.75, delta: 0.35 });
    const equator = getSphericalMetrics({ rho: 2.0, theta: 0.8, phi: Math.PI / 2, delta: 0.35 });

    expect(pole.jacobian).toBeLessThan(mid.jacobian);
    expect(mid.jacobian).toBeLessThan(equator.jacobian);
    expect(equator.jacobian).toBeCloseTo(4.0, 4);
    expect(pole.arcTheta).toBeLessThan(equator.arcTheta * 0.25);
  });

  test('spherical voxel Jacobian scales quadratically with rho and converges to exact volume', () => {
    const r1 = getSphericalMetrics({ rho: 1.0, theta: 0.6, phi: Math.PI / 2, delta: 0.18 });
    const r2 = getSphericalMetrics({ rho: 2.0, theta: 0.6, phi: Math.PI / 2, delta: 0.18 });
    expect(r2.jacobian / r1.jacobian).toBeCloseTo(4.0, 6);

    const relErr = Math.abs(r2.exactVolume - r2.approxVolume) / r2.exactVolume;
    expect(relErr).toBeLessThan(0.1);
  });

  test('spherical intervals never cross 0 or pi', () => {
    const nearNorth = getSphericalIntervals({ rho: 2, theta: 0, phi: 0.12, delta: 0.6 });
    const nearSouth = getSphericalIntervals({ rho: 2, theta: 0, phi: 3.0, delta: 0.6 });
    expect(nearNorth.phi0).toBe(0);
    expect(nearSouth.phi1).toBe(Math.PI);
  });

  test('coordinate conversions and voxel quad builders produce valid 3D meshes', () => {
    const cPt = cylindricalToCartesian(2, Math.PI / 2, 1.5);
    expect(cPt.x).toBeCloseTo(0, 8);
    expect(cPt.y).toBeCloseTo(2, 8);
    expect(cPt.z).toBeCloseTo(1.5, 8);

    const sPt = sphericalToCartesian(2, 0, Math.PI / 2);
    expect(sPt.x).toBeCloseTo(2, 8);
    expect(sPt.y).toBeCloseTo(0, 8);
    expect(sPt.z).toBeCloseTo(0, 8);

    const cam = { yaw: 0.65, pitch: 0.45, scale: 68, cx: 400, cy: 300, distance: 18 };
    const cylQuads = buildCylindricalVoxelQuads({ r: 1.5, theta: 0.7, z: 0.8, delta: 0.4 }, cam);
    const sphQuads = buildSphericalVoxelQuads({ rho: 2.0, theta: 0.7, phi: 0.9, delta: 0.4 }, cam);
    expect(cylQuads.length).toBe(72);
    expect(sphQuads.length).toBe(138);
  });
});

test('displayed edge products match the inner-radius estimate at constant angular width', () => {
  for (const delta of [0.15, 0.42, 0.75]) {
    const band = [0, Math.PI / 2, Math.PI].map((phi) =>
      getSphericalMetrics({ phi, rho: 2, theta: 1, delta }),
    );
    expect(band[0].dThird).toEqual(band[1].dThird);
    expect(band[0].exactVolume).toBeCloseTo(band[2].exactVolume, 10);
    expect(band[0].exactVolume).toBeGreaterThan(0);
    for (const m of [...band, getCylindricalMetrics({ r: 2, z: 1, theta: 1, delta })]) {
      expect(m.arcTheta * m.arcPhiOrZ * m.radialThickness).toBeCloseTo(m.approxVolume, 12);
    }
  }
});
