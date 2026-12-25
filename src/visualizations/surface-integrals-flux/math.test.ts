import { describe, expect, test } from 'bun:test';
import { type Camera3D } from '../shared/projection3d';
import { diskFlux, evaluateSurfaceFlux, type FluxFieldId, type FluxSurfaceId } from './math';

const TEST_CAMERA: Camera3D = {
  yaw: 0.65,
  pitch: 0.45,
  scale: 78,
  cx: 400,
  cy: 300,
  distance: 18,
};

describe('surface-integrals-flux math', () => {
  test('tilted plane area and wind flux match exact analytical formulas', () => {
    const tilt = 0.6;
    const windDeg = 20;
    const rad = (windDeg * Math.PI) / 180;
    const ev = evaluateSurfaceFlux(
      'tilted-plane',
      'angled-wind',
      { tilt, windAngleDeg: windDeg, orientation: 1 },
      TEST_CAMERA,
    );

    expect(ev.quads.length).toBe(100);
    expect(ev.totalArea).toBeCloseTo(9 * Math.sqrt(1 + tilt * tilt), 8);
    expect(ev.totalFlux).toBeCloseTo(9 * (Math.cos(rad) - tilt * Math.sin(rad)), 8);
  });

  test('turning the same wind from tangential to normal moves flux from zero to maximum', () => {
    const tangent = evaluateSurfaceFlux(
      'tilted-plane',
      'angled-wind',
      { tilt: 1.0, windAngleDeg: 45, orientation: 1 },
      TEST_CAMERA,
    );
    expect(tangent.totalFlux).toBeCloseTo(0, 10);
    expect(tangent.averageAlignment).toBeCloseTo(0, 10);

    const aligned = evaluateSurfaceFlux(
      'tilted-plane',
      'angled-wind',
      { tilt: 1.0, windAngleDeg: -45, orientation: 1 },
      TEST_CAMERA,
    );
    expect(aligned.totalArea).toBeCloseTo(tangent.totalArea, 10);
    expect(aligned.totalFlux).toBeCloseTo(tangent.totalArea, 10);
    expect(aligned.averageAlignment).toBeCloseTo(1, 10);
  });

  test('flipping orientation negates total flux and normal alignment while preserving area', () => {
    const surfaces: FluxSurfaceId[] = ['tilted-plane', 'paraboloid', 'hemisphere'];
    const fields: FluxFieldId[] = ['angled-wind', 'radial', 'updraft'];

    for (const s of surfaces) {
      for (const f of fields) {
        const pos = evaluateSurfaceFlux(
          s,
          f,
          { tilt: 0.5, windAngleDeg: 30, orientation: 1 },
          TEST_CAMERA,
        );
        const neg = evaluateSurfaceFlux(
          s,
          f,
          { tilt: 0.5, windAngleDeg: 30, orientation: -1 },
          TEST_CAMERA,
        );
        expect(pos.totalArea).toBeCloseTo(neg.totalArea, 10);
        expect(pos.totalFlux).toBeCloseTo(-neg.totalFlux, 10);
        expect(pos.averageAlignment).toBeCloseTo(-neg.averageAlignment, 10);
      }
    }
  });

  test('vertical updraft flux depends only on horizontal shadow disk area', () => {
    const planeTilt0 = evaluateSurfaceFlux(
      'tilted-plane',
      'updraft',
      { tilt: 0, windAngleDeg: 0, orientation: 1 },
      TEST_CAMERA,
    );
    const planeTilt1 = evaluateSurfaceFlux(
      'tilted-plane',
      'updraft',
      { tilt: 1.1, windAngleDeg: 0, orientation: 1 },
      TEST_CAMERA,
    );
    expect(planeTilt0.totalFlux).toBeCloseTo(10.8, 8);
    expect(planeTilt1.totalFlux).toBeCloseTo(10.8, 8);

    const paraboloid = evaluateSurfaceFlux(
      'paraboloid',
      'updraft',
      { tilt: 0, windAngleDeg: 0, orientation: 1 },
      TEST_CAMERA,
    );
    expect(paraboloid.totalFlux).toBeCloseTo(1.2 * Math.PI * 4, 6);

    const hemisphere = evaluateSurfaceFlux(
      'hemisphere',
      'updraft',
      { tilt: 0, windAngleDeg: 0, orientation: 1 },
      TEST_CAMERA,
    );
    expect(hemisphere.totalFlux).toBeCloseTo(1.2 * Math.PI * 1.8 * 1.8, 6);
  });

  test('hemisphere radial outflow matches exact 0.6*R * 2*pi*R^2', () => {
    const R = 1.8;
    const hemi = evaluateSurfaceFlux(
      'hemisphere',
      'radial',
      { tilt: 0, windAngleDeg: 0, orientation: 1 },
      TEST_CAMERA,
    );
    expect(hemi.totalArea).toBeCloseTo(2 * Math.PI * R * R, 6);
    expect(hemi.totalFlux).toBeCloseTo(1.2 * Math.PI * R * R * R, 5);
    expect(hemi.averageAlignment).toBeCloseTo(0.6 * R, 6);
  });
});

test('flat comparison uses the same rim and orientation, and distinguishes radial outflow', () => {
  for (const orientation of [1, -1] as const) {
    for (const field of ['angled-wind', 'updraft', 'radial'] as const) {
      const cap = evaluateSurfaceFlux(
        'paraboloid',
        field,
        { tilt: 0, windAngleDeg: 40, orientation, steps: 10 },
        TEST_CAMERA,
      );
      const disk = diskFlux(2, field, 40, orientation);
      if (field === 'radial') {
        expect(disk === 0).toBe(true);
        expect(cap.totalFlux * orientation).toBeGreaterThan(0);
      } else expect(cap.totalFlux).toBeCloseTo(disk, 7);
    }
  }
});
