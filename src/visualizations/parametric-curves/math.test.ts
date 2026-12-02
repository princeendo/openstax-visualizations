import { describe, expect, test } from 'bun:test';
import {
  CUBIC_LOOP_CROSSING_T,
  CUBIC_LOOP_CROSSING_X,
  MAIN_PLOT_HEIGHT,
  MAIN_PLOT_WIDTH,
  PARAMETRIC_PRESETS,
  evaluateParametricPoint,
  findNearestParametricT,
  parseLissajousRatio,
  sampleParametricTrajectory,
} from './math';

const DEFAULT_PARAMS = { ratio: '2:3' as const, delta: Math.PI / 4 };

describe('parametric-curves math', () => {
  test('cycloid hits ground cusps at t = 0, 2pi, 4pi and peaks of height 2 at odd multiples of pi', () => {
    for (const k of [0, 2, 4]) {
      const pt = evaluateParametricPoint('cycloid', k * Math.PI, DEFAULT_PARAMS);
      expect(pt.x).toBeCloseTo(k * Math.PI, 12);
      expect(pt.y).toBeCloseTo(0, 12);
    }
    for (const k of [1, 3]) {
      const pt = evaluateParametricPoint('cycloid', k * Math.PI, DEFAULT_PARAMS);
      expect(pt.y).toBeCloseTo(2, 12);
    }
  });

  test('cubic loop crosses itself at (0.4, 0) at two distinct times t = +-sqrt(2.2)', () => {
    const pMinus = evaluateParametricPoint('loop-cubic', -CUBIC_LOOP_CROSSING_T, DEFAULT_PARAMS);
    const pPlus = evaluateParametricPoint('loop-cubic', CUBIC_LOOP_CROSSING_T, DEFAULT_PARAMS);

    expect(pMinus.x).toBeCloseTo(CUBIC_LOOP_CROSSING_X, 12);
    expect(pMinus.y).toBeCloseTo(0, 12);
    expect(pPlus.x).toBeCloseTo(CUBIC_LOOP_CROSSING_X, 12);
    expect(pPlus.y).toBeCloseTo(0, 12);
  });

  test('ellipse satisfies (x/2.8)^2 + (y/1.8)^2 = 1 for all sampled points', () => {
    const pts = sampleParametricTrajectory('ellipse', 0, 2 * Math.PI, DEFAULT_PARAMS, 60);
    for (const pt of pts) {
      const val = (pt.x / 2.8) ** 2 + (pt.y / 1.8) ** 2;
      expect(val).toBeCloseTo(1, 12);
    }
  });

  test('Lissajous ratios are parsed accurately and trajectory is periodic on [0, 2pi]', () => {
    expect(parseLissajousRatio('2:3')).toEqual({ a: 2, b: 3 });
    expect(parseLissajousRatio('3:4')).toEqual({ a: 3, b: 4 });
    expect(parseLissajousRatio('1:2')).toEqual({ a: 1, b: 2 });

    const p0 = evaluateParametricPoint('lissajous', 0, DEFAULT_PARAMS);
    const p2pi = evaluateParametricPoint('lissajous', 2 * Math.PI, DEFAULT_PARAMS);
    expect(p2pi.x).toBeCloseTo(p0.x, 12);
    expect(p2pi.y).toBeCloseTo(p0.y, 12);
  });

  test('findNearestParametricT preserves branch continuity near self-intersection', () => {
    const nearMinus = findNearestParametricT(
      'loop-cubic',
      CUBIC_LOOP_CROSSING_X,
      0,
      -CUBIC_LOOP_CROSSING_T + 0.05,
      DEFAULT_PARAMS,
    );
    expect(nearMinus).toBeLessThan(0);
    expect(nearMinus).toBeCloseTo(-CUBIC_LOOP_CROSSING_T, 1);

    const nearPlus = findNearestParametricT(
      'loop-cubic',
      CUBIC_LOOP_CROSSING_X,
      0,
      CUBIC_LOOP_CROSSING_T - 0.05,
      DEFAULT_PARAMS,
    );
    expect(nearPlus).toBeGreaterThan(0);
    expect(nearPlus).toBeCloseTo(CUBIC_LOOP_CROSSING_T, 1);
  });

  test('all preset viewports preserve 1:1 geometric aspect ratio for the main plane', () => {
    const targetAspect = MAIN_PLOT_WIDTH / MAIN_PLOT_HEIGHT;
    for (const p of PARAMETRIC_PRESETS) {
      const vp = p.viewport;
      const aspect = (vp.xMax - vp.xMin) / (vp.yMax - vp.yMin);
      expect(aspect).toBeCloseTo(targetAspect, 6);
    }
  });
});
