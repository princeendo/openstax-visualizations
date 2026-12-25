import { describe, expect, test } from 'bun:test';
import { norm3, type Vec3 } from '../shared/projection3d';
import {
  BOUNDARY_RADIUS,
  STOKES_FIELDS,
  computeStokesEvaluation,
  evalDomePoint,
  evalDomeUnitNormal,
  evalStokesCurl,
  evalStokesField,
  exactDomeSurfaceArea,
  sampleBoundaryCircle,
  sampleDomeVectors,
  type StokesFieldId,
} from './math';

function finiteDiffCurl(fieldId: StokesFieldId, p: Vec3): Vec3 {
  const eps = 1e-5;
  const fxPlus = evalStokesField(fieldId, { x: p.x + eps, y: p.y, z: p.z });
  const fxMinus = evalStokesField(fieldId, { x: p.x - eps, y: p.y, z: p.z });
  const fyPlus = evalStokesField(fieldId, { x: p.x, y: p.y + eps, z: p.z });
  const fyMinus = evalStokesField(fieldId, { x: p.x, y: p.y - eps, z: p.z });
  const fzPlus = evalStokesField(fieldId, { x: p.x, y: p.y, z: p.z + eps });
  const fzMinus = evalStokesField(fieldId, { x: p.x, y: p.y, z: p.z - eps });

  const dFz_dy = (fyPlus.z - fyMinus.z) / (2 * eps);
  const dFy_dz = (fzPlus.y - fzMinus.y) / (2 * eps);
  const dFx_dz = (fzPlus.x - fzMinus.x) / (2 * eps);
  const dFz_dx = (fxPlus.z - fxMinus.z) / (2 * eps);
  const dFy_dx = (fxPlus.y - fxMinus.y) / (2 * eps);
  const dFx_dy = (fyPlus.x - fyMinus.x) / (2 * eps);

  return {
    x: dFz_dy - dFy_dz,
    y: dFx_dz - dFz_dx,
    z: dFy_dx - dFx_dy,
  };
}

describe('stokes-theorem-curl-loop math', () => {
  test('analytical curl matches numerical finite differences for all presets', () => {
    const probes: Vec3[] = [
      { x: 0.7, y: -1.1, z: 0.5 },
      { x: -1.3, y: 0.4, z: 1.8 },
    ];
    for (const preset of STOKES_FIELDS) {
      for (const pt of probes) {
        const analytic = evalStokesCurl(preset.id, pt);
        const numeric = finiteDiffCurl(preset.id, pt);
        expect(Math.abs(analytic.x - numeric.x)).toBeLessThan(1e-7);
        expect(Math.abs(analytic.y - numeric.y)).toBeLessThan(1e-7);
        expect(Math.abs(analytic.z - numeric.z)).toBeLessThan(1e-7);
      }
    }
  });

  test('dome S_h locks boundary r = R onto z = 0 regardless of height h', () => {
    for (const h of [0, 0.9, 2.4]) {
      const apex = evalDomePoint(0, 0, h);
      expect(apex.x).toBeCloseTo(0, 8);
      expect(apex.y).toBeCloseTo(0, 8);
      expect(apex.z).toBeCloseTo(h, 8);

      for (const theta of [0, 1.1, 2.7, 4.9]) {
        const edge = evalDomePoint(BOUNDARY_RADIUS, theta, h);
        expect(Math.hypot(edge.x, edge.y)).toBeCloseTo(BOUNDARY_RADIUS, 8);
        expect(edge.z).toBeCloseTo(0, 8);
      }
    }
  });

  test('unit normal is smooth at apex r = 0 and reverses under CW orientation', () => {
    const nUp = evalDomeUnitNormal(0, 0.7, 2.0, 'ccw');
    const nDown = evalDomeUnitNormal(0, 0.7, 2.0, 'cw');
    expect(norm3(nUp)).toBeCloseTo(1, 8);
    expect(nUp.z).toBeCloseTo(1, 8);
    expect(nDown.z).toBeCloseTo(-1, 8);

    const nSlopeUp = evalDomeUnitNormal(1.2, 0.5, 1.8, 'ccw');
    const nSlopeDown = evalDomeUnitNormal(1.2, 0.5, 1.8, 'cw');
    expect(norm3(nSlopeUp)).toBeCloseTo(1, 8);
    expect(nSlopeUp.x).toBeCloseTo(-nSlopeDown.x, 8);
    expect(nSlopeUp.y).toBeCloseTo(-nSlopeDown.y, 8);
    expect(nSlopeUp.z).toBeCloseTo(-nSlopeDown.z, 8);
  });

  test('numerical surface area matches exact paraboloid area and grows with h', () => {
    const areas: number[] = [];
    for (const h of [0, 1.0, 2.4]) {
      const ev = computeStokesEvaluation('swirling-rotator', h, 'ccw');
      const exact = exactDomeSurfaceArea(h);
      expect(Math.abs(ev.surfaceArea - exact)).toBeLessThan(1e-2);
      areas.push(ev.surfaceArea);
    }
    expect(areas[0]).toBeCloseTo(Math.PI * BOUNDARY_RADIUS * BOUNDARY_RADIUS, 3);
    expect(areas[1]).toBeGreaterThan(areas[0]);
    expect(areas[2]).toBeGreaterThan(areas[1]);
  });

  test('Stokes theorem equality holds to < 1e-3 across all presets, heights, and orientations', () => {
    const expectedMag = 2 * Math.PI * BOUNDARY_RADIUS * BOUNDARY_RADIUS;
    for (const preset of STOKES_FIELDS) {
      for (const h of [0, 0.75, 1.5, 2.4]) {
        for (const orientation of ['ccw', 'cw'] as const) {
          const ev = computeStokesEvaluation(preset.id, h, orientation);
          const sign = orientation === 'ccw' ? 1 : -1;

          expect(ev.discrepancy).toBeLessThan(1e-3);
          expect(ev.surfaceCurlFlux).toBeCloseTo(sign * expectedMag, 3);
          expect(ev.boundaryCirculation).toBeCloseTo(sign * expectedMag, 3);
          expect(Math.abs(ev.horizontalCurlFlux)).toBeLessThan(1e-6);
        }
      }
    }
  });

  test('sample helpers return valid finite geometry', () => {
    const boundary = sampleBoundaryCircle(36);
    expect(boundary.length).toBe(37);
    expect(boundary[0].z).toBe(0);

    const vecs = sampleDomeVectors('tilted-circulation', 1.4, 'ccw');
    expect(vecs.length).toBe(11);
    for (const v of vecs) {
      expect(Number.isFinite(v.curlDotN)).toBe(true);
      expect(norm3(v.unitNormal)).toBeCloseTo(1, 6);
    }
  });
});

test('the dome rim coincides with the same oriented disk boundary at every height', () => {
  for (const h of [0, 0.2, 1.35, 2.4]) {
    for (const p of sampleBoundaryCircle(16)) {
      const q = evalDomePoint(BOUNDARY_RADIUS, Math.atan2(p.y, p.x), h);
      expect(Math.hypot(q.x - p.x, q.y - p.y, q.z)).toBeLessThan(1e-10);
    }
    for (const orientation of ['cw', 'ccw'] as const) {
      const value = (height: number) =>
        computeStokesEvaluation('tilted-circulation', height, orientation);
      expect(value(h).surfaceCurlFlux).toBeCloseTo(value(0).surfaceCurlFlux, 9);
    }
  }
});
