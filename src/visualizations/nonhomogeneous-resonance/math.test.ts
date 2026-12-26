import { describe, expect, test } from 'bun:test';
import {
  FORCE_F0,
  responseWindow,
  OMEGA_0,
  classifyResonanceRegime,
  computePeakResponseGain,
  evaluateBeatOrResonanceEnvelope,
  evaluateSteadyStateGain,
  solveForcedOscillationRK4,
} from './math';

describe('nonhomogeneous-resonance math', () => {
  test('RK4 matches exact undamped beat formula when omega != omega0 and zeta = 0', () => {
    const omega = 2.2;
    const samples = solveForcedOscillationRK4(omega, 0, 20, 0.025);
    const coeff = FORCE_F0 / (OMEGA_0 * OMEGA_0 - omega * omega);

    for (const s of samples) {
      const exact = coeff * (Math.cos(omega * s.t) - Math.cos(OMEGA_0 * s.t));
      expect(s.y).toBeCloseTo(exact, 3);
      expect(s.envelope).not.toBeNull();
      expect(Math.abs(s.y)).toBeLessThanOrEqual((s.envelope ?? 0) + 1e-3);
    }
  });

  test('RK4 matches exact linear resonance growth (F0 / 2w0) * t * sin(w0 t) when omega = omega0, zeta = 0', () => {
    const samples = solveForcedOscillationRK4(OMEGA_0, 0, 24, 0.025);
    for (const s of samples) {
      const exact = (FORCE_F0 / (2 * OMEGA_0)) * s.t * Math.sin(OMEGA_0 * s.t);
      expect(s.y).toBeCloseTo(exact, 3);
      const env = evaluateBeatOrResonanceEnvelope(s.t, OMEGA_0, 0);
      expect(env).not.toBeNull();
      expect(Math.abs(s.y)).toBeLessThanOrEqual((env ?? 0) + 1e-3);
    }
    const last = samples[samples.length - 1];
    expect(evaluateBeatOrResonanceEnvelope(last.t, OMEGA_0, 0)).toBeCloseTo(
      (FORCE_F0 / (2 * OMEGA_0)) * last.t,
      5,
    );
  });

  test('small damping caps resonance gain to finite steady-state peak', () => {
    expect(evaluateSteadyStateGain(OMEGA_0, 0)).toBe(Number.POSITIVE_INFINITY);

    const dampedAtW0 = evaluateSteadyStateGain(OMEGA_0, 0.08);
    expect(dampedAtW0).toBeCloseTo(FORCE_F0 / (2 * 0.08 * OMEGA_0 * OMEGA_0), 6);

    const peak = computePeakResponseGain(0.08);
    expect(Number.isFinite(peak)).toBe(true);
    expect(peak).toBeGreaterThanOrEqual(dampedAtW0);
  });

  test('one damping step or one frequency step removes exact resonance', () => {
    expect(classifyResonanceRegime(OMEGA_0, 0.01)).toBe('damped-forced');
    expect(evaluateSteadyStateGain(OMEGA_0, 0.01)).toBeCloseTo(9.6, 8);
    expect(solveForcedOscillationRK4(OMEGA_0, 0.01).every((s) => s.envelope === null)).toBe(true);

    const detuned = OMEGA_0 + 0.02;
    expect(classifyResonanceRegime(detuned, 0)).toBe('beats');
    const beatPeriod = (2 * Math.PI) / (detuned - OMEGA_0);
    expect(evaluateBeatOrResonanceEnvelope(beatPeriod, detuned, 0)).toBeCloseTo(0, 8);
  });

  test('classifies pure-resonance, beats, and damped-forced regimes', () => {
    expect(classifyResonanceRegime(OMEGA_0, 0)).toBe('pure-resonance');
    expect(classifyResonanceRegime(2.2, 0)).toBe('beats');
    expect(classifyResonanceRegime(OMEGA_0, 0.08)).toBe('damped-forced');
    expect(classifyResonanceRegime(1.0, 0)).toBe('undamped-forced');
  });
});

test('late windows distinguish linear growth from the finite first damping step', () => {
  for (const z of [0, 0.01, 0.08]) {
    const samples = responseWindow(OMEGA_0, z, 200);
    expect(samples[0].t).toBeCloseTo(200, 8);
    const peak = Math.max(...samples.map((s) => Math.abs(s.y)));
    if (z === 0) expect(peak).toBeGreaterThan(54);
    else expect(Math.abs(peak / evaluateSteadyStateGain(OMEGA_0, z) - 1)).toBeLessThan(0.01);
  }
});
