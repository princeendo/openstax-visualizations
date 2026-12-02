import type { ViewportBounds } from '../shared/plot';

export type SequencePresetId = 'harmonic' | 'alt-decay' | 'damped-osc' | 'div-osc';

export interface SequencePresetMeta {
  id: SequencePresetId;
  label: string;
  formulaTex: string;
  limitL: number;
  converges: boolean;
  description: string;
}

export const N_MAX_TERMS = 30;
export const EPSILON_MIN = 0.08;
export const EPSILON_MAX = 1.5;
export const THRESHOLD_MIN = 1;
export const THRESHOLD_MAX = 28;

export const SEQUENCE_VIEWPORT: ViewportBounds = {
  xMin: 0,
  xMax: 31,
  yMin: -1.2,
  yMax: 4.2,
};

export const SEQUENCE_PRESETS: SequencePresetMeta[] = [
  {
    id: 'harmonic',
    label: '2 + 1.8/n',
    formulaTex: String.raw`a_n = 2 + \frac{1.8}{n}`,
    limitL: 2.0,
    converges: true,
    description: 'Monotonic 1/n decay: shrinking ε by half forces threshold N to double.',
  },
  {
    id: 'alt-decay',
    label: '1.5 + 2.2(−1)ⁿ/n',
    formulaTex: String.raw`a_n = 1.5 + \frac{2.2(-1)^n}{n}`,
    limitL: 1.5,
    converges: true,
    description: 'Alternates above and below L = 1.5 while steadily closing in.',
  },
  {
    id: 'damped-osc',
    label: '1 + 2.2(0.82)ⁿcos(0.9n)',
    formulaTex: String.raw`a_n = 1 + 2.2(0.82)^n\cos(0.9n)`,
    limitL: 1.0,
    converges: true,
    description: 'Exponential damping pulls oscillating terms into the corridor rapidly—watch out for early dips that pop back out!',
  },
  {
    id: 'div-osc',
    label: '1.5 + 1.4(−1)ⁿ (Divergent)',
    formulaTex: String.raw`a_n = 1.5 + 1.4(-1)^n`,
    limitL: 1.5,
    converges: false,
    description: 'Bounces forever between 0.1 and 2.9—for ε ≤ 1.4, no threshold N can trap the tail.',
  },
];

export function getSequencePreset(id: SequencePresetId): SequencePresetMeta {
  return SEQUENCE_PRESETS.find((item) => item.id === id) ?? SEQUENCE_PRESETS[0];
}

/** Evaluates the discrete sequence term a_n for integer n >= 1. */
export function evaluateSequenceTerm(preset: SequencePresetId, n: number): number {
  switch (preset) {
    case 'harmonic':
      return 2.0 + 1.8 / n;
    case 'alt-decay':
      return 1.5 + (2.2 * Math.pow(-1, n)) / n;
    case 'damped-osc':
      return 1.0 + 2.2 * Math.pow(0.82, n) * Math.cos(0.9 * n);
    case 'div-osc':
      return 1.5 + 1.4 * Math.pow(-1, n);
  }
}

export interface SequenceTermPoint {
  n: number;
  value: number;
  inBand: boolean;
  isTail: boolean;
  status: 'pre-tail' | 'tail-inside' | 'tail-outside';
}

export interface SequenceValidation {
  isValid: boolean;
  smallestValidN: number | null;
  insideTailCount: number;
  escapingTailCount: number;
  terms: SequenceTermPoint[];
}

/** Computes the smallest non-negative integer N such that |a_n - L| < ε for ALL n > N, or null if none exists. */
export function findSmallestValidN(preset: SequencePresetId, epsilon: number): number | null {
  if (epsilon <= 0) return null;

  switch (preset) {
    case 'harmonic':
      // 1.8 / n < epsilon <=> n > 1.8 / epsilon
      return Math.floor(1.8 / epsilon + 1e-12);
    case 'alt-decay':
      // 2.2 / n < epsilon <=> n > 2.2 / epsilon
      return Math.floor(2.2 / epsilon + 1e-12);
    case 'damped-osc': {
      // For n > envBound, 2.2 * 0.82^n < epsilon guarantees |a_n - 1| < epsilon
      const envBound =
        epsilon >= 2.2
          ? 1
          : Math.max(1, Math.ceil(Math.log(epsilon / 2.2) / Math.log(0.82)) + 2);
      const scanMax = Math.max(N_MAX_TERMS, envBound);
      for (let n = scanMax; n >= 1; n -= 1) {
        if (Math.abs(evaluateSequenceTerm('damped-osc', n) - 1.0) >= epsilon - 1e-12) {
          return n;
        }
      }
      return 0;
    }
    case 'div-osc':
      // |a_n - 1.5| = 1.4 for every n >= 1
      return epsilon > 1.4 + 1e-9 ? 0 : null;
  }
}

/** Evaluates visible terms n = 1..30 and checks whether threshold N traps the infinite tail inside L ± ε. */
export function validateThresholdN(
  preset: SequencePresetId,
  epsilon: number,
  thresholdN: number,
): SequenceValidation {
  const meta = getSequencePreset(preset);
  const smallestValidN = findSmallestValidN(preset, epsilon);
  const terms: SequenceTermPoint[] = [];
  let insideTailCount = 0;
  let escapingTailCount = 0;

  for (let n = 1; n <= N_MAX_TERMS; n += 1) {
    const value = evaluateSequenceTerm(preset, n);
    const inBand = Math.abs(value - meta.limitL) < epsilon - 1e-9;
    const isTail = n > thresholdN;
    let status: SequenceTermPoint['status'] = 'pre-tail';
    if (isTail) {
      if (inBand) {
        status = 'tail-inside';
        insideTailCount += 1;
      } else {
        status = 'tail-outside';
        escapingTailCount += 1;
      }
    }
    terms.push({ n, value, inBand, isTail, status });
  }

  const isValid =
    smallestValidN !== null && thresholdN >= smallestValidN && escapingTailCount === 0;

  return {
    isValid,
    smallestValidN,
    insideTailCount,
    escapingTailCount,
    terms,
  };
}
