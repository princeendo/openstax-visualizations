import { describe, expect, test } from 'bun:test';
import { createPlotTransform } from '../shared/plot';
import {
  DIR_DERIV_PRESETS,
  buildLocalContours,
  buildSurfaceAndSliceQuads,
  clipLineToDomain,
  evaluateDirectionalDerivative,
  sampleSliceCurve3D,
} from './math';

describe('directional-derivative-gradient math', () => {
  test('analytical partials match central differences for all 4 presets', () => {
    const h = 1e-5;
    for (const preset of DIR_DERIV_PRESETS) {
      for (const [x, y] of [
        [0.45, -0.35],
        [-0.7, 0.55],
        [0.8, 0.6],
      ]) {
        const numFx = (preset.fn(x + h, y) - preset.fn(x - h, y)) / (2 * h);
        const numFy = (preset.fn(x, y + h) - preset.fn(x, y - h)) / (2 * h);
        expect(preset.fx(x, y)).toBeCloseTo(numFx, 5);
        expect(preset.fy(x, y)).toBeCloseTo(numFy, 5);
      }
    }
  });

  test('directional derivative matches numerical slice slope and satisfies Cauchy-Schwarz bounds', () => {
    const h = 1e-5;
    for (const preset of DIR_DERIV_PRESETS) {
      const x0 = preset.defaultX0;
      const y0 = preset.defaultY0;
      const theta = 1.1;
      const ev = evaluateDirectionalDerivative(preset.id, x0, y0, theta);

      const numDuf =
        (preset.fn(x0 + h * Math.cos(theta), y0 + h * Math.sin(theta)) -
          preset.fn(x0 - h * Math.cos(theta), y0 - h * Math.sin(theta))) /
        (2 * h);
      expect(ev.directionalDeriv).toBeCloseTo(numDuf, 5);
      expect(Math.abs(ev.directionalDeriv)).toBeLessThanOrEqual(ev.gradNorm + 1e-9);
    }
  });

  test('aligning u with grad f maximizes D_u f = |grad f|, perp gives 0, opposite gives -|grad f|', () => {
    const base = evaluateDirectionalDerivative('gaussian-hill', 0.85, 0.55, 0);
    const aligned = evaluateDirectionalDerivative(
      'gaussian-hill',
      0.85,
      0.55,
      base.gradAngle,
    );
    expect(aligned.directionalDeriv).toBeCloseTo(aligned.gradNorm, 10);
    expect(aligned.cosDiff).toBeCloseTo(1, 10);

    const perp = evaluateDirectionalDerivative(
      'gaussian-hill',
      0.85,
      0.55,
      base.gradAngle + Math.PI / 2,
    );
    expect(perp.directionalDeriv).toBeCloseTo(0, 10);

    const opposite = evaluateDirectionalDerivative(
      'gaussian-hill',
      0.85,
      0.55,
      base.gradAngle + Math.PI,
    );
    expect(opposite.directionalDeriv).toBeCloseTo(-opposite.gradNorm, 10);
  });

  test('clipLineToDomain and sampleSliceCurve3D stay inside domain and match f(x, y)', () => {
    const [sMin, sMax] = clipLineToDomain(0.5, 0.5, Math.SQRT1_2, Math.SQRT1_2, 2.2);
    expect(sMax).toBeGreaterThan(sMin);
    expect(0.5 + sMax * Math.SQRT1_2).toBeCloseTo(2.2, 6);

    const curve = sampleSliceCurve3D('tilted-bowl', 0.6, -0.5, 0.8, 30);
    expect(curve.length).toBe(31);
    const preset = DIR_DERIV_PRESETS[1];
    for (const pt of curve) {
      expect(Math.abs(pt.x)).toBeLessThanOrEqual(2.2 + 1e-6);
      expect(Math.abs(pt.y)).toBeLessThanOrEqual(2.2 + 1e-6);
      expect(pt.z).toBeCloseTo(preset.fn(pt.x, pt.y), 10);
    }
  });

  test('3D surface+slice quads sort by depth and 2D local contours generate valid paths', () => {
    const quads = buildSurfaceAndSliceQuads('saddle-pass', 0.8, 0.6, 0.4, {
      yaw: 0.7,
      pitch: 0.45,
      scale: 66,
      cx: 250,
      cy: 285,
    });
    expect(quads.some((q) => q.kind === 'surface')).toBe(true);
    expect(quads.some((q) => q.kind === 'slice')).toBe(true);
    for (let i = 1; i < quads.length; i += 1) {
      expect(quads[i].depth).toBeGreaterThanOrEqual(quads[i - 1].depth);
    }

    const bounds = { xMin: -0.8, xMax: 2.4, yMin: -1.0, yMax: 2.2 };
    const transform = createPlotTransform(bounds, 280, 280);
    const contours = buildLocalContours(
      DIR_DERIV_PRESETS[2].fn,
      [0.7, 1.1, 1.5],
      bounds,
      transform,
      28,
    );
    expect(contours.length).toBe(3);
    expect(contours.every((c) => c.path.length > 0)).toBe(true);
  });
});
