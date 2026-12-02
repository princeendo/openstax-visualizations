import { describe, expect, test } from 'bun:test';
import {
  evaluatePolarR,
  getPolarPreset,
  polarToCartesian,
  samplePolarCurve,
  splitPolarBySign,
  unwrapThetaNear,
} from './math';

describe('polar-coordinates math', () => {
  test('rose-3 finishes all 3 petals by pi and retraces on [pi, 2pi]', () => {
    const r0 = evaluatePolarR('rose-3', 0);
    const rPi = evaluatePolarR('rose-3', Math.PI);
    const p0 = polarToCartesian(r0, 0);
    const pPi = polarToCartesian(rPi, Math.PI);

    // At theta = 0, r = +2.4 -> (2.4, 0)
    expect(p0.x).toBeCloseTo(2.4, 8);
    expect(p0.y).toBeCloseTo(0, 8);

    // At theta = pi, r = -2.4 -> (-2.4)*(-1) = +2.4 -> same tip (2.4, 0)!
    expect(rPi).toBeCloseTo(-2.4, 8);
    expect(pPi.x).toBeCloseTo(2.4, 8);
    expect(pPi.y).toBeCloseTo(0, 6);

    // Points at theta + pi match points at theta because cos(3(t+pi)) = -cos(3t)
    for (const theta of [0.2, 0.75, 1.3, 2.1]) {
      const a = polarToCartesian(evaluatePolarR('rose-3', theta), theta);
      const b = polarToCartesian(
        evaluatePolarR('rose-3', theta + Math.PI),
        theta + Math.PI,
      );
      expect(a.x).toBeCloseTo(b.x, 8);
      expect(a.y).toBeCloseTo(b.y, 8);
    }
  });

  test('limacon has negative r strictly on (2pi/3, 4pi/3) producing inner loop on +x side', () => {
    expect(evaluatePolarR('limacon', (2 * Math.PI) / 3)).toBeCloseTo(0, 8);
    expect(evaluatePolarR('limacon', (4 * Math.PI) / 3)).toBeCloseTo(0, 8);
    expect(evaluatePolarR('limacon', Math.PI)).toBeCloseTo(-1, 8);

    // Reflected across origin: r = -1 at theta = pi lands at (+1, 0)
    const innerTip = polarToCartesian(evaluatePolarR('limacon', Math.PI), Math.PI);
    expect(innerTip.x).toBeCloseTo(1, 8);
    expect(innerTip.y).toBeCloseTo(0, 8);

    const segs = splitPolarBySign('limacon', 0, 2 * Math.PI, 360);
    const negSegs = segs.filter((s) => s.sign === 'neg');
    expect(negSegs.length).toBe(1);
    expect(negSegs[0].points[0].theta).toBeCloseTo((2 * Math.PI) / 3, 2);
    expect(negSegs[0].points[negSegs[0].points.length - 1].theta).toBeCloseTo(
      (4 * Math.PI) / 3,
      2,
    );
  });

  test('cardioid touches pole at pi and stays non-negative everywhere', () => {
    const samples = samplePolarCurve('cardioid', 0, 2 * Math.PI, 200);
    for (const pt of samples) {
      expect(pt.r).toBeGreaterThanOrEqual(-1e-12);
    }
    expect(evaluatePolarR('cardioid', Math.PI)).toBeCloseTo(0, 8);
    expect(evaluatePolarR('cardioid', 0)).toBeCloseTo(2.8, 8);
  });

  test('spiral runs over [0, 4pi] with linear radial growth', () => {
    const meta = getPolarPreset('spiral');
    expect(meta.thetaMax).toBeCloseTo(4 * Math.PI, 8);
    expect(evaluatePolarR('spiral', 0)).toBeCloseTo(0, 8);
    expect(evaluatePolarR('spiral', 4 * Math.PI)).toBeCloseTo(Math.PI, 8);
  });

  test('unwrapThetaNear supports multi-turn dragging without jumping', () => {
    // Near 2.5*pi (raw angle 0.5*pi), dragging slightly past 2.5*pi stays on turn 2
    const next = unwrapThetaNear(0.55 * Math.PI, 2.5 * Math.PI, 0, 4 * Math.PI);
    expect(next).toBeCloseTo(2.55 * Math.PI, 8);

    // Clamps cleanly at bounds
    expect(unwrapThetaNear(-0.2, 0.05, 0, 2 * Math.PI)).toBe(0);
    expect(unwrapThetaNear(0.2, 3.95 * Math.PI, 0, 4 * Math.PI)).toBeCloseTo(
      4 * Math.PI,
      8,
    );
  });
});
