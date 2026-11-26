import { describe, expect, test } from 'bun:test';
import {
  computeTangentSegment,
  evaluateImplicitF,
  evaluateImplicitPoint,
  findNearestT,
  foliumSliderToT,
  foliumTToSlider,
  getSpecialTangentPoints,
  sampleImplicitBranches,
  type ImplicitPresetId,
} from './math';

describe('implicit-curves math', () => {
  const presets: ImplicitPresetId[] = ['circle', 'ellipse', 'rotated-ellipse', 'folium'];

  test('every parameterized sample satisfies F(x, y) ≈ 0', () => {
    for (const preset of presets) {
      const branches = sampleImplicitBranches(preset, 120);
      expect(branches.length).toBeGreaterThan(0);
      for (const branch of branches) {
        for (const pt of branch) {
          const residual = evaluateImplicitF(preset, pt.x, pt.y);
          expect(Math.abs(residual)).toBeLessThan(1e-7);
        }
      }
    }
  });

  test('circle has vertical tangents at (±2, 0) and horizontal tangents at (0, ±2)', () => {
    const right = evaluateImplicitPoint('circle', 0);
    expect(right.x).toBeCloseTo(2, 6);
    expect(right.y).toBeCloseTo(0, 6);
    expect(right.isVertical).toBe(true);
    expect(right.dydx).toBeNull();

    const top = evaluateImplicitPoint('circle', Math.PI / 2);
    expect(top.x).toBeCloseTo(0, 6);
    expect(top.y).toBeCloseTo(2, 6);
    expect(top.isHorizontal).toBe(true);
    expect(top.dydx).toBeCloseTo(0, 6);
  });

  test('tilted ellipse x² - xy + y² = 3 matches dy/dx = (2x - y)/(x - 2y)', () => {
    const pt = evaluateImplicitPoint('rotated-ellipse', 1.1);
    expect(evaluateImplicitF('rotated-ellipse', pt.x, pt.y)).toBeCloseTo(0, 9);
    const expectedSlope = (2 * pt.x - pt.y) / (pt.x - 2 * pt.y);
    expect(pt.dydx).not.toBeNull();
    expect(pt.dydx as number).toBeCloseTo(expectedSlope, 8);

    // Special points on tilted ellipse
    const specials = getSpecialTangentPoints('rotated-ellipse');
    expect(specials.filter((s) => s.kind === 'horizontal')).toHaveLength(2);
    expect(specials.filter((s) => s.kind === 'vertical')).toHaveLength(2);
    for (const sp of specials) {
      const ev = evaluateImplicitPoint('rotated-ellipse', sp.t);
      if (sp.kind === 'horizontal') {
        expect(ev.isHorizontal).toBe(true);
      } else {
        expect(ev.isVertical).toBe(true);
      }
    }
  });

  test('folium of Descartes handles t = -1 asymptote safely and identifies loop tangents', () => {
    const asym = evaluateImplicitPoint('folium', -1);
    expect(Number.isNaN(asym.x)).toBe(true);
    expect(asym.isSingular).toBe(true);

    const origin = evaluateImplicitPoint('folium', 0);
    expect(origin.x).toBeCloseTo(0, 8);
    expect(origin.y).toBeCloseTo(0, 8);
    expect(origin.isSingular).toBe(true);

    // At t = 1, point is (1.5, 1.5) with slope dy/dx = -1
    const tip = evaluateImplicitPoint('folium', 1);
    expect(tip.x).toBeCloseTo(1.5, 8);
    expect(tip.y).toBeCloseTo(1.5, 8);
    expect(tip.dydx).toBeCloseTo(-1, 8);

    const specials = getSpecialTangentPoints('folium');
    expect(specials).toHaveLength(2);
    for (const sp of specials) {
      const ev = evaluateImplicitPoint('folium', sp.t);
      expect(evaluateImplicitF('folium', ev.x, ev.y)).toBeCloseTo(0, 8);
      if (sp.kind === 'horizontal') expect(ev.isHorizontal).toBe(true);
      if (sp.kind === 'vertical') expect(ev.isVertical).toBe(true);
    }
  });

  test('tangent segment is orthogonal to gradient (Fx, Fy) even at vertical tangents', () => {
    const vert = evaluateImplicitPoint('circle', 0);
    const seg = computeTangentSegment(vert, 2);
    expect(seg).not.toBeNull();
    if (seg) {
      expect(seg.x1).toBeCloseTo(2, 6);
      expect(seg.x2).toBeCloseTo(2, 6);
      expect(Math.abs(seg.y2 - seg.y1)).toBeCloseTo(4, 6);
    }

    const pt = evaluateImplicitPoint('ellipse', 0.7);
    const ellSeg = computeTangentSegment(pt, 1.5);
    expect(ellSeg).not.toBeNull();
    if (ellSeg) {
      const dx = ellSeg.x2 - ellSeg.x1;
      const dy = ellSeg.y2 - ellSeg.y1;
      const dot = pt.fx * dx + pt.fy * dy;
      expect(dot).toBeCloseTo(0, 8);
    }
  });

  test('findNearestT snaps accurately to curve points', () => {
    const branches = sampleImplicitBranches('ellipse', 200);
    // Point near (0, -2) -> t ≈ 3π/2
    const t = findNearestT('ellipse', 0.05, -2.5, branches);
    const snapped = evaluateImplicitPoint('ellipse', t);
    expect(snapped.x).toBeCloseTo(0, 1);
    expect(snapped.y).toBeCloseTo(-2, 1);
  });

  test('folium slider mapping avoids t = -1 and roundtrips cleanly', () => {
    for (let s = 0; s <= 1; s += 0.05) {
      const t = foliumSliderToT(s);
      expect(Math.abs(1 + t * t * t)).toBeGreaterThan(0.1);
      const back = foliumTToSlider(t);
      expect(back).toBeCloseTo(s, 5);
    }
  });
});
