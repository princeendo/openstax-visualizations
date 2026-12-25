import { describe, expect, test } from 'bun:test';
import {
  CURVATURE_PRESETS,
  CURVATURE_VIEWPORT,
  computeArcLength,
  measureTurn,
  evaluateCurvature,
  findNearestCurvatureT,
} from './math';

describe('curvature-osculating math', () => {
  test('parabola vertex has maximum curvature kappa = 1 and osculating circle centered at (0, -0.5)', () => {
    const vertex = evaluateCurvature('parabola', 0);
    const wing = evaluateCurvature('parabola', 2.0);

    expect(vertex.kappa).toBeCloseTo(1, 8);
    expect(vertex.radius).toBeCloseTo(1, 8);
    expect(vertex.center).not.toBeNull();
    expect(vertex.center!.x).toBeCloseTo(0, 8);
    expect(vertex.center!.y).toBeCloseTo(-0.5, 8);
    expect(wing.kappa).toBeLessThan(vertex.kappa);
    expect(wing.radius).toBeGreaterThan(vertex.radius);
  });

  test('sine wave inflection points flatten curvature to 0 and peaks have kappa = 1.6', () => {
    const inflection = evaluateCurvature('sine', 0);
    expect(inflection.kappa).toBeCloseTo(0, 8);
    expect(inflection.isInflection).toBe(true);
    expect(inflection.center).toBeNull();

    const peak = evaluateCurvature('sine', Math.PI / 2);
    expect(peak.kappa).toBeCloseTo(1.6, 8);
    expect(peak.radius).toBeCloseTo(1 / 1.6, 8);
    expect(peak.nx).toBeCloseTo(0, 8);
    expect(peak.ny).toBeCloseTo(-1, 8); // points inward (downward) at peak
  });

  test('ellipse curvature peaks at major-axis vertices and bottoms at minor-axis co-vertices', () => {
    const sharpEnd = evaluateCurvature('ellipse', 0); // (3.0, 0)
    const flatTop = evaluateCurvature('ellipse', Math.PI / 2); // (0, 1.4)

    expect(sharpEnd.kappa).toBeCloseTo((3.0 * 1.4) / 1.4 ** 3, 7);
    expect(flatTop.kappa).toBeCloseTo((3.0 * 1.4) / 3.0 ** 3, 7);
    expect(sharpEnd.kappa).toBeGreaterThan(flatTop.kappa);
  });

  test('circle has constant curvature 1/2.2, center at origin, and exact circumference arc length', () => {
    for (const t of [0, 0.9, 2.5, 4.7]) {
      const ev = evaluateCurvature('circle', t);
      expect(ev.kappa).toBeCloseTo(1 / 2.2, 8);
      expect(ev.radius).toBeCloseTo(2.2, 8);
      expect(ev.center!.x).toBeCloseTo(0, 8);
      expect(ev.center!.y).toBeCloseTo(0, 8);
      expect(ev.tx * ev.nx + ev.ty * ev.ny).toBeCloseTo(0, 8);
    }
    const circ = computeArcLength('circle', 0, 2 * Math.PI, 80);
    expect(circ).toBeCloseTo(2 * Math.PI * 2.2, 6);
  });

  test('viewport is isotropic for 800x550 SVG and nearest-parameter helper tracks points', () => {
    const xSpan = CURVATURE_VIEWPORT.xMax - CURVATURE_VIEWPORT.xMin;
    const ySpan = CURVATURE_VIEWPORT.yMax - CURVATURE_VIEWPORT.yMin;
    expect(800 / xSpan).toBeCloseTo(550 / ySpan, 6);

    const nearest = findNearestCurvatureT('circle', 0, 2.2, 0.2);
    expect(nearest).toBeCloseTo(Math.PI / 2, 2);

    for (const preset of CURVATURE_PRESETS) {
      const ev = evaluateCurvature(preset.id, preset.defaultT);
      expect(Number.isFinite(ev.arcLength)).toBe(true);
    }
  });
});

test('fixed distance crosses the circle seam at constant turn per unit length', () => {
  const t = 2 * Math.PI - 0.05;
  const m = measureTurn('circle', t, 0.8);
  expect(m.endT).toBeGreaterThan(2 * Math.PI);
  expect(m.rate).toBeCloseTo(1 / 2.2, 9);
});
test('equal arcs turn more at the sharp end and approach local curvature as they shrink', () => {
  const m = measureTurn('ellipse', 0, 0.8);
  expect(computeArcLength('ellipse', 0, m.endT)).toBeCloseTo(0.8, 9);
  expect(m.rate).toBeGreaterThan(measureTurn('ellipse', Math.PI / 2, 0.8).rate);
  expect(measureTurn('ellipse', 0, 0.001).rate).toBeCloseTo(3 / 1.4 ** 2, 5);
});
test('a large finite circle near an inflection can exceed the rendering limit', () => {
  const e = evaluateCurvature('sine', 0.01);
  expect(e.center).toBeNull();
  expect(e.isInflection).toBe(false);
  expect(Number.isFinite(e.radius)).toBe(true);
});
