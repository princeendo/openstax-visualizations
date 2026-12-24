import { describe, expect, test } from 'bun:test';
import {
  RATIO_ROOT_PRESETS,
  geometricWindow,
  computeRatioRootSequence,
  evaluateRatioAt,
  evaluateRatioRootTerm,
  evaluateRootAt,
} from './math';

describe('ratio-root-tests math', () => {
  test('all ratio and root sequences remain finite and positive for n = 1..18', () => {
    for (const preset of RATIO_ROOT_PRESETS) {
      const seq = computeRatioRootSequence(preset.id, 18);
      expect(seq).toHaveLength(18);
      for (const pt of seq) {
        expect(Number.isFinite(pt.an)).toBe(true);
        expect(Number.isFinite(pt.ratio)).toBe(true);
        expect(Number.isFinite(pt.root)).toBe(true);
        expect(pt.an).toBeGreaterThan(0);
        expect(pt.ratio).toBeGreaterThan(0);
        expect(pt.root).toBeGreaterThan(0);
      }
    }
  });

  test('factorial-win crosses below L = 1 cleanly after n = 2', () => {
    expect(evaluateRatioAt('factorial-win', 1)).toBeCloseTo(1.5, 10);
    expect(evaluateRatioAt('factorial-win', 2)).toBeCloseTo(1.0, 10);
    expect(evaluateRatioAt('factorial-win', 3)).toBeCloseTo(0.75, 10);
    expect(evaluateRatioAt('factorial-win', 50)).toBeLessThan(0.1);
    expect(evaluateRootAt('factorial-win', 50)).toBeLessThan(0.2);
  });

  test('exponential-blow exceeds 1 and approaches 1.35', () => {
    expect(evaluateRatioAt('exponential-blow', 1)).toBeLessThan(1);
    expect(evaluateRatioAt('exponential-blow', 17)).toBeGreaterThan(1.1);
    expect(evaluateRatioAt('exponential-blow', 200)).toBeCloseTo(1.35, 1);
    expect(evaluateRootAt('exponential-blow', 2000)).toBeCloseTo(1.35, 1);
  });

  test('root-power evaluates directly to (2n+1)/(3n+1) and approaches 2/3', () => {
    expect(evaluateRootAt('root-power', 1)).toBeCloseTo(0.75, 10);
    expect(evaluateRootAt('root-power', 100)).toBeCloseTo(2 / 3, 2);
    const ratio5 = evaluateRatioAt('root-power', 5);
    const expected5 =
      evaluateRatioRootTerm('root-power', 6) / evaluateRatioRootTerm('root-power', 5);
    expect(ratio5).toBeCloseTo(expected5, 12);
  });

  test('inconclusive-p includes comparison sequence 1/n and both approach L = 1', () => {
    const seq = computeRatioRootSequence('inconclusive-p', 18);
    const last = seq[17];
    expect(last.ratio).toBeGreaterThan(0.85);
    expect(last.ratio).toBeLessThan(1);
    expect(last.compRatio).toBeCloseTo(18 / 19, 10);
    expect(last.compRoot).toBeGreaterThan(0.8);
    expect(last.compRoot).toBeLessThanOrEqual(1);
  });
});

test('crossing the guide corresponds to the selected ratio or root inequality', () => {
  for (const m of RATIO_ROOT_PRESETS)
    for (const n of [1, 4, 12, 32])
      for (const q of [0.5, 0.8]) {
        const ratio = geometricWindow(m.id, n, q, false, false)[1];
        const root = geometricWindow(m.id, n, q, true, false)[0];
        expect(ratio.actual / ratio.guide).toBeCloseTo(evaluateRatioAt(m.id, n) / q, 10);
        expect((root.actual / root.guide) ** (1 / n)).toBeCloseTo(evaluateRootAt(m.id, n) / q, 10);
      }
});
