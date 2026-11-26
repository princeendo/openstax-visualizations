import { describe, expect, test } from 'bun:test';
import {
  CONE_HEIGHT,
  CONE_H_MAX,
  CONE_H_MIN,
  CONE_RADIUS,
  LADDER_LENGTH,
  LADDER_X_MAX,
  LADDER_X_MIN,
  coneHeightFromVolume,
  coneRadiusAtHeight,
  coneVolumeAtHeight,
  evaluateCone,
  evaluateLadder,
  ladderXFromY,
  sampleConeRateCurve,
  sampleLadderSpeedCurve,
  stepConeAnimation,
  stepLadderAnimation,
} from './math';

describe('related-rates math', () => {
  test('ladder satisfies x^2 + y^2 = L^2 and 2x(dx/dt) + 2y(dy/dt) = 0', () => {
    const ev = evaluateLadder(3, 1.2);
    expect(ev.y).toBeCloseTo(4, 10);
    expect(ev.x * ev.x + ev.y * ev.y).toBeCloseTo(LADDER_LENGTH * LADDER_LENGTH, 10);
    // 3 * 1.2 + 4 * dyDt = 0 => dyDt = -0.9
    expect(ev.dyDt).toBeCloseTo(-0.9, 10);
    expect(ev.x * ev.dxDt + ev.y * ev.dyDt).toBeCloseTo(0, 10);
  });

  test('ladder has equal speeds |dy/dt| = dx/dt at 45 degrees', () => {
    const x45 = LADDER_LENGTH / Math.SQRT2;
    const ev = evaluateLadder(x45, 0.8);
    expect(ev.angleDeg).toBeCloseTo(45, 6);
    expect(Math.abs(ev.dyDt)).toBeCloseTo(0.8, 10);
    expect(ev.speedRatio).toBeCloseTo(1, 10);
  });

  test('ladder top speed accelerates violently as base approaches L = 5', () => {
    const mid = evaluateLadder(2.5, 1.0);
    const nearFloor = evaluateLadder(4.7, 1.0);
    expect(Math.abs(nearFloor.dyDt)).toBeGreaterThan(2.5 * Math.abs(mid.dyDt));
    expect(nearFloor.speedRatio).toBeGreaterThan(2.7);
  });

  test('ladder clamps inputs and converts y back to x cleanly', () => {
    expect(evaluateLadder(-2, 0).x).toBe(LADDER_X_MIN);
    expect(evaluateLadder(10, 5).x).toBe(LADDER_X_MAX);
    expect(ladderXFromY(4)).toBeCloseTo(3, 10);
  });

  test('ladder animation steps linearly in x and stops at LADDER_X_MAX', () => {
    const step1 = stepLadderAnimation(2.0, 1.0, 0.5);
    expect(step1.nextX).toBeCloseTo(2.5, 10);
    expect(step1.hitEnd).toBe(false);

    const stepEnd = stepLadderAnimation(4.7, 1.0, 0.5);
    expect(stepEnd.nextX).toBe(LADDER_X_MAX);
    expect(stepEnd.hitEnd).toBe(true);
  });

  test('cone preserves similar triangles r/h = R/H and volume formula', () => {
    expect(coneRadiusAtHeight(CONE_HEIGHT)).toBeCloseTo(CONE_RADIUS, 10);
    const ev = evaluateCone(2.5, 2.0);
    expect(ev.r).toBeCloseTo(1.0, 10);
    expect(ev.surfaceArea).toBeCloseTo(Math.PI, 10);
    expect(ev.dhDt).toBeCloseTo(2.0 / Math.PI, 10);
    expect(ev.volume).toBeCloseTo((Math.PI * 1 * 1 * 2.5) / 3, 10);
    expect(coneHeightFromVolume(ev.volume)).toBeCloseTo(2.5, 10);
  });

  test('cone height rate dh/dt drops dramatically from tip to brim', () => {
    const nearTip = evaluateCone(0.5, 2.0);
    const nearBrim = evaluateCone(4.5, 2.0);
    // r scales linearly with h, so area scales as h^2 => ratio is (4.5/0.5)^2 = 81
    expect(nearTip.dhDt / nearBrim.dhDt).toBeCloseTo(81, 8);
  });

  test('cone animation conserves constant inflow dV/dt', () => {
    const h0 = 1.2;
    const dVdt = 2.0;
    const dt = 0.75;
    const v0 = coneVolumeAtHeight(h0);
    const step = stepConeAnimation(h0, dVdt, dt);
    expect(step.hitTop).toBe(false);
    expect(coneVolumeAtHeight(step.nextH) - v0).toBeCloseTo(dVdt * dt, 8);

    const clampLow = evaluateCone(0, 0);
    expect(clampLow.h).toBe(CONE_H_MIN);
    const fillToTop = stepConeAnimation(4.85, 4.0, 2.0);
    expect(fillToTop.nextH).toBe(CONE_H_MAX);
    expect(fillToTop.hitTop).toBe(true);
  });

  test('sampled rate curves are monotonic in the expected directions', () => {
    const ladderPts = sampleLadderSpeedCurve(1.0, 50);
    expect(ladderPts.length).toBe(51);
    for (let i = 1; i < ladderPts.length; i++) {
      expect(ladderPts[i].absDyDt).toBeGreaterThan(ladderPts[i - 1].absDyDt);
    }

    const conePts = sampleConeRateCurve(2.0, 50);
    expect(conePts.length).toBe(51);
    for (let i = 1; i < conePts.length; i++) {
      expect(conePts[i].dhDt).toBeLessThan(conePts[i - 1].dhDt);
    }
  });
});
