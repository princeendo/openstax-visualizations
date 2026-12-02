import { describe, expect, test } from 'bun:test';
import {
  PF_PRESETS,
  clampProbeAwayFromPoles,
  computePartialFractionsReadout,
  evaluatePartialSum,
  evaluatePoleTerm,
  evaluateTargetRational,
  sampleRationalCurve,
} from './math';

describe('partial-fractions math', () => {
  test('exact residues reconstruct every preset rational curve identically away from poles', () => {
    const testXs = [-3.5, -2.5, -1.5, -0.4, 0, 0.4, 1.5, 2.7, 3.6];
    for (const preset of PF_PRESETS) {
      for (const x of testXs) {
        if (Math.abs(x - preset.r1) < 0.05 || Math.abs(x - preset.r2) < 0.05) continue;
        const target = evaluateTargetRational(preset.id, x);
        const sum = evaluatePartialSum(
          preset.exactA,
          preset.exactB,
          preset.r1,
          preset.r2,
          x,
        );
        expect(target).not.toBeNull();
        expect(sum).not.toBeNull();
        expect(sum!).toBeCloseTo(target!, 10);
      }
    }
  });

  test('evaluates null right at poles and clamps probe away from poles', () => {
    expect(evaluateTargetRational('distinct-1', -1)).toBeNull();
    expect(evaluateTargetRational('distinct-1', 2)).toBeNull();
    expect(evaluatePoleTerm(1.5, 2, 2)).toBeNull();

    const nudged = clampProbeAwayFromPoles(-1.02, -1, 2);
    expect(Math.abs(nudged - -1)).toBeGreaterThanOrEqual(0.17);
  });

  test('readout detects exact match and nonzero mismatch', () => {
    const matched = computePartialFractionsReadout('difference', -2, 2, 2.0);
    expect(matched.isMatched).toBe(true);
    expect(matched.rmsError).toBeCloseTo(0, 10);
    expect(matched.probeError!).toBeCloseTo(0, 10);

    const mismatched = computePartialFractionsReadout('difference', 1, 1, 0.0);
    expect(mismatched.isMatched).toBe(false);
    expect(mismatched.rmsError).toBeGreaterThan(0.5);
    expect(mismatched.probeError!).toBeCloseTo(4, 10);
  });

  test('sampleRationalCurve inserts NaN branch breaks across asymptotes', () => {
    const pts = sampleRationalCurve(
      (x) => evaluateTargetRational('difference', x),
      -4,
      4,
      [-1, 1],
      40,
    );
    const breaks = pts.filter((p) => Number.isNaN(p.x)).length;
    expect(breaks).toBeGreaterThanOrEqual(2);
  });
});
