import { describe, expect, test } from 'bun:test';
import {
  LINEAR_APPROX_PRESETS,
  ZOOM_MAX,
  ZOOM_MIN,
  clampLinearApproxInputs,
  computeLinearApproxViewport,
  evaluateLinearApprox,
  sampleLinearApproxCurve,
} from './math';

describe('linear-approximation math', () => {
  test('estimates sqrt(4.2) accurately near a = 4', () => {
    const ev = evaluateLinearApprox('sqrt', 4.0, 0.2);
    expect(ev.fa).toBeCloseTo(2.0, 10);
    expect(ev.slope).toBeCloseTo(0.25, 10);
    expect(ev.dy).toBeCloseTo(0.05, 10);
    expect(ev.lx).toBeCloseTo(2.05, 10);
    expect(ev.fx).toBeCloseTo(Math.sqrt(4.2), 10);
    expect(ev.error).toBeCloseTo(Math.abs(Math.sqrt(4.2) - 2.05), 10);
    expect(ev.error).toBeLessThan(0.0007);
  });

  test('halving dx reduces linearization error by ~4x and E/dx^2 approaches |f"(a)|/2', () => {
    const ev1 = evaluateLinearApprox('sine', 0.8, 0.2);
    const ev2 = evaluateLinearApprox('sine', 0.8, 0.1);
    const ratio = ev1.error / ev2.error;
    expect(ratio).toBeGreaterThan(3.7);
    expect(ratio).toBeLessThan(4.3);

    const tiny = evaluateLinearApprox('cubic', 1.0, 0.01);
    // f"(1) = 1.5 => |f"(1)|/2 = 0.75
    expect(tiny.errorRatio).toBeCloseTo(0.75, 2);
  });

  test('error vanishes at dx = 0 and fallback errorRatio matches |f"(a)|/2', () => {
    const ev = evaluateLinearApprox('exp', 0.6, 0);
    expect(ev.dy).toBe(0);
    expect(ev.deltaY).toBe(0);
    expect(ev.error).toBe(0);
    expect(ev.errorRatio).toBeCloseTo(ev.quadraticLimitRatio, 10);
  });

  test('guards sqrt domain so a + dx never crosses x <= 0', () => {
    const clamped = clampLinearApproxInputs('sqrt', 0.5, -2.0);
    expect(clamped.a + clamped.dx).toBeGreaterThan(0);

    const bounds = computeLinearApproxViewport(0.5, Math.sqrt(0.5), 1);
    const pts = sampleLinearApproxCurve('sqrt', bounds, 80);
    const negativePts = pts.filter((p) => p.x < 0.04);
    expect(negativePts.length).toBeGreaterThan(0);
    for (const p of negativePts) {
      expect(Number.isNaN(p.y)).toBe(true);
    }
  });

  test('viewport centers on (a, f(a)) and scales inversely with zoom while preserving 16:11 aspect', () => {
    const v1 = computeLinearApproxViewport(4, 2, 1);
    const v10 = computeLinearApproxViewport(4, 2, 10);

    expect((v1.xMin + v1.xMax) / 2).toBeCloseTo(4, 10);
    expect((v1.yMin + v1.yMax) / 2).toBeCloseTo(2, 10);
    expect((v10.xMax - v10.xMin) * 10).toBeCloseTo(v1.xMax - v1.xMin, 10);
    expect((v10.xMax - v10.xMin) / (v10.yMax - v10.yMin)).toBeCloseTo(16 / 11, 10);

    const clampedMin = computeLinearApproxViewport(0, 0, 0.1);
    const clampedMax = computeLinearApproxViewport(0, 0, 100);
    expect(clampedMin.xMax - clampedMin.xMin).toBeCloseTo(
      computeLinearApproxViewport(0, 0, ZOOM_MIN).xMax -
        computeLinearApproxViewport(0, 0, ZOOM_MIN).xMin,
      10,
    );
    expect(clampedMax.xMax - clampedMax.xMin).toBeCloseTo(
      computeLinearApproxViewport(0, 0, ZOOM_MAX).xMax -
        computeLinearApproxViewport(0, 0, ZOOM_MAX).xMin,
      10,
    );
  });

  test('all presets satisfy numerical derivative agreement', () => {
    const eps = 1e-6;
    for (const preset of LINEAR_APPROX_PRESETS) {
      const a = preset.defaultA;
      const numericSlope = (preset.fn(a + eps) - preset.fn(a - eps)) / (2 * eps);
      expect(preset.dfn(a)).toBeCloseTo(numericSlope, 5);
    }
  });
});
