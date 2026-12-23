import { describe, expect, test } from 'bun:test';
import { CURVES, SIMPLE, nearestTheta, sampleCurve, snapAngle, snapTheta, takeStep, tangentAngle, type CurveId } from './math';

const ids: CurveId[] = ['circle', 'tilted', 'folium'];

describe('implicit-curves math', () => {
  test('every drawn point keeps the total, and the direction of travel balances', () => {
    for (const id of ids) {
      for (const { theta, x, y } of sampleCurve(id, CURVES[id].drawn, 97)) {
        expect(CURVES[id].value(x, y)).toBeCloseTo(CURVES[id].total, 8);
        expect(takeStep(id, theta, tangentAngle(id, theta, 0), 0.3).onTangent).toBe(true);
      }
    }
  });

  test('strips cancel at (1.2, 1.6) with slope -3/4, and the corners are the step squared', () => {
    const level = takeStep('circle', SIMPLE, 0, 0.4);
    expect(level.onTangent).toBe(false);
    expect(level.parts[0]).toBeCloseTo(0.96, 10);
    const paid = takeStep('circle', SIMPLE, tangentAngle('circle', SIMPLE, 0), 0.4);
    expect(paid.slope).toBeCloseTo(-0.75, 10);
    expect(paid.dy / paid.dx).toBeCloseTo(-0.75, 6);
    expect(paid.parts[0]).toBeCloseTo(-paid.parts[1], 6);
    expect(paid.rest).toBeCloseTo(0.16, 10);
    expect(takeStep('circle', -SIMPLE, 0, 0.4).slope).toBeCloseTo(0.75, 10);
  });

  test('level and vertical tangents', () => {
    expect(takeStep('circle', 0, Math.PI / 2, 0.4)).toMatchObject({ onTangent: true, slope: null });
    const top = takeStep('tilted', -Math.PI / 6, 0, 0.4);
    expect(top.p.x).toBeCloseTo(1, 10);
    expect(top.p.y).toBeCloseTo(2, 10);
    expect(top.onTangent).toBe(true);
    expect(takeStep('tilted', Math.PI / 6, Math.PI / 2, 0.4)).toMatchObject({ onTangent: true, slope: null });
  });

  test('the split parts of the tilted ellipse add up to its grouped rates', () => {
    const { parts, dx, dy, p } = takeStep('tilted', 0.4, 1, 0.2);
    const rate = CURVES.tilted.rates(p.x, p.y);
    expect(parts[0] + parts[1]).toBeCloseTo(rate.x * dx, 10);
    expect(parts[2] + parts[3]).toBeCloseTo(rate.y * dy, 10);
  });

  test('a step never uses up a side, except from a side of zero', () => {
    const near = takeStep('circle', 0.14, tangentAngle('circle', 0.14, -1.4), 0.4);
    expect(near.length).toBeLessThan(0.4);
    expect(near.dy).toBeCloseTo(-0.75 * near.p.y, 10);
    expect(near.onTangent).toBe(true);
    expect(takeStep('circle', Math.PI, -1, 0.4).length).toBe(0.4);
    expect(takeStep('folium', 0.1, Math.PI, 0.4).length).toBe(0.4);
  });

  test('at the folium crossing, rest / length² melts only for level and upright steps', () => {
    const rest = (angle: number, length: number) => takeStep('folium', 0, angle, length).rest / length ** 2;
    expect(rest(0, 0.04)).toBeCloseTo(0.04, 10);
    expect(rest(Math.PI / 2, 0.04)).toBeCloseTo(0.04, 10);
    expect(rest(Math.PI / 4, 0.04)).toBeLessThan(-1.4);
    expect(takeStep('folium', 0, 1, 0.1)).toMatchObject({ onTangent: false, crossing: true, slope: null });
    expect(takeStep('folium', 0, 0, 0.1).onTangent).toBe(true);
    // The direction that leaves nothing at the opening length snaps to level.
    expect(snapAngle('folium', 0, Math.asin(0.1 / 3))).toBe(0);
    expect(tangentAngle('folium', 0, 0.1)).toBeCloseTo(0, 6);
    expect(tangentAngle('folium', Math.PI / 2, 1.4)).toBeCloseTo(Math.PI / 2, 6);
  });

  test('the tangent angle keeps the closer of its two ways', () => {
    expect(tangentAngle('circle', SIMPLE, 0)).toBeCloseTo(Math.atan(-0.75), 6);
    expect(tangentAngle('circle', SIMPLE, Math.PI)).toBeCloseTo(Math.PI + Math.atan(-0.75), 6);
  });

  test('snapping', () => {
    expect(snapTheta('circle', -0.01)).toBe(0);
    expect(snapTheta('circle', 2 * Math.PI - 0.01)).toBe(0);
    expect(snapTheta('folium', 9)).toBe(CURVES.folium.range[1]);
    expect(nearestTheta('circle', { x: 0.63, y: 0.8 })).toBe(SIMPLE);
    expect(snapAngle('circle', SIMPLE, -0.63)).toBeCloseTo(Math.atan(-0.75), 6);
    expect(snapAngle('circle', SIMPLE, 1.56)).toBe(Math.PI / 2);
    expect(snapAngle('circle', SIMPLE, 0.5)).toBe(0.5);
  });
});
