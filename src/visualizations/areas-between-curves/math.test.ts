import { describe, expect, test } from 'bun:test';
import {
  buildShadedRegions,
  computeAreaIntegrals,
  evaluateCurvePair,
  findCrossingsInInterval,
  sampleCurvePair,
} from './math';

describe('areas-between-curves math', () => {
  test('evaluateCurvePair reports top/bottom and difference accurately', () => {
    const p = evaluateCurvePair('parabola-line', 0);
    expect(p.f).toBeCloseTo(3, 6);
    expect(p.g).toBeCloseTo(0.5, 6);
    expect(p.diff).toBeCloseTo(2.5, 6);
    expect(p.absDiff).toBeCloseTo(2.5, 6);
    expect(p.dominant).toBe('f');

    const cPos = evaluateCurvePair('cubic-cross', 1);
    expect(cPos.f).toBeCloseTo(-0.4, 6);
    expect(cPos.g).toBeCloseTo(0.5, 6);
    expect(cPos.dominant).toBe('g');
    expect(cPos.yTop).toBeCloseTo(0.5, 6);
    expect(cPos.yBot).toBeCloseTo(-0.4, 6);
  });

  test('findCrossingsInInterval detects multiple crossings on cubic-cross', () => {
    const crossings = findCrossingsInInterval('cubic-cross', -2.5, 2.5);
    expect(crossings.length).toBe(3);
    expect(crossings[0]).toBeCloseTo(-Math.sqrt(3.25), 5);
    expect(crossings[1]).toBeCloseTo(0, 5);
    expect(crossings[2]).toBeCloseTo(Math.sqrt(3.25), 5);
  });

  test('findCrossingsInInterval detects trig crossings at -3pi/4 and pi/4', () => {
    const crossings = findCrossingsInInterval('trig-lens', -3.0, 3.0);
    expect(crossings.length).toBe(2);
    expect(crossings[0]).toBeCloseTo((-3 * Math.PI) / 4, 5);
    expect(crossings[1]).toBeCloseTo(Math.PI / 4, 5);
  });

  test('computeAreaIntegrals matches exact parabola-line lens area', () => {
    const r1 = (-1 - Math.sqrt(21)) / 2;
    const r2 = (-1 + Math.sqrt(21)) / 2;
    const exactLens = (21 * Math.sqrt(21)) / 12;

    const summary = computeAreaIntegrals('parabola-line', r1, r2);
    expect(summary.crossings.length).toBe(0);
    expect(summary.geometricArea).toBeCloseTo(exactLens, 5);
    expect(summary.naiveSignedArea).toBeCloseTo(exactLens, 5);
  });

  test('cubic-cross symmetric bounds reveal zero naive integral vs positive geometric area', () => {
    const root = Math.sqrt(3.25);
    // Exact geometric area = 2 * \int_0^{\sqrt{3.25}} (1.3x - 0.4x^3) dx = 2 * (0.65 * 3.25 - 0.1 * 3.25^2)
    const expectedHalf = 0.65 * 3.25 - 0.1 * 3.25 * 3.25;
    const expectedGeo = 2 * expectedHalf;

    const summary = computeAreaIntegrals('cubic-cross', -root, root);
    expect(summary.crossings.length).toBe(1);
    expect(summary.crossings[0]).toBeCloseTo(0, 5);
    expect(summary.naiveSignedArea).toBeCloseTo(0, 5);
    expect(summary.geometricArea).toBeCloseTo(expectedGeo, 5);
    expect(summary.fAboveArea).toBeCloseTo(expectedHalf, 5);
    expect(summary.gAboveArea).toBeCloseTo(expectedHalf, 5);
  });

  test('handles degenerate intervals cleanly', () => {
    const summary = computeAreaIntegrals('parabola-line', 1.5, 1.5);
    expect(summary.geometricArea).toBe(0);
    expect(summary.naiveSignedArea).toBe(0);
    expect(summary.subintervals.length).toBe(0);
  });

  test('buildShadedRegions splits bands at crossings with matching dominance', () => {
    const bands = buildShadedRegions('trig-lens', -2.35, 2.0);
    expect(bands.length).toBe(2);
    expect(bands[0].dominant).toBe('f');
    expect(bands[1].dominant).toBe('g');
    expect(bands[0].x1).toBeCloseTo(Math.PI / 4, 4);
    expect(bands[1].x0).toBeCloseTo(Math.PI / 4, 4);

    const threeBands = buildShadedRegions('trig-lens', -2.5, 2.0);
    expect(threeBands.length).toBe(3);
    expect(threeBands[0].dominant).toBe('g');
    expect(threeBands[1].dominant).toBe('f');
    expect(threeBands[2].dominant).toBe('g');

    const sampled = sampleCurvePair('trig-lens', -3, 3, 50);
    expect(sampled.fPoints.length).toBe(51);
    expect(sampled.gPoints.length).toBe(51);
  });
});
