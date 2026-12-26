import { describe, expect, test } from 'bun:test';
import {
  buildSpringCoilPath,
  phaseCaption,
  evaluateOscillatorState,
  sampleOscillatorTrajectory,
  summarizeOscillator,
} from './math';

describe('harmonic-oscillator-apps math', () => {
  test('undamped oscillator conserves total mechanical energy along closed ellipse', () => {
    const params = { m: 1.5, k: 6.0, c: 0.0, x0: 1.4 };
    const summary = summarizeOscillator(params);
    expect(summary.regime).toBe('undamped');
    expect(summary.omega0).toBeCloseTo(2.0, 6);

    const expectedEnergy = 0.5 * params.k * params.x0 * params.x0;
    const traj = sampleOscillatorTrajectory(params, summary.period * 2, 120);
    for (const s of traj) {
      expect(s.totalEnergy).toBeCloseTo(expectedEnergy, 6);
    }

    // After exactly one period T = 2pi / w0, state returns to (x0, 0)
    const afterPeriod = evaluateOscillatorState(summary.period, params);
    expect(afterPeriod.x).toBeCloseTo(params.x0, 5);
    expect(afterPeriod.v).toBeCloseTo(0, 5);
  });

  test('damping c > 0 strictly dissipates energy over time', () => {
    const params = { m: 1.0, k: 4.0, c: 0.5, x0: 1.6 };
    const s0 = evaluateOscillatorState(0, params);
    const s2 = evaluateOscillatorState(2.0, params);
    const s6 = evaluateOscillatorState(6.0, params);

    expect(s2.totalEnergy).toBeLessThan(s0.totalEnergy);
    expect(s6.totalEnergy).toBeLessThan(s2.totalEnergy);
  });

  test("satisfies Newton second law m x'' + c x' + k x = 0 across damping regimes", () => {
    const cases = [
      { m: 0.8, k: 5.0, c: 0.0, x0: 1.2 },
      { m: 1.2, k: 4.5, c: 0.6, x0: -1.5 },
      { m: 0.5, k: 4.0, c: 2 * Math.sqrt(0.5 * 4.0), x0: 1.0 },
      { m: 0.5, k: 2.0, c: 2.8, x0: 1.3 },
    ];
    const h = 1e-4;
    for (const params of cases) {
      const t = 1.7;
      const sm = evaluateOscillatorState(t - h, params);
      const s = evaluateOscillatorState(t, params);
      const sp = evaluateOscillatorState(t + h, params);
      const xpp = (sp.x - 2 * s.x + sm.x) / (h * h);
      expect(params.m * s.accel + params.c * s.v + params.k * s.x).toBeCloseTo(0, 6);
      expect(params.m * xpp + params.c * s.v + params.k * s.x).toBeCloseTo(0, 3);
    }
  });

  test('higher stiffness k increases natural frequency sqrt(k/m)', () => {
    const soft = summarizeOscillator({ m: 1.0, k: 2.0, c: 0, x0: 1.2 });
    const stiff = summarizeOscillator({ m: 1.0, k: 8.0, c: 0, x0: 1.2 });
    expect(stiff.omega0).toBeCloseTo(2 * soft.omega0, 6);
    expect(stiff.period).toBeCloseTo(soft.period / 2, 6);
  });

  test('buildSpringCoilPath generates valid SVG path from ceiling to mass', () => {
    const d = buildSpringCoilPath(80, 20, 180, 8, 14);
    expect(d.startsWith('M 80.0 20.0')).toBe(true);
    expect(d.endsWith('L 80.0 180.0')).toBe(true);
  });
});

test('captions distinguish equilibrium, oscillations and returns from rest', () => {
  const p = { m: 1, k: 1, c: 3, x0: 1.5 };
  expect(phaseCaption(p)).toContain('Overdamped');
  expect(phaseCaption({ ...p, c: 2 })).toContain('Critical');
  expect(phaseCaption({ ...p, c: 1.9995 })).toContain('Underdamped');
  expect(phaseCaption({ ...p, x0: 0 })).toContain('At rest');
  for (const c of [2, 3]) {
    const states = sampleOscillatorTrajectory({ ...p, c });
    expect(states.every((s) => s.x > 0 && s.v <= 0)).toBe(true);
  }
});
