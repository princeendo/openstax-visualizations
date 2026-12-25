import { describe, expect, test } from 'bun:test';
import { type Camera3D, type Vec3 } from '../shared/projection3d';
import {
  DIV_FIELDS,
  splitCube,
  computeDivergenceEvaluation,
  evalDivField,
  evalDivergenceScalar,
  exactSolidVolume,
  sampleShellArrows,
  sampleShellQuads,
  type DivFieldId,
} from './math';

function finiteDiffDiv(fieldId: DivFieldId, p: Vec3): number {
  const eps = 1e-5;
  const dFx =
    (evalDivField(fieldId, { x: p.x + eps, y: p.y, z: p.z }).x -
      evalDivField(fieldId, { x: p.x - eps, y: p.y, z: p.z }).x) /
    (2 * eps);
  const dFy =
    (evalDivField(fieldId, { x: p.x, y: p.y + eps, z: p.z }).y -
      evalDivField(fieldId, { x: p.x, y: p.y - eps, z: p.z }).y) /
    (2 * eps);
  const dFz =
    (evalDivField(fieldId, { x: p.x, y: p.y, z: p.z + eps }).z -
      evalDivField(fieldId, { x: p.x, y: p.y, z: p.z - eps }).z) /
    (2 * eps);
  return dFx + dFy + dFz;
}

describe('divergence-theorem-flux math', () => {
  test('analytical divergence matches numerical finite differences for all presets', () => {
    const pt: Vec3 = { x: 0.9, y: -1.3, z: 0.7 };
    for (const preset of DIV_FIELDS) {
      expect(evalDivergenceScalar(preset.id, pt)).toBeCloseTo(finiteDiffDiv(preset.id, pt), 6);
    }
  });

  test('Divergence Theorem holds to < 1e-3 across all shapes, fields, and radii', () => {
    for (const preset of DIV_FIELDS) {
      for (const shape of ['cube', 'sphere'] as const) {
        for (const r of [0.6, 1.25, 1.9]) {
          const ev = computeDivergenceEvaluation(preset.id, shape, r);
          const expectedExact = preset.exactDiv * exactSolidVolume(shape, r);

          expect(ev.discrepancy).toBeLessThan(1e-3);
          expect(Math.abs(ev.surfaceFlux - expectedExact)).toBeLessThan(1e-3);
          expect(Math.abs(ev.volumeIntegralDiv - expectedExact)).toBeLessThan(1e-3);
        }
      }
    }
  });

  test('doubling radius R multiplies volume and flux by 2^3 = 8x', () => {
    for (const shape of ['cube', 'sphere'] as const) {
      const small = computeDivergenceEvaluation('expansion', shape, 0.8);
      const large = computeDivergenceEvaluation('expansion', shape, 1.6);
      expect(large.volume / small.volume).toBeCloseTo(8, 6);
      expect(large.surfaceFlux / small.surfaceFlux).toBeCloseTo(8, 4);
      expect(large.volumeIntegralDiv / small.volumeIntegralDiv).toBeCloseTo(8, 4);
    }
  });

  test('Axis Stretch cube faces separate cleanly into outflow (±x, ±z) and inflow (±y)', () => {
    const ev = computeDivergenceEvaluation('stretch', 'cube', 1.4);
    const byLabel = Object.fromEntries(ev.cubeFaces.map((f) => [f.label, f.flux]));
    expect(byLabel['+x']).toBeGreaterThan(0);
    expect(byLabel['-x']).toBeGreaterThan(0);
    expect(byLabel['+y']).toBeLessThan(0);
    expect(byLabel['-y']).toBeLessThan(0);
    expect(byLabel['+z']).toBeGreaterThan(0);
    expect(byLabel['-z']).toBeGreaterThan(0);
    expect(ev.outwardFluxPart).toBeGreaterThan(0);
    expect(ev.inwardFluxPart).toBeLessThan(0);
  });

  test('Incompressible Vortex has non-zero local inflow/outflow that cancel to zero net flux', () => {
    for (const shape of ['cube', 'sphere'] as const) {
      const ev = computeDivergenceEvaluation('vortex', shape, 1.5);
      expect(ev.divergenceValue).toBe(0);
      expect(Math.abs(ev.surfaceFlux)).toBeLessThan(1e-6);
      expect(ev.outwardFluxPart).toBeGreaterThan(0.5);
      expect(ev.inwardFluxPart).toBeLessThan(-0.5);
      expect(Math.abs(ev.outwardFluxPart + ev.inwardFluxPart)).toBeLessThan(1e-6);
    }
  });

  test('geometry sampling produces depth-sorted finite quads and arrows', () => {
    const cam: Camera3D = { yaw: 0.68, pitch: 0.44, scale: 68, cx: 400, cy: 295, distance: 18 };
    for (const shape of ['cube', 'sphere'] as const) {
      const quads = sampleShellQuads('stretch', shape, 1.4, cam);
      const arrows = sampleShellArrows('stretch', shape, 1.4, cam);
      expect(quads.length).toBeGreaterThan(40);
      expect(arrows.length).toBeGreaterThan(15);
      for (let i = 1; i < quads.length; i += 1) {
        expect(quads[i].depth).toBeGreaterThanOrEqual(quads[i - 1].depth);
      }
    }
  });
});

test('each sub-box balances independently and opposite shared-face fluxes cancel', () => {
  for (const field of DIV_FIELDS) {
    const cube = computeDivergenceEvaluation(field.id, 'cube', 1.6);
    for (const z of [-1, 0, 0.6]) {
      const [below, above] = splitCube(field.id, cube, z);
      expect(below.shared + above.shared).toBe(0);
      expect(below.outer + above.outer).toBeCloseTo(cube.surfaceFlux, 9);
      for (const part of [below, above])
        expect(part.outer + part.shared).toBeCloseTo(part.source, 9);
      if (z !== 0) expect(Math.abs(below.shared)).toBeGreaterThan(0);
    }
  }
});
