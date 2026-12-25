import { describe, expect, test } from 'bun:test';
import {
  BLOCK_S,
  verticalStick,
  DOME_H,
  DOME_K,
  TETRA_L,
  buildSolidShellQuads,
  buildSolidWireframeEdges,
  densityFn,
  getSliceArea,
  getSolidSummary,
  getSolidXMaxBase,
  getSolidZMax,
  getXMaxAtZ,
  getYMaxAt,
  getZTopAt,
  sampleHorizontalSliceOutline,
} from './math';

describe('triple-integral-box math', () => {
  test('analytical volume matches integral of cross-sectional slice area A(z)', () => {
    const presets = ['tetrahedron', 'dome', 'block'] as const;
    for (const preset of presets) {
      const summary = getSolidSummary(preset, 'volume');
      const zMax = getSolidZMax(preset);
      const n = 400;
      const dz = zMax / n;
      let numericVol = 0;
      for (let i = 0; i < n; i += 1) {
        const zMid = (i + 0.5) * dz;
        numericVol += getSliceArea(preset, zMid) * dz;
      }
      expect(numericVol).toBeCloseTo(summary.volume, 3);
    }
  });

  test('tetrahedron bounds and slice area follow (L - z)^2 / 2', () => {
    expect(getSliceArea('tetrahedron', 0)).toBeCloseTo(TETRA_L ** 2 / 2, 8);
    expect(getSliceArea('tetrahedron', 1.2)).toBeCloseTo(1.2 ** 2 / 2, 8);
    expect(getSliceArea('tetrahedron', TETRA_L)).toBeCloseTo(0, 8);
    expect(getZTopAt('tetrahedron', 0.6, 0.8)).toBeCloseTo(1.0, 8);
    expect(getZTopAt('tetrahedron', 1.8, 1.8)).toBe(0);
    expect(getYMaxAt('tetrahedron', 0.5, 0.7)).toBeCloseTo(1.2, 8);
  });

  test('parabolic dome bounds and slice area match quarter-disk pi*(H-z)/(4k)', () => {
    const expectedBaseR = Math.sqrt(DOME_H / DOME_K);
    expect(getSolidXMaxBase('dome')).toBeCloseTo(expectedBaseR, 8);
    expect(getXMaxAtZ('dome', 0)).toBeCloseTo(expectedBaseR, 8);
    expect(getXMaxAtZ('dome', DOME_H)).toBe(0);
    expect(getSliceArea('dome', 0)).toBeCloseTo((Math.PI * DOME_H) / (4 * DOME_K), 8);
    expect(getZTopAt('dome', 1.0, 1.0)).toBeCloseTo(DOME_H - DOME_K * 2, 8);
  });

  test('rectangular block has constant cross-sectional area S^2 = 4 and volume 8', () => {
    const summary = getSolidSummary('block', 'volume');
    expect(summary.volume).toBeCloseTo(BLOCK_S ** 3, 8);
    expect(getSliceArea('block', 0.5)).toBeCloseTo(4, 8);
    expect(getSliceArea('block', 1.9)).toBeCloseTo(4, 8);
    expect(getSliceArea('block', 2.5)).toBe(0);
  });

  test('upward-increasing density rho = 1 + 0.5z raises z-centroid and puts >50% mass above half-volume plane', () => {
    const presets = ['tetrahedron', 'dome', 'block'] as const;
    for (const preset of presets) {
      const volSummary = getSolidSummary(preset, 'volume');
      const massSummary = getSolidSummary(preset, 'mass');
      expect(massSummary.mass).toBeGreaterThan(volSummary.volume);
      expect(massSummary.zCentroidMass).toBeGreaterThan(volSummary.zCentroidVolume);
      expect(massSummary.massAboveHalfVol / massSummary.mass).toBeGreaterThan(0.5);
    }
    expect(densityFn(0, 'mass')).toBe(1);
    expect(densityFn(2, 'mass')).toBe(2);
  });

  test('slice outlines, wireframes, and surface quads generate finite geometry', () => {
    const cam = { yaw: 0.65, pitch: 0.45, scale: 68, cx: 400, cy: 310, distance: 18 };
    for (const preset of ['tetrahedron', 'dome', 'block'] as const) {
      const outline = sampleHorizontalSliceOutline(preset, 0.8);
      expect(outline.length).toBeGreaterThanOrEqual(3);
      expect(outline.every((p) => Math.abs(p.z - 0.8) < 1e-8)).toBe(true);

      const edges = buildSolidWireframeEdges(preset);
      expect(edges.length).toBeGreaterThanOrEqual(6);

      const quads = buildSolidShellQuads(preset, cam);
      expect(quads.length).toBeGreaterThan(0);
    }
  });
});

test('a projected stick stays inside the base and ends on the correct roof', () => {
  for (const id of ['tetrahedron', 'dome', 'block'] as const) {
    for (const [u, v] of [
      [-0.1, 0.2],
      [0.8, 0.35],
      [1, 3],
      [3, 0],
    ]) {
      const { x, y, top } = verticalStick(id, u, v);
      expect(y).toBeLessThanOrEqual(getYMaxAt(id, x, 0));
      expect(
        id === 'block' ? top : id === 'dome' ? top + DOME_K * (x * x + y * y) : x + y + top,
      ).toBeCloseTo(getSolidZMax(id), 10);
    }
  }
});
