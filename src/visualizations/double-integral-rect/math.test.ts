import { describe, expect, test } from 'bun:test';
import {
  computeRectRiemann,
  evaluateRectSurface,
  exactRectIntegral,
  exactXSliceIntegral,
  exactYSliceIntegral,
  projectRiemannPillars,
  RECT_DOMAIN_MAX,
  RECT_DOMAIN_MIN,
  RECT_PRESETS,
} from './math';

describe('double-integral-rect math', () => {
  test('exact integrals match high-resolution Riemann sums across all presets', () => {
    for (const preset of RECT_PRESETS) {
      const fine = computeRectRiemann(preset.id, 80, 80, 'midpoint');
      const exact = exactRectIntegral(preset.id);
      expect(Math.abs(fine.riemannSum - exact)).toBeLessThan(0.01);
      expect(fine.absError).toBeLessThan(0.01);
    }
  });

  test('Fubini iterated sums (x-first vs y-first) are identical for any m x n', () => {
    for (const preset of RECT_PRESETS) {
      for (const rule of ['midpoint', 'lower-left'] as const) {
        const res = computeRectRiemann(preset.id, 5, 7, rule);
        expect(res.pillars).toHaveLength(35);
        expect(res.xIteratedSum).toBeCloseTo(res.riemannSum, 12);
        expect(res.yIteratedSum).toBeCloseTo(res.riemannSum, 12);
        expect(res.xIteratedSum).toBeCloseTo(res.yIteratedSum, 12);
      }
    }
  });

  test('Midpoint rule is exact on linear tilted plane regardless of grid resolution', () => {
    const exact = exactRectIntegral('tilted-plane');
    expect(exact).toBeCloseTo(10.8, 10);

    const coarse = computeRectRiemann('tilted-plane', 2, 2, 'midpoint');
    expect(coarse.absError).toBeLessThan(1e-12);

    const lowerLeft = computeRectRiemann('tilted-plane', 2, 2, 'lower-left');
    expect(lowerLeft.absError).toBeGreaterThan(1.0);
  });

  test('Refining grid from 2x2 to 8x8 monotonically reduces error on Paraboloid Dome', () => {
    const r2 = computeRectRiemann('paraboloid-dome', 2, 2, 'midpoint');
    const r4 = computeRectRiemann('paraboloid-dome', 4, 4, 'midpoint');
    const r8 = computeRectRiemann('paraboloid-dome', 8, 8, 'midpoint');

    expect(r2.exactIntegral).toBeCloseTo(16.875, 10);
    expect(r4.absError).toBeLessThan(r2.absError);
    expect(r8.absError).toBeLessThan(r4.absError);
    expect(r8.absError).toBeLessThan(0.08);
  });

  test('Wavy roof slice integrals match symmetry properties', () => {
    // sin(x) is odd on [-1.5, 1.5], so every y-slice integrates to 1.6 * 3 = 4.8
    expect(exactYSliceIntegral('wavy-roof', 0.4)).toBeCloseTo(4.8, 10);
    expect(exactYSliceIntegral('wavy-roof', -1.1)).toBeCloseTo(4.8, 10);

    // At x = 0, sin(0) = 0 so x-slice also equals 4.8, while at x = 1 it exceeds 4.8
    expect(exactXSliceIntegral('wavy-roof', 0)).toBeCloseTo(4.8, 10);
    expect(exactXSliceIntegral('wavy-roof', 1.0)).toBeGreaterThan(4.8);
  });

  test('Surface stays positive across [-1.5, 1.5]^2 for all presets', () => {
    for (const preset of RECT_PRESETS) {
      for (let x = RECT_DOMAIN_MIN; x <= RECT_DOMAIN_MAX; x += 0.5) {
        for (let y = RECT_DOMAIN_MIN; y <= RECT_DOMAIN_MAX; y += 0.5) {
          expect(evaluateRectSurface(preset.id, x, y)).toBeGreaterThan(0);
        }
      }
    }
  });

  test('projectRiemannPillars sorts back-to-front and includes 3 visible faces from standard angle', () => {
    const summary = computeRectRiemann('paraboloid-dome', 3, 3, 'midpoint');
    const camera = { yaw: 0.65, pitch: 0.45, scale: 72, cx: 400, cy: 330, distance: 18 };
    const projected = projectRiemannPillars(summary.pillars, camera);

    expect(projected).toHaveLength(9);
    for (let k = 1; k < projected.length; k += 1) {
      expect(projected[k].depth).toBeGreaterThanOrEqual(projected[k - 1].depth);
    }
    for (const item of projected) {
      expect(item.faces.length).toBe(3);
      expect(item.faces.some((f) => f.kind === 'top')).toBe(true);
    }
  });
});

import { planeWedge } from './math';
test('tilted plane wedges balance locally even on rectangular cells', () => {
  for (const rule of ['midpoint', 'lower-left'] as const) {
    for (const p of computeRectRiemann('tilted-plane', 3, 7, rule).pillars) {
      const under = planeWedge(p, 1).volume,
        over = planeWedge(p, -1).volume;
      expect(under).toBeGreaterThan(0);
      expect(over).toBeCloseTo(rule === 'midpoint' ? under : 0, 12);
      expect(p.volume + under - over).toBeCloseTo(
        exactRectIntegral('tilted-plane', p.x0, p.x1, p.y0, p.y1),
        12,
      );
    }
  }
});
