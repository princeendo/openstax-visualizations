import { describe, expect, test } from 'bun:test';
import {
  build3DContourSegments,
  buildContourSvgPath,
  evaluateSurface,
  evaluateSurfaceGradient,
  extractContourSegments,
  levelSegments,
  getSurfacePreset,
  sampleHorizontalPlaneQuads,
  SURFACE_PRESETS,
} from './math';

describe('multivariable-surfaces-contours math', () => {
  test('all presets have valid c ranges and 9 contour levels', () => {
    expect(SURFACE_PRESETS.length).toBe(4);
    for (const preset of SURFACE_PRESETS) {
      expect(preset.cMin).toBeLessThan(preset.cMax);
      expect(preset.defaultC).toBeGreaterThanOrEqual(preset.cMin);
      expect(preset.defaultC).toBeLessThanOrEqual(preset.cMax);
      expect(preset.contourLevels.length).toBe(9);
      const val = evaluateSurface(preset.id, 0, 0);
      expect(Number.isFinite(val)).toBe(true);
    }
    expect(getSurfacePreset('bowl').id).toBe('bowl');
  });

  test('bowl contour at z = c lies on circle of radius sqrt(2c)', () => {
    const c = 1.28; // sqrt(2.56) = 1.6
    const segs = extractContourSegments(
      (x, y) => evaluateSurface('bowl', x, y),
      c,
      [-2.5, 2.5],
      [-2.5, 2.5],
      40,
    );
    expect(segs.length).toBeGreaterThan(20);
    for (const seg of segs) {
      const r1 = Math.hypot(seg.x1, seg.y1);
      const r2 = Math.hypot(seg.x2, seg.y2);
      expect(Math.abs(r1 - 1.6)).toBeLessThan(0.05);
      expect(Math.abs(r2 - 1.6)).toBeLessThan(0.05);
    }
  });

  test('saddle contour at c = 0 captures crossing lines y = ±x', () => {
    const segs = extractContourSegments(
      (x, y) => evaluateSurface('saddle', x, y),
      0,
      [-2.5, 2.5],
      [-2.5, 2.5],
      36,
    );
    expect(segs.length).toBeGreaterThan(30);
    for (const seg of segs) {
      const mx = 0.5 * (seg.x1 + seg.x2);
      const my = 0.5 * (seg.y1 + seg.y2);
      expect(Math.abs(Math.abs(mx) - Math.abs(my))).toBeLessThan(0.15);
    }
  });

  test('twin-peaks Gaussian has two high peaks and low boundary', () => {
    const peak1 = evaluateSurface('twin-peaks', 0.95, 0.45);
    const peak2 = evaluateSurface('twin-peaks', -0.95, -0.5);
    const edge = evaluateSurface('twin-peaks', 2.5, 2.5);
    expect(peak1).toBeGreaterThan(2.5);
    expect(peak2).toBeGreaterThan(1.8);
    expect(edge).toBeLessThan(0.1);

    const highSegs = extractContourSegments(
      (x, y) => evaluateSurface('twin-peaks', x, y),
      2.3,
      [-2.5, 2.5],
      [-2.5, 2.5],
      32,
    );
    expect(highSegs.length).toBeGreaterThan(4);
    for (const seg of highSegs) {
      expect(seg.x1).toBeGreaterThan(0);
    }
  });

  test('egg-crate sin(x)cos(y) achieves extrema ±1 at (±π/2, 0)', () => {
    expect(evaluateSurface('egg-crate', Math.PI / 2, 0)).toBeCloseTo(1, 6);
    expect(evaluateSurface('egg-crate', -Math.PI / 2, 0)).toBeCloseTo(-1, 6);
    const grad = evaluateSurfaceGradient('egg-crate', Math.PI / 2, 0);
    expect(grad.mag).toBeLessThan(1e-6);
  });

  test('3D contour lifting and horizontal plane quads produce valid SVG primitives', () => {
    const segs = extractContourSegments(
      (x, y) => evaluateSurface('bowl', x, y),
      1.0,
      [-2.5, 2.5],
      [-2.5, 2.5],
      20,
    );
    const camera = { yaw: 0.65, pitch: 0.45, scale: 42, cx: 245, cy: 300 };
    const path2d = buildContourSvgPath(
      segs,
      (x) => 500 + ((x + 2.5) / 5) * 280,
      (y) => 405 - ((y + 2.5) / 5) * 280,
    );
    const path3d = build3DContourSegments(segs, 1.0, camera);
    expect(path2d.startsWith('M ')).toBe(true);
    expect(path3d.startsWith('M ')).toBe(true);

    const planeQuads = sampleHorizontalPlaneQuads(1.0, [-2.5, 2.5], [-2.5, 2.5], 6, camera);
    expect(planeQuads.length).toBe(36);
    expect(planeQuads[0].zMid).toBe(1.0);
  });
});
test('both complete saddle diagonals have height zero, while separated levels miss the origin', () => {
  const lines = levelSegments('saddle', 0);
  expect(lines).toHaveLength(2);
  for (const { x1, y1, x2, y2 } of lines)
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      expect(evaluateSurface('saddle', x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)).toBeCloseTo(0, 12);
    }
  for (const h of [-1, 1])
    for (const p of levelSegments('saddle', h))
      expect(evaluateSurface('saddle', p.x1, p.y1)).toBeCloseTo(h, 2);
});
