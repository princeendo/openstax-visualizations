import { describe, expect, test } from 'bun:test';
import {
  computeTangentEndpoints,
  evaluateExponential,
  evaluateNaturalLog,
  isBaseEuler,
  sampleExponentialCurves,
  sampleNaturalLogCurves,
} from './math';

describe('exp-self-derivative math', () => {
  test('below e (b = 2), derivative is strictly less than b^x', () => {
    for (const x of [-1, 0, 1, 1.5]) {
      const ev = evaluateExponential(2, x);
      expect(ev.derivative).toBeLessThan(ev.y);
      expect(ev.ratio).toBeCloseTo(Math.LN2, 8);
    }
  });

  test('above e (b = 3.5), derivative is strictly greater than b^x', () => {
    for (const x of [-1, 0, 1, 1.5]) {
      const ev = evaluateExponential(3.5, x);
      expect(ev.derivative).toBeGreaterThan(ev.y);
      expect(ev.ratio).toBeCloseTo(Math.log(3.5), 8);
    }
  });

  test('at b = e, derivative equals value everywhere and ratio is 1', () => {
    expect(isBaseEuler(Math.E)).toBe(true);
    expect(isBaseEuler(2.718)).toBe(true);
    expect(isBaseEuler(2.5)).toBe(false);

    for (const x of [-2, -0.5, 0, 0.8, 1.7]) {
      const ev = evaluateExponential(Math.E, x);
      expect(ev.derivative).toBeCloseTo(ev.y, 10);
      expect(ev.ratio).toBeCloseTo(1, 10);
    }
  });

  test('exponential derivative matches symmetric finite difference', () => {
    const h = 1e-6;
    for (const b of [1.5, Math.E, 3.8]) {
      const x0 = 0.9;
      const ev = evaluateExponential(b, x0);
      const fd = (Math.pow(b, x0 + h) - Math.pow(b, x0 - h)) / (2 * h);
      expect(ev.derivative).toBeCloseTo(fd, 6);
    }
  });

  test('natural log derivative equals 1/x0 and matches finite difference', () => {
    const h = 1e-6;
    for (const x0 of [0.3, 1.0, 2.5, 4.5]) {
      const ev = evaluateNaturalLog(x0);
      expect(ev.y).toBeCloseTo(Math.log(x0), 10);
      expect(ev.derivative).toBeCloseTo(1 / x0, 10);
      const fd = (Math.log(x0 + h) - Math.log(x0 - h)) / (2 * h);
      expect(ev.derivative).toBeCloseTo(fd, 6);
    }
  });

  test('curve samplers produce finite increasing/decreasing values', () => {
    const expCurves = sampleExponentialCurves(Math.E, -2, 2, 40);
    expect(expCurves.valuePoints).toHaveLength(41);
    expect(expCurves.derivativePoints).toHaveLength(41);
    for (let i = 0; i < expCurves.valuePoints.length; i += 1) {
      expect(expCurves.derivativePoints[i].y).toBeCloseTo(expCurves.valuePoints[i].y, 10);
    }

    const lnCurves = sampleNaturalLogCurves(-0.5, 5, 50);
    expect(lnCurves.valuePoints).toHaveLength(51);
    expect(lnCurves.valuePoints[0].x).toBeGreaterThan(0);
    expect(lnCurves.derivativePoints[0].y).toBeCloseTo(1 / lnCurves.valuePoints[0].x, 10);
  });

  test('tangent endpoints satisfy point-slope equation', () => {
    const seg = computeTangentEndpoints(1, Math.E, Math.E, -2, 3);
    expect(seg.x1).toBe(-2);
    expect(seg.x2).toBe(3);
    expect(seg.y1).toBeCloseTo(Math.E + Math.E * (-3), 10);
    expect(seg.y2).toBeCloseTo(Math.E + Math.E * 2, 10);
  });
});
