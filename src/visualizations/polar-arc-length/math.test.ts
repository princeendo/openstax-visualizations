import { describe, expect, test } from 'bun:test';
import {
  getPolarArcPreset,
  integrate,
  lengthRate,
  magnifiedStep,
  POLAR_ARC_PRESETS,
  stepShares,
  type PolarArcPresetId,
} from './math';

const fullLength = (id: PolarArcPresetId) => {
  const p = getPolarArcPreset(id);
  return integrate((t) => lengthRate(p, t), p.thetaMin, p.thetaMax);
};

describe('polar-arc-length math', () => {
  test('the same circle has the same length from either pole', () => {
    expect(fullLength('circle')).toBeCloseTo(2.6 * Math.PI, 8);
    expect(fullLength('circle-rim')).toBeCloseTo(2.6 * Math.PI, 8);
    const rim = getPolarArcPreset('circle-rim');
    expect(integrate(rim.r, rim.thetaMin, rim.thetaMax)).toBeCloseTo(5.2, 8);
  });

  test('cardioid length is 10.4 and r dθ alone finds 2.6π', () => {
    const p = getPolarArcPreset('cardioid');
    expect(fullLength('cardioid')).toBeCloseTo(10.4, 4);
    expect(integrate(p.r, p.thetaMin, p.thetaMax)).toBeCloseTo(2.6 * Math.PI, 8);
  });

  test('magnified step tends to a right triangle with legs r and dr/dθ', () => {
    for (const p of POLAR_ARC_PRESETS) {
      const step = magnifiedStep(p, 0.7, 1e-5);
      expect(step.q.x).toBeCloseTo(0, 3);
      expect(step.q.y).toBeCloseTo(p.r(0.7), 3);
      expect(step.p2.x).toBeCloseTo(p.dr(0.7), 3);
      expect(step.height).toBeCloseTo(lengthRate(p, 0.7), 3);
    }
  });

  test('shares describe the drawn step, not the rate at its start', () => {
    const rim = getPolarArcPreset('circle-rim');
    const fromTop = stepShares(rim, 0, 0.5);
    expect(fromTop.around).toBeCloseTo(0.971, 3);
    expect(fromTop.away).toBeCloseTo(0.238, 3);
    expect(stepShares(rim, -0.25, 0.5).away).toBeCloseTo(0, 10);
    expect(stepShares(rim, -Math.PI / 2, 0.3).around).toBeCloseTo(0, 10);
    // A wide step across the cardioid's cusp starts and ends at the same small r.
    expect(stepShares(getPolarArcPreset('cardioid'), Math.PI - 0.25, 0.5).size).toBeLessThan(0.05);
  });

  test('magnified height times dθ is the real chord', () => {
    // A chord of a circle of radius 1.3 seen from the rim subtends 2 dθ at the center.
    const step = magnifiedStep(getPolarArcPreset('circle-rim'), 0.4, 0.3);
    expect(step.height * 0.3).toBeCloseTo(2.6 * Math.sin(0.3), 10);
  });
});
