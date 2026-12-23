import { describe, expect, test } from 'bun:test';
import { findNearestT, findOtherVisits, getCurve, sampleCurve, snapToCrossing, wavesTex } from './math';

const WAVES = { speed: 2, shift: 0 };
const { PI } = Math;

describe('parametric-curves math', () => {
  test('the speeding-up curve is still the unit circle, traced once', () => {
    const pace = getCurve('pace', WAVES);
    for (const p of sampleCurve(pace, 50)) expect(Math.hypot(p.x, p.y)).toBeCloseTo(1, 12);
    expect(pace.at(PI).x).toBeCloseTo(0, 12);
    expect(pace.at(pace.tMax).x).toBeCloseTo(1, 12);
  });

  test('waves in step collapse to y = x', () => {
    for (const p of sampleCurve(getCurve('waves', { speed: 1, shift: PI / 2 }), 50)) expect(p.y).toBeCloseTo(p.x, 12);
  });

  test('every curve stays inside its square plane', () => {
    for (const id of ['circle', 'pace', 'waves', 'wheel', 'graph', 'loop'] as const) {
      const curve = getCurve(id, WAVES);
      for (const p of sampleCurve(curve)) {
        expect(Math.abs(p.x - curve.center.x)).toBeLessThan(curve.half);
        expect(Math.abs(p.y - curve.center.y)).toBeLessThan(curve.half);
      }
    }
  });

  test('dragging near the crossing stays on the current branch', () => {
    const loop = getCurve('loop', WAVES);
    for (const c of loop.crossings) expect(findNearestT(loop, { x: 0.4, y: 0 }, 0.96 * c)).toBeCloseTo(c, 1);
  });

  test('other visits: found at crossings and retraced points, not at cusps or a closed end', () => {
    const only = (visits: number[]) => {
      expect(visits).toHaveLength(1);
      return visits[0];
    };
    const loop = getCurve('loop', WAVES);
    expect(only(findOtherVisits(loop, Math.sqrt(2.2)))).toBeCloseTo(-Math.sqrt(2.2), 5);
    expect(findOtherVisits(loop, 0.5)).toEqual([]);
    expect(only(findOtherVisits(getCurve('waves', WAVES), PI / 2))).toBeCloseTo(1.5 * PI, 5);
    expect(only(findOtherVisits(getCurve('waves', { speed: 1, shift: PI / 2 }), 1))).toBeCloseTo(2 * PI - 1, 5);
    for (const d of [0, 0.1, 0.3, 0.5]) expect(findOtherVisits(getCurve('wheel', WAVES), 2 * PI + d)).toEqual([]);
    expect(findOtherVisits(getCurve('circle', WAVES), 0)).toEqual([]);
  });

  test('a thin ellipse never meets itself', () => {
    for (const n of [11, 13]) {
      const ellipse = getCurve('waves', { speed: 1, shift: (n * PI) / 24 });
      for (const p of sampleCurve(ellipse, 240)) expect(findOtherVisits(ellipse, p.t)).toEqual([]);
    }
  });

  test('every listed crossing is a real one, and nearby times snap onto it', () => {
    const curves = [getCurve('loop', WAVES)];
    for (const speed of [1, 2, 3]) {
      for (let n = 0; n <= 24; n++) curves.push(getCurve('waves', { speed, shift: (n * PI) / 24 }));
    }
    for (const curve of curves) {
      for (const c of curve.crossings) {
        expect(findOtherVisits(curve, c).length).toBeGreaterThan(0);
        expect(snapToCrossing(curve, c + 0.03, 0.02)).toBe(c);
      }
    }
    expect(snapToCrossing(curves[0], 0.8, 0.02)).toBe(0.8);
  });

  test('the equation shows the actual shift', () => {
    expect(wavesTex({ speed: 2, shift: 0 })).toBe('\\sin 2t');
    expect(wavesTex({ speed: 1, shift: PI / 2 })).toBe('\\sin\\left(t + \\tfrac{\\pi}{2}\\right) = \\cos t');
    expect(wavesTex({ speed: 3, shift: (11 * PI) / 24 })).toBe('\\sin\\left(3t + \\tfrac{11\\pi}{24}\\right)');
    expect(wavesTex({ speed: 1, shift: PI })).toBe('\\sin\\left(t + \\pi\\right)');
  });
});
