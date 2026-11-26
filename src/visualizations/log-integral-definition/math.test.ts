import { describe, expect, test } from 'bun:test';
import {
  LOG_A_MAX,
  LOG_A_MIN,
  LOG_B_MAX,
  LOG_B_MIN,
  buildUnderCurvePolygon,
  evaluateLogRegions,
  integrateReciprocalMidpoint,
  reciprocal,
  sampleReciprocalCurve,
} from './math';

describe('log-integral-definition math', () => {
  test('reciprocal evaluates 1/t for positive t and returns NaN for t <= 0', () => {
    expect(reciprocal(1)).toBe(1);
    expect(reciprocal(2.5)).toBeCloseTo(0.4, 8);
    expect(Number.isNaN(reciprocal(0))).toBe(true);
    expect(Number.isNaN(reciprocal(-1.5))).toBe(true);
  });

  test('evaluateLogRegions satisfies ln(ab) = ln(a) + ln(b) and exact stretch/squish factors', () => {
    const res = evaluateLogRegions(2.2, 1.7);
    expect(res.ab).toBeCloseTo(3.74, 8);
    expect(res.lnAB).toBeCloseTo(res.lnA + res.lnB, 10);
    expect(res.widthAAB).toBeCloseTo(res.a * res.width1B, 10);
    expect(res.heightAtA).toBeCloseTo(res.heightMultiplier * res.heightAt1, 10);
    expect(res.heightAtAB).toBeCloseTo(res.heightMultiplier * res.heightAtB, 10);
    expect(res.widthMultiplier * res.heightMultiplier).toBeCloseTo(1, 10);
  });

  test('evaluateLogRegions clamps out-of-range inputs', () => {
    const low = evaluateLogRegions(0.2, 0.4);
    expect(low.a).toBe(LOG_A_MIN);
    expect(low.b).toBe(LOG_B_MIN);

    const high = evaluateLogRegions(9.0, 5.0);
    expect(high.a).toBe(LOG_A_MAX);
    expect(high.b).toBe(LOG_B_MAX);
  });

  test('numerical area on [a, ab] equals numerical area on [1, b] and equals ln(b)', () => {
    const a = 2.4;
    const b = 1.85;
    const area1B = integrateReciprocalMidpoint(1, b, 1000);
    const areaAAB = integrateReciprocalMidpoint(a, a * b, 1000);
    expect(area1B).toBeCloseTo(Math.log(b), 5);
    expect(areaAAB).toBeCloseTo(Math.log(b), 5);
    expect(areaAAB).toBeCloseTo(area1B, 5);
  });

  test('buildUnderCurvePolygon closes cleanly at y = 0 endpoints', () => {
    const poly = buildUnderCurvePolygon(1.5, 3.0, 20);
    expect(poly.length).toBe(23);
    expect(poly[0]).toEqual({ x: 1.5, y: 0 });
    expect(poly[1]).toEqual({ x: 1.5, y: 1 / 1.5 });
    expect(poly[poly.length - 1]).toEqual({ x: 3.0, y: 0 });
  });

  test('sampleReciprocalCurve stays strictly positive and decreasing', () => {
    const pts = sampleReciprocalCurve(0.1, 6.0, 60);
    expect(pts[0].x).toBeGreaterThanOrEqual(0.38);
    for (let i = 1; i < pts.length; i += 1) {
      expect(pts[i].y).toBeLessThan(pts[i - 1].y);
      expect(pts[i].y).toBeGreaterThan(0);
    }
  });
});
