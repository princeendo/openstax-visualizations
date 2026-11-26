import { describe, expect, test } from 'bun:test';
import {
  MAXIMA_PRESETS,
  MIN_INTERVAL_SPAN,
  analyzeExtrema,
  getMaximaPreset,
  normalizeInterval,
  sampleMaximaCurve,
} from './math';

describe('maxima-minima math', () => {
  test('interior critical points win global max and min on cubic [-1.9, 1.8]', () => {
    const res = analyzeExtrema('cubic', -1.9, 1.8, 'closed');
    expect(res.evtBroken).toBe(false);
    expect(res.absMaxAttained).toBe(true);
    expect(res.absMinAttained).toBe(true);
    expect(res.maxLocations[0].source).toBe('critical');
    expect(res.maxLocations[0].x).toBeCloseTo(-Math.sqrt(1.2), 6);
    expect(res.minLocations[0].source).toBe('critical');
    expect(res.minLocations[0].x).toBeCloseTo(Math.sqrt(1.2), 6);
  });

  test('right endpoint steals global max on cubic [-1.9, 2.6]', () => {
    const res = analyzeExtrema('cubic', -1.9, 2.6, 'closed');
    expect(res.evtBroken).toBe(false);
    expect(res.maxLocations.length).toBe(1);
    expect(res.maxLocations[0].source).toBe('right-endpoint');
    expect(res.maxLocations[0].x).toBeCloseTo(2.6, 6);
    expect(res.minLocations[0].source).toBe('critical');
  });

  test('open interval (-1.9, 2.6) breaks EVT for max while keeping interior min', () => {
    const res = analyzeExtrema('cubic', -1.9, 2.6, 'open');
    expect(res.evtBroken).toBe(true);
    expect(res.absMaxAttained).toBe(false);
    expect(res.maxLocations.length).toBe(0);
    expect(res.missingMaxAt).toEqual(['right']);
    expect(res.absMinAttained).toBe(true);
    expect(res.minLocations[0].source).toBe('critical');
  });

  test('open interval on monotonic slice loses both absolute max and min', () => {
    const res = analyzeExtrema('corner', 0.8, 2.4, 'open');
    expect(res.evtBroken).toBe(true);
    expect(res.absMaxAttained).toBe(false);
    expect(res.absMinAttained).toBe(false);
    expect(res.missingMinAt).toEqual(['left']);
    expect(res.missingMaxAt).toEqual(['right']);
  });

  test('non-differentiable corner and cusp critical points act as global extrema', () => {
    const corner = analyzeExtrema('corner', -1.0, 2.0, 'closed');
    expect(corner.interiorCriticals[0].kind).toBe('dne');
    expect(corner.minLocations[0].x).toBeCloseTo(0.5, 8);
    expect(corner.minLocations[0].y).toBeCloseTo(-0.2, 8);

    const cusp = analyzeExtrema('cusp', -1.5, 1.5, 'open');
    expect(cusp.interiorCriticals[0].kind).toBe('dne');
    expect(cusp.absMaxAttained).toBe(true);
    expect(cusp.maxLocations[0].x).toBeCloseTo(0, 8);
    expect(cusp.maxLocations[0].y).toBeCloseTo(1.4, 8);
    expect(cusp.absMinAttained).toBe(false);
    expect(cusp.evtBroken).toBe(true);
  });

  test('symmetric quartic detects both tied global minimum critical points', () => {
    const res = analyzeExtrema('quartic', -2.2, 2.2, 'closed');
    expect(res.minLocations.length).toBe(2);
    const xs = res.minLocations.map((m) => m.x).sort((u, v) => u - v);
    expect(xs[0]).toBeCloseTo(-Math.sqrt(1.8 / 0.64), 6);
    expect(xs[1]).toBeCloseTo(Math.sqrt(1.8 / 0.64), 6);
  });

  test('normalizeInterval enforces minimum span and domain limits', () => {
    const norm = normalizeInterval(2.9, 2.95);
    expect(norm.b - norm.a).toBeCloseTo(MIN_INTERVAL_SPAN, 8);
    expect(norm.b).toBeLessThanOrEqual(3.0);
  });

  test('sampleMaximaCurve includes exact non-differentiable critical x coordinates', () => {
    const cornerPts = sampleMaximaCurve('corner');
    expect(cornerPts.some((p) => Math.abs(p.x - 0.5) < 1e-8)).toBe(true);
    const cuspPts = sampleMaximaCurve('cusp');
    expect(cuspPts.some((p) => Math.abs(p.x) < 1e-8)).toBe(true);
    expect(MAXIMA_PRESETS.every((p) => getMaximaPreset(p.id).id === p.id)).toBe(true);
  });
});
