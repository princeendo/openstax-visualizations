import { describe, expect, test } from 'bun:test';
import { evaluateSequenceTerm, findSmallestValidN, validateThresholdN } from './math';

describe('sequences-convergence math', () => {
  test('harmonic sequence halves error and doubles required N when epsilon halves', () => {
    expect(findSmallestValidN('harmonic', 0.25)).toBe(7); // 1.8 / 0.25 = 7.2 -> 7
    expect(findSmallestValidN('harmonic', 0.125)).toBe(14); // 1.8 / 0.125 = 14.4 -> 14

    expect(validateThresholdN('harmonic', 0.25, 6).isValid).toBe(false);
    expect(validateThresholdN('harmonic', 0.25, 6).escapingTailCount).toBe(1);
    expect(validateThresholdN('harmonic', 0.25, 7).isValid).toBe(true);
    expect(validateThresholdN('harmonic', 0.25, 7).escapingTailCount).toBe(0);
  });

  test('alternating decay requires N = floor(2.2 / epsilon)', () => {
    const minN = findSmallestValidN('alt-decay', 0.2);
    expect(minN).toBe(11); // 2.2 / 11 = 0.20 (not strictly < 0.20), so n > 11 required
    expect(validateThresholdN('alt-decay', 0.2, 10).isValid).toBe(false);
    expect(validateThresholdN('alt-decay', 0.2, 11).isValid).toBe(true);
  });

  test('damped oscillation enters band faster than 1/n for tight epsilon and catches later cosine peaks', () => {
    const dampedN = findSmallestValidN('damped-osc', 0.1);
    const harmonicN = findSmallestValidN('harmonic', 0.1);
    expect(dampedN).toBe(14);
    expect(harmonicN).toBe(18);
    expect(dampedN!).toBeLessThan(harmonicN!);

    // Verify no term with n > dampedN escapes
    for (let n = dampedN! + 1; n <= 45; n += 1) {
      expect(Math.abs(evaluateSequenceTerm('damped-osc', n) - 1.0)).toBeLessThan(0.1);
    }
    expect(validateThresholdN('damped-osc', 0.1, dampedN!).isValid).toBe(true);
    expect(validateThresholdN('damped-osc', 0.1, dampedN! - 1).isValid).toBe(false);
  });

  test('divergent oscillation has no valid N for epsilon <= 1.4', () => {
    expect(findSmallestValidN('div-osc', 0.8)).toBeNull();
    expect(findSmallestValidN('div-osc', 1.4)).toBeNull();

    const check = validateThresholdN('div-osc', 0.8, 28);
    expect(check.isValid).toBe(false);
    expect(check.escapingTailCount).toBe(2); // n = 29 and n = 30 both escape
  });
});

test('the first dip is followed by escapes until n = 7', () => {
  const trial = validateThresholdN('damped-osc', 0.4, 2);
  expect(trial.terms.find((t) => t.inBand)?.n).toBe(2);
  expect(trial.terms.filter((t) => t.status === 'tail-outside').map((t) => t.n)).toEqual([
    3, 4, 6, 7,
  ]);
  expect(trial.smallestValidN).toBe(7);
  expect(validateThresholdN('damped-osc', 0.4, 7).isValid).toBe(true);
});
