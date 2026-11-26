import { describe, expect, test } from 'bun:test';
import {
  TWO_PI,
  angleFromVector,
  evaluateTrigCompass,
  evaluateTrigMode,
  formatAngleLabel,
  normalizeAngle,
  sampleTrigWave,
} from './math';

describe('trig-derivative-compass math', () => {
  test('normalizeAngle wraps negative and multi-turn angles into [0, 2π)', () => {
    expect(normalizeAngle(0)).toBe(0);
    expect(normalizeAngle(TWO_PI)).toBe(0);
    expect(normalizeAngle(-Math.PI / 2)).toBeCloseTo((3 * Math.PI) / 2, 10);
    expect(normalizeAngle(2.5 * Math.PI)).toBeCloseTo(Math.PI / 2, 10);
    expect(normalizeAngle(Number.NaN)).toBe(0);
  });

  test('tangent velocity vector is unit-length and orthogonal to radius everywhere', () => {
    const sampleAngles = [0, 0.35, Math.PI / 4, Math.PI / 2, 2.1, Math.PI, 4.7, 5.9];
    for (const theta of sampleAngles) {
      const c = evaluateTrigCompass(theta);
      expect(Math.hypot(c.x, c.y)).toBeCloseTo(1, 10);
      expect(c.speed).toBeCloseTo(1, 10);
      expect(c.dotProduct).toBeCloseTo(0, 10);
      // 90° CCW rotation of (x, y) is (-y, x)
      expect(c.vx).toBeCloseTo(-c.y, 10);
      expect(c.vy).toBeCloseTo(c.x, 10);
    }
  });

  test('cardinal angles yield expected trig velocity vectors and derivatives', () => {
    const atZero = evaluateTrigCompass(0);
    expect(atZero.x).toBeCloseTo(1, 10);
    expect(atZero.y).toBeCloseTo(0, 10);
    expect(atZero.vx).toBeCloseTo(0, 10);
    expect(atZero.vy).toBeCloseTo(1, 10);

    const atHalfPi = evaluateTrigCompass(Math.PI / 2);
    expect(atHalfPi.x).toBeCloseTo(0, 10);
    expect(atHalfPi.y).toBeCloseTo(1, 10);
    expect(atHalfPi.vx).toBeCloseTo(-1, 10);
    expect(atHalfPi.vy).toBeCloseTo(0, 10);

    const sinAtHalfPi = evaluateTrigMode('sin', Math.PI / 2);
    expect(sinAtHalfPi.fnValue).toBeCloseTo(1, 10);
    expect(sinAtHalfPi.derivValue).toBeCloseTo(0, 10);

    const cosAtHalfPi = evaluateTrigMode('cos', Math.PI / 2);
    expect(cosAtHalfPi.fnValue).toBeCloseTo(0, 10);
    expect(cosAtHalfPi.derivValue).toBeCloseTo(-1, 10);
  });

  test('angleFromVector recovers exact quadrant angles', () => {
    expect(angleFromVector(1, 0)).toBeCloseTo(0, 10);
    expect(angleFromVector(0, 1)).toBeCloseTo(Math.PI / 2, 10);
    expect(angleFromVector(-1, 0)).toBeCloseTo(Math.PI, 10);
    expect(angleFromVector(0, -1)).toBeCloseTo((3 * Math.PI) / 2, 10);
    expect(angleFromVector(0, 0)).toBe(0);
  });

  test('sampleTrigWave spans the requested interval with finite points', () => {
    const pts = sampleTrigWave(Math.sin, 0, TWO_PI, 64);
    expect(pts.length).toBe(65);
    expect(pts[0].x).toBeCloseTo(0, 10);
    expect(pts[0].y).toBeCloseTo(0, 10);
    expect(pts[16].x).toBeCloseTo(Math.PI / 2, 10);
    expect(pts[16].y).toBeCloseTo(1, 10);
    expect(pts[64].x).toBeCloseTo(TWO_PI, 10);
    expect(pts[64].y).toBeCloseTo(0, 10);
  });

  test('formatAngleLabel recognizes notable angles and falls back cleanly', () => {
    expect(formatAngleLabel(Math.PI / 2).text).toBe('π/2');
    expect(formatAngleLabel(Math.PI).text).toBe('π');
    expect(formatAngleLabel(1.23).text).toBe('1.23 rad');
  });
});
