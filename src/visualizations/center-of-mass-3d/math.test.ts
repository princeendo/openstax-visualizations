import { describe, expect, test } from 'bun:test';
import {
  SEMICIRCLE_R,
  layeredBox,
  computeLaminaProperties,
  evaluateDensity,
  getLaminaBoundaryPolygon,
  isInsideLamina,
  sampleLaminaDensityCells,
  type DensityParams,
} from './math';

const UNIFORM: DensityParams = {
  kx: 0,
  ky: 0,
  hotspot: { x: 1, y: 1, weight: 0 },
};

describe('center-of-mass-3d math', () => {
  test('uniform density locks center of mass onto exact geometric centroids', () => {
    const tri = computeLaminaProperties('triangle', UNIFORM);
    expect(tri.area).toBeCloseTo(4.5, 1);
    expect(tri.xBar).toBeCloseTo(tri.centroidX, 6);
    expect(tri.yBar).toBeCloseTo(tri.centroidY, 6);
    expect(tri.xBar).toBeCloseTo(1.0, 2);
    expect(tri.yBar).toBeCloseTo(1.0, 2);

    const semi = computeLaminaProperties('semicircle', UNIFORM);
    expect(semi.area).toBeCloseTo((Math.PI * SEMICIRCLE_R * SEMICIRCLE_R) / 2, 1);
    expect(semi.xBar).toBeCloseTo(0, 2);
    expect(semi.yBar).toBeCloseTo((4 * SEMICIRCLE_R) / (3 * Math.PI), 2);

    const lPlate = computeLaminaProperties('l-bracket', UNIFORM);
    expect(lPlate.area).toBeCloseTo(5.0, 1);
    expect(lPlate.xBar).toBeCloseTo(1.1, 2);
    expect(lPlate.yBar).toBeCloseTo(1.1, 2);
  });

  test('L-bracket concave shape puts center of mass in empty space outside the plate', () => {
    const lPlate = computeLaminaProperties('l-bracket', UNIFORM, 90);
    expect(isInsideLamina('l-bracket', lPlate.xBar, lPlate.yBar)).toBe(false);
    expect(lPlate.centerInsideLamina).toBe(false);
  });

  test('outward density tilt pulls (xBar, yBar) outward and increases I0', () => {
    const base = computeLaminaProperties('triangle', UNIFORM, 80);
    const tilted = computeLaminaProperties(
      'triangle',
      { kx: 0.7, ky: 0.6, hotspot: { x: 1, y: 1, weight: 0 } },
      80,
    );
    expect(tilted.xBar).toBeGreaterThan(base.xBar);
    expect(tilted.yBar).toBeGreaterThan(base.yBar);
    expect(tilted.i0).toBeGreaterThan(base.i0);
    expect(tilted.i0).toBeCloseTo(tilted.ix + tilted.iy, 8);
  });

  test('movable dense hotspot pulls center of mass toward hotspot location', () => {
    const leftHotspot = computeLaminaProperties(
      'semicircle',
      { kx: 0, ky: 0, hotspot: { x: -1.6, y: 0.5, weight: 3.0 } },
      70,
    );
    const rightHotspot = computeLaminaProperties(
      'semicircle',
      { kx: 0, ky: 0, hotspot: { x: 1.6, y: 0.5, weight: 3.0 } },
      70,
    );
    expect(leftHotspot.xBar).toBeLessThan(0);
    expect(rightHotspot.xBar).toBeGreaterThan(0);
  });

  test('density stays strictly positive and boundary/cell samplers return valid data', () => {
    expect(
      evaluateDensity(-2.2, 0, { kx: 0.8, ky: 0, hotspot: { x: 0, y: 0, weight: 0 } }),
    ).toBeGreaterThanOrEqual(0.08);
    const cells = sampleLaminaDensityCells('l-bracket', UNIFORM, 24);
    expect(cells.length).toBeGreaterThan(100);
    expect(getLaminaBoundaryPolygon('semicircle').length).toBeGreaterThan(20);
  });
});

test('translating the layer preserves vertical inertia while changing horizontal inertia', () => {
  const bottom = layeredBox(0.25),
    middle = layeredBox(1.5),
    top = layeredBox(2.75);
  expect(bottom.mass).toBe(20);
  expect(bottom.zBar).toBe(1);
  expect(middle.zBar).toBe(1.5);
  expect(top.zBar).toBe(2);
  expect(bottom.iz).toBeCloseTo(40 / 3, 9);
  expect(top.iz).toBe(bottom.iz);
  expect(bottom.ix).toBeCloseTo(130 / 3, 9);
  expect(top.ix - bottom.ix).toBeCloseTo(60, 9);
});
