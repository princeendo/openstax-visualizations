import type { ViewportBounds } from '../shared/plot';

export type SignedPresetId = 'cubic' | 'sine' | 'shifted-parabola';

export interface SignedPresetMeta {
  id: SignedPresetId;
  label: string;
  formulaTex: string;
  defaultA: number;
  defaultB: number;
  defaultC: number;
}

export const SIGNED_VIEWPORT: ViewportBounds = {
  xMin: -3.5,
  xMax: 3.5,
  yMin: -2.8,
  yMax: 2.8,
};

export const BOUND_MIN = -3.4;
export const BOUND_MAX = 3.4;

export const SIGNED_PRESETS: SignedPresetMeta[] = [
  {
    id: 'cubic',
    label: 'Odd Cubic',
    formulaTex: String.raw`f(x) = 0.35x^3 - 1.2x`,
    defaultA: -2,
    defaultB: 2,
    defaultC: 0,
  },
  {
    id: 'sine',
    label: 'Sine Wave',
    formulaTex: String.raw`f(x) = 1.8\sin(x)`,
    defaultA: -2.2,
    defaultB: 2.8,
    defaultC: 0.4,
  },
  {
    id: 'shifted-parabola',
    label: 'Shifted Parabola',
    formulaTex: String.raw`f(x) = 0.5x^2 - 1.1`,
    defaultA: -1.8,
    defaultB: 2.4,
    defaultC: 0.3,
  },
];

export function getSignedPreset(id: SignedPresetId): SignedPresetMeta {
  return SIGNED_PRESETS.find((p) => p.id === id) ?? SIGNED_PRESETS[0];
}

export function evaluateSignedFunction(preset: SignedPresetId, x: number): number {
  switch (preset) {
    case 'cubic':
      return 0.35 * x * x * x - 1.2 * x;
    case 'sine':
      return 1.8 * Math.sin(x);
    case 'shifted-parabola':
      return 0.5 * x * x - 1.1;
  }
}

export function antiderivativeSigned(preset: SignedPresetId, x: number): number {
  switch (preset) {
    case 'cubic':
      return 0.0875 * x * x * x * x - 0.6 * x * x;
    case 'sine':
      return -1.8 * Math.cos(x);
    case 'shifted-parabola':
      return (x * x * x) / 6 - 1.1 * x;
  }
}

/**
 * Returns sorted roots of f(x) = 0 strictly inside (lo, hi).
 */
export function findSignedRoots(preset: SignedPresetId, lo: number, hi: number): number[] {
  const eps = 1e-7;
  const candidates: number[] = [];

  if (preset === 'cubic') {
    const r = Math.sqrt(1.2 / 0.35);
    candidates.push(-r, 0, r);
  } else if (preset === 'sine') {
    const kMin = Math.ceil(lo / Math.PI) - 1;
    const kMax = Math.floor(hi / Math.PI) + 1;
    for (let k = kMin; k <= kMax; k += 1) {
      candidates.push(k * Math.PI);
    }
  } else {
    const r = Math.sqrt(2.2);
    candidates.push(-r, r);
  }

  return candidates
    .filter((r) => r > lo + eps && r < hi - eps)
    .sort((u, v) => u - v);
}

export interface SignedIntegralSummary {
  a: number;
  b: number;
  reversed: boolean;
  /** Exact definite integral \int_a^b f(x) dx (flips sign when b < a). */
  netIntegral: number;
  /** Sum of positive signed contributions (>= 0), accounting for orientation. */
  positiveSigned: number;
  /** Sum of negative signed contributions (<= 0), accounting for orientation. */
  negativeSigned: number;
  /** Geometric area above the x-axis over [min(a,b), max(a,b)] (>= 0). */
  geometricAboveArea: number;
  /** Geometric area below the x-axis over [min(a,b), max(a,b)] (>= 0). */
  geometricBelowArea: number;
}

export function integrateSignedInterval(
  preset: SignedPresetId,
  a: number,
  b: number,
): SignedIntegralSummary {
  if (Math.abs(b - a) < 1e-9) {
    return {
      a,
      b,
      reversed: false,
      netIntegral: 0,
      positiveSigned: 0,
      negativeSigned: 0,
      geometricAboveArea: 0,
      geometricBelowArea: 0,
    };
  }

  const reversed = b < a;
  const direction = reversed ? -1 : 1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const roots = findSignedRoots(preset, lo, hi);
  const breaks = [lo, ...roots, hi];

  let positiveSigned = 0;
  let negativeSigned = 0;
  let geometricAboveArea = 0;
  let geometricBelowArea = 0;

  for (let i = 0; i < breaks.length - 1; i += 1) {
    const u = breaks[i];
    const v = breaks[i + 1];
    const raw = antiderivativeSigned(preset, v) - antiderivativeSigned(preset, u);
    if (raw >= 0) {
      geometricAboveArea += raw;
    } else {
      geometricBelowArea += Math.abs(raw);
    }

    const oriented = direction * raw;
    if (oriented >= 0) {
      positiveSigned += oriented;
    } else {
      negativeSigned += oriented;
    }
  }

  const netIntegral = antiderivativeSigned(preset, b) - antiderivativeSigned(preset, a);

  return {
    a,
    b,
    reversed,
    netIntegral,
    positiveSigned,
    negativeSigned,
    geometricAboveArea,
    geometricBelowArea,
  };
}

export function sampleSignedCurve(
  preset: SignedPresetId,
  xMin: number,
  xMax: number,
  samples = 240,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i += 1) {
    const x = xMin + (i / samples) * (xMax - xMin);
    pts.push({ x, y: evaluateSignedFunction(preset, x) });
  }
  return pts;
}
