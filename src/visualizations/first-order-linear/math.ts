import type { ViewportBounds } from '../shared/plot';

export type ForcingPresetId = 'constant' | 'sine' | 'ramp';

export interface ForcingPresetMeta {
  id: ForcingPresetId;
  label: string;
  forcingTex: string;
  particularTex: string;
  description: string;
}

export const A_MIN = 0.2;
export const A_MAX = 1.8;
export const Y0_MIN = -2.8;
export const Y0_MAX = 3.4;
export const T_MIN = 0;
export const T_MAX = 6;
export const PROBE_T_MIN = 0.2;
export const PROBE_T_MAX = 5.8;

export const SINE_AMP = 2.0;
export const SINE_OMEGA = 1.4;
export const RAMP_SLOPE = 0.6;

export const GHOST_Y0S = [-2, -1, 0, 1, 2, 3];

export const LINEAR_ODE_VIEWPORT: ViewportBounds = {
  xMin: T_MIN,
  xMax: T_MAX,
  yMin: -3.2,
  yMax: 3.8,
};

export const FORCING_PRESETS: ForcingPresetMeta[] = [
  {
    id: 'constant',
    label: 'Constant (2a)',
    forcingTex: String.raw`q(t) = 2.0\,a`,
    particularTex: String.raw`y_p(t) = 2.0`,
    description: 'Constant target forcing pulls every initial seed exponentially onto yₚ = 2.0.',
  },
  {
    id: 'sine',
    label: 'Sine (2 sin 1.4t)',
    forcingTex: String.raw`q(t) = 2.0\sin(1.4t)`,
    particularTex: String.raw`y_p(t) = R\sin(1.4t - \phi)`,
    description: 'Oscillating forcing produces a sinusoidal steady state that lags behind q(t).',
  },
  {
    id: 'ramp',
    label: 'Ramp (0.6t)',
    forcingTex: String.raw`q(t) = 0.6t`,
    particularTex: String.raw`y_p(t) = \frac{0.6}{a}t - \frac{0.6}{a^2}`,
    description: 'Linear ramp forcing drives trajectories onto an inclined steady-state line.',
  },
];

export function getForcingPreset(id: ForcingPresetId): ForcingPresetMeta {
  return FORCING_PRESETS.find((item) => item.id === id) ?? FORCING_PRESETS[0];
}

/** Evaluates the forcing term q(t) in y' + a y = q(t). */
export function evaluateForcing(preset: ForcingPresetId, a: number, t: number): number {
  switch (preset) {
    case 'constant':
      return 2.0 * a;
    case 'sine':
      return SINE_AMP * Math.sin(SINE_OMEGA * t);
    case 'ramp':
      return RAMP_SLOPE * t;
  }
}

/** Evaluates the particular steady-state solution y_p(t) (with zero transient). */
export function evaluateParticular(preset: ForcingPresetId, a: number, t: number): number {
  const safeA = Math.max(1e-6, a);
  switch (preset) {
    case 'constant':
      return 2.0;
    case 'sine': {
      const denom = safeA * safeA + SINE_OMEGA * SINE_OMEGA;
      const sinCoeff = (safeA * SINE_AMP) / denom;
      const cosCoeff = (-SINE_OMEGA * SINE_AMP) / denom;
      return sinCoeff * Math.sin(SINE_OMEGA * t) + cosCoeff * Math.cos(SINE_OMEGA * t);
    }
    case 'ramp':
      return (RAMP_SLOPE / safeA) * t - RAMP_SLOPE / (safeA * safeA);
  }
}

export interface LinearOdeEvaluation {
  y: number;
  yp: number;
  transient: number;
  absTransient: number;
  constantC: number;
  forcing: number;
}

/** Evaluates y(t) = y_p(t) + C e^(-a t) and its transient split at time t. */
export function evaluateLinearOde(
  preset: ForcingPresetId,
  a: number,
  y0: number,
  t: number,
): LinearOdeEvaluation {
  const safeA = Math.max(1e-6, a);
  const yp0 = evaluateParticular(preset, safeA, 0);
  const constantC = y0 - yp0;
  const yp = evaluateParticular(preset, safeA, t);
  const transient = constantC * Math.exp(-safeA * t);
  return {
    y: yp + transient,
    yp,
    transient,
    absTransient: Math.abs(transient),
    constantC,
    forcing: evaluateForcing(preset, safeA, t),
  };
}

/** Computes amplitude and phase lag for the sinusoidal steady state. */
export function computeSineResponse(a: number): {
  amplitude: number;
  phaseLagRad: number;
  timeLag: number;
} {
  const safeA = Math.max(1e-6, a);
  const amplitude = SINE_AMP / Math.hypot(safeA, SINE_OMEGA);
  const phaseLagRad = Math.atan2(SINE_OMEGA, safeA);
  const timeLag = phaseLagRad / SINE_OMEGA;
  return { amplitude, phaseLagRad, timeLag };
}

/** Samples the active solution curve y(t) across [tMin, tMax]. */
export function sampleSolutionCurve(
  preset: ForcingPresetId,
  a: number,
  y0: number,
  tMin = T_MIN,
  tMax = T_MAX,
  steps = 200,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = tMin + ((tMax - tMin) * i) / steps;
    pts.push({ x: t, y: evaluateLinearOde(preset, a, y0, t).y });
  }
  return pts;
}

/** Samples the particular steady-state curve y_p(t) across [tMin, tMax]. */
export function sampleParticularCurve(
  preset: ForcingPresetId,
  a: number,
  tMin = T_MIN,
  tMax = T_MAX,
  steps = 200,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = tMin + ((tMax - tMin) * i) / steps;
    pts.push({ x: t, y: evaluateParticular(preset, a, t) });
  }
  return pts;
}

/** Samples the forcing function q(t) across [tMin, tMax]. */
export function sampleForcingCurve(
  preset: ForcingPresetId,
  a: number,
  tMin = T_MIN,
  tMax = T_MAX,
  steps = 200,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = tMin + ((tMax - tMin) * i) / steps;
    pts.push({ x: t, y: evaluateForcing(preset, a, t) });
  }
  return pts;
}
