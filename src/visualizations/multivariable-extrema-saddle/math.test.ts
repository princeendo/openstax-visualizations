import { describe, expect, test } from 'bun:test';
import { createPlotTransform } from '../shared/plot';
import {
  buildContourSvgPath,
  classifyHessian,
  computeContourSegments,
  computePrincipalDirections,
  evalPartialsAndHessian,
  evalSurface,
  getCriticalPoints,
  samplePrincipalRib,
} from './math';

describe('multivariable-extrema-saddle math', () => {
  test('classifyHessian handles local min, local max, saddle, and D = 0', () => {
    expect(classifyHessian(2, 1.5, 0).classification).toBe('local-min');
    expect(classifyHessian(-2, -1.5, 0).classification).toBe('local-max');
    expect(classifyHessian(1.5, -1.2, 0).classification).toBe('saddle');
    // Positive diagonal curvatures twisted into a saddle by cross-term b^2 > ac
    const twisted = classifyHessian(1, 1, 1.4);
    expect(twisted.D).toBeCloseTo(-0.96, 8);
    expect(twisted.classification).toBe('saddle');
    // Boundary D = 0
    const degenerate = classifyHessian(1, 1, 1);
    expect(degenerate.D).toBe(0);
    expect(degenerate.classification).toBe('inconclusive');
  });

  test('principal directions are orthonormal and eigenvalues satisfy k1 * k2 = D', () => {
    const quad = { a: 1.4, b: 0.9, c: 0.5 };
    const hess = evalPartialsAndHessian('quadratic', 0, 0, quad);
    const p = computePrincipalDirections(hess.fxx, hess.fyy, hess.fxy);

    const dotDirs = p.dir1[0] * p.dir2[0] + p.dir1[1] * p.dir2[1];
    expect(dotDirs).toBeCloseTo(0, 10);
    expect(Math.hypot(p.dir1[0], p.dir1[1])).toBeCloseTo(1, 10);
    expect(Math.hypot(p.dir2[0], p.dir2[1])).toBeCloseTo(1, 10);
    expect(p.k1 * p.k2).toBeCloseTo(hess.D, 8);
    expect(p.k1 + p.k2).toBeCloseTo(hess.fxx + hess.fyy, 8);
  });

  test('two-point preset finds exact saddle and local min critical points', () => {
    const cps = getCriticalPoints('two-point');
    expect(cps.length).toBe(2);

    const saddle = cps.find((c) => c.id === 'saddle');
    const min = cps.find((c) => c.id === 'min');
    expect(saddle).toBeDefined();
    expect(min).toBeDefined();

    if (!saddle || !min) return;

    const xCrit = Math.sqrt(0.85 / 0.84);
    expect(saddle.x).toBeCloseTo(-xCrit, 8);
    expect(saddle.y).toBeCloseTo(0.5, 8);
    expect(saddle.classification).toBe('saddle');
    expect(saddle.D).toBeLessThan(0);

    expect(min.x).toBeCloseTo(xCrit, 8);
    expect(min.y).toBeCloseTo(0.5, 8);
    expect(min.classification).toBe('local-min');
    expect(min.D).toBeGreaterThan(0);
    expect(min.fxx).toBeGreaterThan(0);

    // Gradient vanishes at both critical points
    const gSaddle = evalPartialsAndHessian('two-point', saddle.x, saddle.y);
    const gMin = evalPartialsAndHessian('two-point', min.x, min.y);
    expect(Math.hypot(gSaddle.fx, gSaddle.fy)).toBeLessThan(1e-9);
    expect(Math.hypot(gMin.fx, gMin.fy)).toBeLessThan(1e-9);
  });

  test('monkey-saddle preset evaluates to degenerate D = 0 at the origin', () => {
    const cps = getCriticalPoints('monkey-saddle');
    expect(cps.length).toBe(1);
    const origin = cps[0];
    expect(origin.x).toBe(0);
    expect(origin.y).toBe(0);
    expect(origin.fxx).toBe(0);
    expect(origin.fyy).toBe(0);
    expect(origin.fxy).toBe(0);
    expect(origin.D).toBe(0);
    expect(origin.classification).toBe('inconclusive');
    // Verify 3-fold saddle symmetry: f(r, 0) > 0 for r > 0, f(r cos 60, r sin 60) < 0
    expect(evalSurface('monkey-saddle', 1, 0)).toBeCloseTo(0.25, 8);
    expect(evalSurface('monkey-saddle', 0.5, Math.sqrt(3) / 2)).toBeCloseTo(-0.25, 8);
  });

  test('samplePrincipalRib traces surface along principal eigenvector and respects bounds', () => {
    const quad = { a: 1, b: 0.6, c: 1 };
    const [cp] = getCriticalPoints('quadratic', quad);
    const rib1 = samplePrincipalRib('quadratic', cp, cp.dir1, quad, 1.0, 20, 0.02);
    expect(rib1.length).toBe(21);
    const mid = rib1[10];
    expect(mid.x).toBeCloseTo(0, 8);
    expect(mid.y).toBeCloseTo(0, 8);
    expect(mid.z).toBeCloseTo(0.02, 8);

    // End of rib along k1 = 1.6 should have z = 0.5 * 1.6 * 1^2 + 0.02 = 0.82
    const end = rib1[20];
    expect(end.z).toBeCloseTo(0.5 * cp.k1 + 0.02, 6);
  });

  test('marching squares produces contour segments and valid SVG paths', () => {
    const segs = computeContourSegments(
      (x, y) => 0.5 * (x * x + y * y),
      [-2, 2],
      [-2, 2],
      0.5,
      24,
      24,
    );
    expect(segs.length).toBeGreaterThan(12);
    // Every midpoint on circle x^2 + y^2 = 1 should have radius close to 1
    for (const [p1] of segs) {
      expect(Math.hypot(p1.x, p1.y)).toBeCloseTo(1, 1);
    }

    const transform = createPlotTransform({ xMin: -2, xMax: 2, yMin: -2, yMax: 2 }, 265, 265);
    const path = buildContourSvgPath(segs, transform, 515, 120);
    expect(path.startsWith('M ')).toBe(true);
    expect(path.includes(' L ')).toBe(true);
  });
});

test('zero Hessians leave both the strict quartic minimum and the monkey saddle undecided', () => {
  for (const id of ['quartic', 'monkey-saddle'] as const) {
    const [p] = getCriticalPoints(id);
    expect([p.fxx, p.fxy, p.fyy, p.D]).toEqual([0, 0, 0, 0]);
    expect(p.classification).toBe('inconclusive');
  }
  for (const r of [0.001, 0.1, 1]) {
    expect(evalSurface('monkey-saddle', -r, 0)).toBeLessThan(0);
    expect(evalSurface('monkey-saddle', r, 0)).toBeGreaterThan(0);
    for (let i = 0; i < 36; i++)
      expect(evalSurface('quartic', r * Math.cos(i), r * Math.sin(i))).toBeGreaterThan(0);
  }
});
