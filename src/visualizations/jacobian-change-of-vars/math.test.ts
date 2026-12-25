import { describe, expect, test } from 'bun:test';
import {
  evaluateJacobian,
  evaluateProbeCell,
  evaluateTransform,
  sampleMappedGridLines,
} from './math';

describe('jacobian-change-of-vars math', () => {
  test('linear map has uniform Jacobian everywhere and collapses when columns align', () => {
    const p = { preset: 'linear' as const, a: 1.2, b: 0.9 };
    const j1 = evaluateJacobian(-0.5, 0.2, p);
    const j2 = evaluateJacobian(1.3, 1.4, p);
    expect(j1.det).toBeCloseTo(1.2 * 0.9 - 0.18, 8);
    expect(j2.det).toBeCloseTo(j1.det, 8);

    const cell = evaluateProbeCell(0.2, 0.3, 0.4, 0.4, p);
    expect(cell.warpedArea).toBeCloseTo(cell.parallelogramArea, 6);

    const singular = evaluateJacobian(0.4, 0.8, {
      preset: 'linear',
      a: 0.6,
      b: 0.3,
    });
    expect(singular.absDet).toBeCloseTo(0, 8);
  });

  test('polar transformation reproduces det J = r and warped area converges to r du dv', () => {
    const p = { preset: 'polar' as const, a: 1, b: 1 };
    const jInner = evaluateJacobian(0.6, 1.1, p);
    const jOuter = evaluateJacobian(2.0, 2.2, p);
    expect(jInner.det).toBeCloseTo(0.6, 8);
    expect(jOuter.det).toBeCloseTo(2.0, 8);

    const pt = evaluateTransform(2.0, Math.PI / 3, p);
    expect(pt.x).toBeCloseTo(1.0, 8);
    expect(pt.y).toBeCloseTo(Math.sqrt(3), 8);

    const smallCell = evaluateProbeCell(1.5, 0.9, 0.12, 0.12, p);
    const relErr =
      Math.abs(smallCell.warpedArea - smallCell.parallelogramArea) / smallCell.warpedArea;
    expect(relErr).toBeLessThan(0.08);
  });

  test('parabolic map Jacobian equals 0.49*(u^2 + v^2) and vanishes at origin', () => {
    const p = { preset: 'parabolic' as const, a: 1, b: 1 };
    expect(evaluateJacobian(0, 0, p).absDet).toBeCloseTo(0, 8);
    expect(evaluateJacobian(1, 1, p).det).toBeCloseTo(0.98, 8);
    expect(evaluateJacobian(1.2, -0.5, p).det).toBeCloseTo(0.49 * (1.44 + 0.25), 8);
  });

  test('mapped grid line sampler builds curves for all presets', () => {
    for (const preset of ['linear', 'polar', 'parabolic'] as const) {
      const { uConstCurves, vConstCurves } = sampleMappedGridLines({
        preset,
        a: 1.1,
        b: 0.9,
      });
      expect(uConstCurves.length).toBeGreaterThan(3);
      expect(vConstCurves.length).toBeGreaterThan(3);
      for (const curve of [...uConstCurves, ...vConstCurves]) {
        expect(curve.every((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y))).toBe(true);
      }
    }
  });
});

test('ordered corners reverse while equal absolute determinants give equal areas', () => {
  for (const [a, b, det] of [
    [0.2, 0.2, -0.14],
    [0.6, 0.3, 0],
    [0.8, 0.4, 0.14],
  ]) {
    const c = evaluateProbeCell(0.1, 0.2, 0.5, 0.5, { preset: 'linear', a, b });
    const [p, q, r] = c.imageCorners;
    expect((q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y)).toBeCloseTo(det * 0.25, 10);
    expect(c.warpedArea).toBeCloseTo(Math.abs(det) * 0.25, 10);
  }
});
test('a vanishing derivative at one corner can still give a positive finite image', () => {
  const c = evaluateProbeCell(0, 0, 0.5, 0.5, { preset: 'parabolic', a: 1, b: 1 });
  expect(c.parallelogramArea).toBe(0);
  expect(c.warpedArea).toBeCloseTo(0.49 / 24, 10);
});
