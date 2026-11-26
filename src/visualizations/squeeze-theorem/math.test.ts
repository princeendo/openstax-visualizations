import { describe, expect, test } from 'bun:test';
import {
  computeSqueezeViewport,
  evaluateSqueeze,
  sampleSqueezePoints,
} from './math';

describe('squeeze-theorem math', () => {
  test('sandwich inequality g(x) <= f(x) <= h(x) holds across all presets', () => {
    const xs = [-1.2, -0.5, -0.07, -0.002, 0.002, 0.07, 0.5, 1.2];
    const presets = ['quadratic-squeeze', 'linear-squeeze', 'unsqueezed'] as const;

    for (const preset of presets) {
      for (const x of xs) {
        const ev = evaluateSqueeze(preset, x);
        expect(ev.f).not.toBeNull();
        expect(ev.sandwiched).toBe(true);
        expect(ev.g).toBeLessThanOrEqual(ev.f! + 1e-12);
        expect(ev.f!).toBeLessThanOrEqual(ev.h + 1e-12);
      }
    }
  });

  test('envelopes pinch together at x = 0 for squeezed presets but not for unsqueezed', () => {
    const quad0 = evaluateSqueeze('quadratic-squeeze', 0);
    expect(quad0.g).toBe(0);
    expect(quad0.h).toBe(0);
    expect(quad0.f).toBeNull();

    const lin0 = evaluateSqueeze('linear-squeeze', 0);
    expect(lin0.g).toBe(0);
    expect(lin0.h).toBe(0);

    const unsq0 = evaluateSqueeze('unsqueezed', 0);
    expect(unsq0.g).toBe(-1);
    expect(unsq0.h).toBe(1);
    expect(unsq0.h - unsq0.g).toBe(2);
  });

  test('viewport stays centered on (0, 0) and scales inversely with zoom', () => {
    const v1 = computeSqueezeViewport('quadratic-squeeze', 1);
    const v15 = computeSqueezeViewport('quadratic-squeeze', 15);
    expect(v1.xMin + v1.xMax).toBeCloseTo(0, 10);
    expect(v1.yMin + v1.yMax).toBeCloseTo(0, 10);
    expect(v15.xMax).toBeCloseTo(v1.xMax / 15, 8);
    expect(v15.yMax).toBeCloseTo(v1.yMax / 15, 8);

    const vUnsq = computeSqueezeViewport('unsqueezed', 20);
    expect(vUnsq.xMax).toBeCloseTo(v1.xMax / 20, 8);
    expect(vUnsq.yMax).toBeGreaterThanOrEqual(1.2);
  });

  test('adaptive sampling produces 600 f(x) points denser near x = 0', () => {
    const bounds = computeSqueezeViewport('quadratic-squeeze', 1);
    const samples = sampleSqueezePoints('quadratic-squeeze', bounds, 600);
    expect(samples.leftF.length + samples.rightF.length).toBe(600);

    const nearZeroCount = samples.rightF.filter((p) => p.x < bounds.xMax * 0.25).length;
    expect(nearZeroCount).toBeGreaterThan(samples.rightF.length * 0.45);
  });
});
