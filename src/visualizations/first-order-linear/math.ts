export type ForcingPresetId = 'constant' | 'sine' | 'ramp';

export const SINE_AMP = 2.0;
export const SINE_OMEGA = 1.4;
export const RAMP_SLOPE = 0.6;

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

export const forcings = [
  { id: 'constant', label: 'Constant', tex: '2a' },
  { id: 'sine', label: 'Wave', tex: String.raw`2\sin(1.4t)` },
  { id: 'ramp', label: 'Ramp', tex: '0.6t' },
] as const;

export type Factor = -1 | 0 | 1;
export function measureGap(
  id: ForcingPresetId,
  a: number,
  initialGap: number,
  t: number,
  factor: Factor,
) {
  const upper = evaluateLinearOde(id, a, initialGap / 2, t).y;
  const lower = evaluateLinearOde(id, a, -initialGap / 2, t).y;
  const gap = upper - lower;
  const multiplier = Math.exp(factor * a * t);
  return { upper, lower, gap, multiplier, scaled: gap * multiplier };
}
