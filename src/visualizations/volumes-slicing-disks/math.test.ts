import { describe, expect, test } from 'bun:test';
import {
  buildCylinderRimPath,
  buildProjectedAnnulusPath,
  buildProjectedCirclePath,
  computeCumulativeVolume,
  computeExactVolume,
  evaluateSlice,
  getProjectionConfig,
  project3D,
} from './math';

describe('volumes-slicing-disks math', () => {
  test('evaluateSlice computes disk, washer, and square cross-sections accurately', () => {
    const disk = evaluateSlice('disk-paraboloid', 1.8);
    expect(disk.shape).toBe('disk');
    expect(disk.outerRadius).toBeCloseTo(Math.sqrt(2), 6);
    expect(disk.innerRadius).toBe(0);
    expect(disk.area).toBeCloseTo(2 * Math.PI, 6);

    const washer = evaluateSlice('washer-lens', 2.0);
    expect(washer.shape).toBe('washer');
    expect(washer.outerRadius).toBeCloseTo(1.6, 6);
    expect(washer.innerRadius).toBeCloseTo(1.1, 6);
    expect(washer.area).toBeCloseTo(Math.PI * (1.6 * 1.6 - 1.1 * 1.1), 6);

    const sq = evaluateSlice('square-slices', 0);
    expect(sq.shape).toBe('square');
    expect(sq.sideLength).toBeCloseTo(4, 6);
    expect(sq.area).toBeCloseTo(16, 6);

    const sqEdge = evaluateSlice('square-slices', 2);
    expect(sqEdge.sideLength).toBeCloseTo(0, 6);
    expect(sqEdge.area).toBeCloseTo(0, 6);
  });

  test('cumulative volume at xMax matches exact analytical solid volume for all presets', () => {
    expect(computeCumulativeVolume('disk-paraboloid', 3)).toBeCloseTo(
      computeExactVolume('disk-paraboloid'),
      5,
    );
    expect(computeCumulativeVolume('washer-lens', 3)).toBeCloseTo(
      computeExactVolume('washer-lens'),
      5,
    );
    expect(computeCumulativeVolume('square-slices', 2)).toBeCloseTo(
      computeExactVolume('square-slices'),
      5,
    );

    expect(computeExactVolume('disk-paraboloid')).toBeCloseTo(5.1 * Math.PI, 6);
    expect(computeExactVolume('washer-lens')).toBeCloseTo(4.89 * Math.PI, 6);
    expect(computeExactVolume('square-slices')).toBeCloseTo(128 / 3, 6);
  });

  test('cumulative volume is monotonically non-decreasing across domain', () => {
    const v0 = computeCumulativeVolume('disk-paraboloid', 0);
    const v1 = computeCumulativeVolume('disk-paraboloid', 1.5);
    const v2 = computeCumulativeVolume('disk-paraboloid', 3);
    expect(v0).toBe(0);
    expect(v1).toBeGreaterThan(v0);
    expect(v2).toBeGreaterThan(v1);
  });

  test('3D projection and path builders produce valid non-empty SVG path strings', () => {
    const cfg = getProjectionConfig('washer-lens');
    const origin = project3D(0, 0, 0, cfg);
    expect(origin.sx).toBeCloseTo(cfg.originX, 6);
    expect(origin.sy).toBeCloseTo(cfg.originY, 6);

    const circlePath = buildProjectedCirclePath(1.5, 1.6, cfg, 24);
    expect(circlePath.startsWith('M ')).toBe(true);
    expect(circlePath.endsWith(' Z')).toBe(true);

    const annulusPath = buildProjectedAnnulusPath(1.5, 1.6, 0.9, cfg, 24);
    expect(annulusPath.split('M ').length - 1).toBe(2);

    const rimPath = buildCylinderRimPath(1.4, 1.6, 1.6, cfg, 12);
    expect(rimPath.startsWith('M ')).toBe(true);
    expect(rimPath.endsWith(' Z')).toBe(true);
  });
});
