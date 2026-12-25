import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_SHADOW_PLANES,
  closestTime,
  coordinates,
  getSpaceCurvePreset,
  SPACE_CURVE_PRESETS,
  evaluateSpaceCurve,
  evaluateSpaceCurvePoint,
  projectShadowPoints,
  projectToShadowPlane,
  sampleSpaceCurveRange,
} from './math';

describe('space-curves-3d math', () => {
  test('circular helix lies on cylinder of radius 2 and rises linearly in z', () => {
    for (const t of [-Math.PI, 0, Math.PI / 2, 2.3]) {
      const ev = evaluateSpaceCurve('helix', t);
      const rxy = Math.hypot(ev.point.x, ev.point.y);
      expect(rxy).toBeCloseTo(2, 8);
      expect(ev.point.z).toBeCloseTo(0.32 * t, 8);
      expect(ev.speed).toBeCloseTo(Math.hypot(2, 0.32), 8);
    }
  });

  test('twisted cubic projects to parabola in xy and cubic in xz', () => {
    for (const t of [-2.0, -0.5, 1.0, 1.8]) {
      const p = evaluateSpaceCurvePoint('twisted-cubic', t);
      expect(p.y).toBeCloseTo(0.45 * p.x * p.x, 8);
      expect(p.z).toBeCloseTo(0.22 * p.x * p.x * p.x, 8);
    }
  });

  test('toroidal coil closes smoothly after 2*pi and makes 5 poloidal loops', () => {
    const start = evaluateSpaceCurvePoint('toroidal-coil', 0);
    const end = evaluateSpaceCurvePoint('toroidal-coil', 2 * Math.PI);
    expect(start.x).toBeCloseTo(end.x, 8);
    expect(start.y).toBeCloseTo(end.y, 8);
    expect(start.z).toBeCloseTo(end.z, 8);

    // 5 maxima of z = 0.7 sin(5t) occur at t = (pi/10) + (2pi k / 5)
    for (let k = 0; k < 5; k += 1) {
      const tPeak = Math.PI / 10 + (2 * Math.PI * k) / 5;
      const peak = evaluateSpaceCurvePoint('toroidal-coil', tPeak);
      expect(peak.z).toBeCloseTo(0.7, 7);
    }
  });

  test('cylinder-plane ellipse satisfies both x^2 + y^2 = 4 and plane z = 0.45 x + 0.6', () => {
    for (const t of [0, 0.7, 2.1, 4.4]) {
      const p = evaluateSpaceCurvePoint('cylinder-ellipse', t);
      expect(p.x * p.x + p.y * p.y).toBeCloseTo(4, 8);
      expect(p.z).toBeCloseTo(0.45 * p.x + 0.6, 8);
    }
  });

  test('shadow projections collapse the orthogonal coordinate onto specified plane', () => {
    const sample = { x: 1.25, y: -0.75, z: 2.1 };
    const planes = { floorZ: -3.0, wallY: -3.2, wallX: 3.2 };

    expect(projectToShadowPlane(sample, 'xy', planes)).toEqual({
      x: 1.25,
      y: -0.75,
      z: -3.0,
    });
    expect(projectToShadowPlane(sample, 'xz', planes)).toEqual({
      x: 1.25,
      y: -3.2,
      z: 2.1,
    });
    expect(projectToShadowPlane(sample, 'yz', planes)).toEqual({
      x: 3.2,
      y: -0.75,
      z: 2.1,
    });

    const pts = sampleSpaceCurveRange('helix', 0, Math.PI, 16);
    expect(pts.length).toBe(17);
    const floorPts = projectShadowPoints(pts, 'xy');
    for (const fp of floorPts) {
      expect(fp.z).toBe(DEFAULT_SHADOW_PLANES.floorZ);
    }
  });

  test('all presets clamp parameter bounds and remain inside 3D stage box', () => {
    for (const preset of SPACE_CURVE_PRESETS) {
      const clampedLow = evaluateSpaceCurve(preset.id, preset.tMin - 5);
      expect(clampedLow.t).toBe(preset.tMin);

      const clampedHigh = evaluateSpaceCurve(preset.id, preset.tMax + 5);
      expect(clampedHigh.t).toBe(preset.tMax);

      const pts = sampleSpaceCurveRange(preset.id, preset.tMin, preset.tMax, 80);
      for (const pt of pts) {
        expect(Math.abs(pt.x)).toBeLessThanOrEqual(3.5);
        expect(Math.abs(pt.y)).toBeLessThanOrEqual(3.5);
        expect(Math.abs(pt.z)).toBeLessThanOrEqual(3.5);
      }
    }
  });
});

test('a full turn preserves the floor dot while changing both wall heights', () => {
  const t = 0.8;
  const p = evaluateSpaceCurvePoint('helix', t);
  const q = evaluateSpaceCurvePoint('helix', t + 2 * Math.PI);
  expect(p.x).toBeCloseTo(q.x, 10);
  expect(p.y).toBeCloseTo(q.y, 10);
  expect(coordinates(q, 'xz').v - coordinates(p, 'yz').v).toBeCloseTo(0.64 * Math.PI, 10);
  expect(closestTime(getSpaceCurvePreset('helix'), 'xy', p.x, p.y, 7)).toBeCloseTo(
    t + 2 * Math.PI,
    1,
  );
});
