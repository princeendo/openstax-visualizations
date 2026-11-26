import { describe, expect, test } from 'bun:test';
import {
  SHAPE_VIEWPORT,
  buildColoredSegments,
  evaluateShape,
  findExtremaPoints,
  findInflectionPoints,
  sampleOsculatingArc,
  type ShapePresetId,
} from './math';

describe('graph-shape-concavity math', () => {
  test('analytical first and second derivatives match central finite differences', () => {
    const presets: ShapePresetId[] = ['cubic', 'quartic', 'sine', 'bell'];
    const xs = [-2.1, -0.7, 0.25, 1.3];
    const h = 1e-5;

    for (const preset of presets) {
      for (const x of xs) {
        const ev = evaluateShape(preset, x);
        const fPlus = evaluateShape(preset, x + h).f;
        const fMinus = evaluateShape(preset, x - h).f;
        const numDf = (fPlus - fMinus) / (2 * h);
        const numDdf = (fPlus - 2 * ev.f + fMinus) / (h * h);

        expect(ev.df).toBeCloseTo(numDf, 5);
        expect(ev.ddf).toBeCloseTo(numDdf, 3);
      }
    }
  });

  test('extrema and inflection points are exact zeros with correct classification', () => {
    const quarticExtrema = findExtremaPoints('quartic', SHAPE_VIEWPORT);
    expect(quarticExtrema.length).toBe(3);
    expect(quarticExtrema.map((p) => p.kind)).toEqual(['min', 'max', 'min']);
    for (const pt of quarticExtrema) {
      expect(evaluateShape('quartic', pt.x).df).toBeCloseTo(0, 8);
    }

    const bellInflections = findInflectionPoints('bell', SHAPE_VIEWPORT);
    expect(bellInflections.length).toBe(2);
    expect(bellInflections[0].x).toBeCloseTo(-Math.sqrt(5 / 6), 8);
    expect(bellInflections[1].x).toBeCloseTo(Math.sqrt(5 / 6), 8);
    for (const pt of bellInflections) {
      expect(evaluateShape('bell', pt.x).ddf).toBeCloseTo(0, 8);
    }
  });

  test('colored segments partition the viewport cleanly and alternate signs', () => {
    const slopeSegs = buildColoredSegments('cubic', 'slope', SHAPE_VIEWPORT);
    expect(slopeSegs.length).toBe(3);
    expect(slopeSegs.map((s) => s.sign)).toEqual(['pos', 'neg', 'pos']);
    expect(slopeSegs[0].xStart).toBeCloseTo(SHAPE_VIEWPORT.xMin, 8);
    expect(slopeSegs[2].xEnd).toBeCloseTo(SHAPE_VIEWPORT.xMax, 8);

    const concSegs = buildColoredSegments('bell', 'concavity', SHAPE_VIEWPORT);
    expect(concSegs.length).toBe(3);
    expect(concSegs.map((s) => s.sign)).toEqual(['pos', 'neg', 'pos']);
  });

  test('osculating parabola sits above tangent when f\'\' > 0 and below when f\'\' < 0', () => {
    // Cubic at x = 1.4 has f''(1.4) = 2.1 > 0
    const cup = sampleOsculatingArc('cubic', 1.4, 0.5, 10);
    expect(cup.parabolaPoints[0].y).toBeGreaterThan(cup.tangentPoints[0].y);
    expect(cup.parabolaPoints[10].y).toBeGreaterThan(cup.tangentPoints[10].y);

    // Bell at x = 0 has f''(0) < 0
    const cap = sampleOsculatingArc('bell', 0, 0.5, 10);
    expect(cap.parabolaPoints[0].y).toBeLessThan(cap.tangentPoints[0].y);
    expect(cap.parabolaPoints[10].y).toBeLessThan(cap.tangentPoints[10].y);
  });
});
