import { describe, expect, test } from 'bun:test';
import {
  CORRIDOR_A,
  CORRIDOR_L,
  evaluateCorridorFunction,
  findMaxValidDelta,
  validateDeltaCorridor,
} from './math';

describe('epsilon-delta-game math', () => {
  test('all smooth presets satisfy f(1.5) = 2.0', () => {
    expect(evaluateCorridorFunction('linear', CORRIDOR_A)).toBeCloseTo(CORRIDOR_L, 8);
    expect(evaluateCorridorFunction('curved', CORRIDOR_A)).toBeCloseTo(CORRIDOR_L, 8);
    expect(evaluateCorridorFunction('steep', CORRIDOR_A)).toBeCloseTo(CORRIDOR_L, 8);
  });

  test('linear preset enforces exact delta = epsilon / 1.6 threshold', () => {
    const maxDelta = findMaxValidDelta('linear', 0.64);
    expect(maxDelta).toBeCloseTo(0.4, 6);

    expect(validateDeltaCorridor('linear', 0.64, 0.39).isValid).toBe(true);
    expect(validateDeltaCorridor('linear', 0.64, 0.4).isValid).toBe(true);
    expect(validateDeltaCorridor('linear', 0.64, 0.43).isValid).toBe(false);
  });

  test('quadratic preset shows asymmetric tightness (right escapes before left)', () => {
    // At epsilon = 0.50, right margin is ~0.335 while left margin is ~0.415
    const check = validateDeltaCorridor('curved', 0.5, 0.37);
    expect(check.isValid).toBe(false);
    expect(check.leftEscapes).toBe(false);
    expect(check.rightEscapes).toBe(true);
    expect(check.escapingSegments.length).toBeGreaterThan(0);

    const maxDelta = findMaxValidDelta('curved', 0.5);
    expect(maxDelta).not.toBeNull();
    expect(validateDeltaCorridor('curved', 0.5, maxDelta! * 0.96).isValid).toBe(true);
  });

  test('jump preset has no valid delta when epsilon <= 0.60', () => {
    expect(findMaxValidDelta('jump', 0.35)).toBeNull();
    expect(findMaxValidDelta('jump', 0.6)).toBeNull();

    const failSmall = validateDeltaCorridor('jump', 0.35, 0.04);
    expect(failSmall.isValid).toBe(false);
    expect(failSmall.leftEscapes).toBe(true);
    expect(failSmall.rightEscapes).toBe(true);

    // For epsilon > 0.60, a tiny delta can fit inside the oversized band
    const maxBig = findMaxValidDelta('jump', 0.8);
    expect(maxBig).toBeCloseTo(0.4, 5);
    expect(validateDeltaCorridor('jump', 0.8, 0.35).isValid).toBe(true);
  });
});
