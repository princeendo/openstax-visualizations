import { describe, expect, test } from 'bun:test';
import { createPlotTransform } from '../shared/plot';
import {
  CHAIN_RULE_PRESETS,
  DOMAIN_BOUNDS,
  buildMarchingSquaresContours,
  computeCompositeZBounds,
  computeMaxBarMagnitude,
  evaluateChainRule,
  findNearestTOnPath,
  getChainRulePreset,
} from './math';

describe('multivariable-chain-rule math', () => {
  test('chain rule dz/dt = f_x dx/dt + f_y dy/dt matches numerical derivative of z(t) across all presets', () => {
    const h = 1e-5;
    for (const preset of CHAIN_RULE_PRESETS) {
      for (const t of [0.4, 1.3, 2.5, 4.1, 5.4]) {
        const ev = evaluateChainRule(preset.id, t);
        const zPlus = preset.fn(preset.rx(t + h), preset.ry(t + h));
        const zMinus = preset.fn(preset.rx(t - h), preset.ry(t - h));
        const numDzDt = (zPlus - zMinus) / (2 * h);

        expect(ev.dzdt).toBeCloseTo(ev.xTerm + ev.yTerm, 10);
        expect(ev.dzdt).toBeCloseTo(numDzDt, 5);
      }
    }
  });

  test('level-contour-ride cancels x-channel and y-channel identically to dz/dt = 0', () => {
    const ev = evaluateChainRule('level-contour-ride', Math.PI / 4);
    expect(Math.abs(ev.xTerm)).toBeGreaterThan(1.4);
    expect(Math.abs(ev.yTerm)).toBeGreaterThan(1.4);
    expect(ev.xTerm).toBeCloseTo(-ev.yTerm, 10);
    expect(ev.dzdt).toBeCloseTo(0, 10);
    expect(ev.z).toBeCloseTo(1.6, 10);
  });

  test('across-saddle at t = pi/4 has both channels negative, reinforcing descent', () => {
    const ev = evaluateChainRule('across-saddle', Math.PI / 4);
    expect(ev.xTerm).toBeLessThan(-0.9);
    expect(ev.yTerm).toBeLessThan(-0.5);
    expect(ev.dzdt).toBeCloseTo(-2.08, 2);
  });

  test('spiral-bowl descends steadily with dz/dt < 0 throughout [0, 2pi)', () => {
    for (const t of [0.2, 1.5, 3.0, 4.8, 6.0]) {
      const ev = evaluateChainRule('spiral-bowl', t);
      expect(ev.dzdt).toBeLessThan(-0.1);
    }
  });

  test('findNearestTOnPath recovers parameter t from curve coordinates', () => {
    const preset = getChainRulePreset('level-contour-ride');
    const targetT = 2.1;
    const foundT = findNearestTOnPath(
      'level-contour-ride',
      preset.rx(targetT),
      preset.ry(targetT),
    );
    expect(foundT).toBeCloseTo(targetT, 2);
  });

  test('marching squares produces valid contour paths and bounds helpers stay positive', () => {
    const transform = createPlotTransform(DOMAIN_BOUNDS, 420, 420);
    const preset = getChainRulePreset('across-saddle');
    const contours = buildMarchingSquaresContours(
      preset.fn,
      preset.contourLevels,
      DOMAIN_BOUNDS,
      transform,
      32,
    );
    expect(contours.length).toBe(preset.contourLevels.length);
    for (const contour of contours) {
      expect(contour.path.length).toBeGreaterThan(10);
    }

    const zBounds = computeCompositeZBounds('across-saddle');
    expect(zBounds.zMax).toBeGreaterThan(zBounds.zMin);
    expect(computeMaxBarMagnitude('level-contour-ride')).toBeGreaterThan(1.5);
  });
});
