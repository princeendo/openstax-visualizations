import type { ViewportBounds } from '../shared/plot';

export type NetChangePresetId = 'round-trip' | 'sine-osc' | 'cruise-brake';

export interface NetChangePresetMeta {
  id: NetChangePresetId;
  label: string;
  formulaTex: string;
  vBounds: ViewportBounds;
  trackRange: [number, number];
  defaultT: number;
}

export const NCT_T_MIN = 0;
export const NCT_T_MAX = 6;

export const NET_CHANGE_PRESETS: NetChangePresetMeta[] = [
  {
    id: 'round-trip',
    label: 'Round Trip',
    formulaTex: String.raw`v(t) = 2.4 - 0.9t`,
    vBounds: { xMin: NCT_T_MIN, xMax: NCT_T_MAX, yMin: -3.4, yMax: 3.4 },
    trackRange: [-2.4, 3.8],
    defaultT: 16 / 3,
  },
  {
    id: 'sine-osc',
    label: 'Sine Oscillation',
    formulaTex: String.raw`v(t) = 2.2\sin(1.15t)`,
    vBounds: { xMin: NCT_T_MIN, xMax: NCT_T_MAX, yMin: -2.7, yMax: 2.7 },
    trackRange: [-0.8, 4.4],
    defaultT: (2 * Math.PI) / 1.15,
  },
  {
    id: 'cruise-brake',
    label: 'Cruise & Reverse',
    formulaTex: String.raw`v(t) = 0.25t^2 - 1.5t + 1.6`,
    vBounds: { xMin: NCT_T_MIN, xMax: NCT_T_MAX, yMin: -1.4, yMax: 2.2 },
    trackRange: [-0.9, 1.5],
    defaultT: 3 + Math.sqrt(2.6),
  },
];

export function getNetChangePreset(id: NetChangePresetId): NetChangePresetMeta {
  return NET_CHANGE_PRESETS.find((p) => p.id === id) ?? NET_CHANGE_PRESETS[0];
}

export function evaluateVelocity(preset: NetChangePresetId, t: number): number {
  switch (preset) {
    case 'round-trip':
      return 2.4 - 0.9 * t;
    case 'sine-osc':
      return 2.2 * Math.sin(1.15 * t);
    case 'cruise-brake':
      return 0.25 * t * t - 1.5 * t + 1.6;
  }
}

/**
 * Exact antiderivative s(t) with s(0) = 0.
 */
export function evaluatePosition(preset: NetChangePresetId, t: number): number {
  switch (preset) {
    case 'round-trip':
      return 2.4 * t - 0.45 * t * t;
    case 'sine-osc':
      return (2.2 / 1.15) * (1 - Math.cos(1.15 * t));
    case 'cruise-brake':
      return (t * t * t) / 12 - 0.75 * t * t + 1.6 * t;
  }
}

/**
 * Returns sorted roots of v(t) = 0 strictly inside (0, T).
 */
export function findVelocityRoots(preset: NetChangePresetId, maxT: number): number[] {
  const eps = 1e-7;
  const candidates: number[] = [];

  if (preset === 'round-trip') {
    candidates.push(2.4 / 0.9);
  } else if (preset === 'sine-osc') {
    const kMax = Math.floor((1.15 * maxT) / Math.PI) + 1;
    for (let k = 1; k <= kMax; k += 1) {
      candidates.push((k * Math.PI) / 1.15);
    }
  } else {
    const disc = Math.sqrt(2.6);
    candidates.push(3 - disc, 3 + disc);
  }

  return candidates
    .filter((r) => r > eps && r < maxT - eps)
    .sort((a, b) => a - b);
}

export interface MotionSegment {
  tStart: number;
  tEnd: number;
  sStart: number;
  sEnd: number;
  deltaS: number;
  forward: boolean;
}

export interface NetChangeSummary {
  T: number;
  velocityNow: number;
  /** Net displacement \int_0^T v(t) dt = s(T) - s(0). */
  netDisplacement: number;
  /** Total odometer distance \int_0^T |v(t)| dt. */
  totalDistance: number;
  /** Forward distance accumulated while v(t) > 0. */
  forwardDistance: number;
  /** Backward distance magnitude accumulated while v(t) < 0. */
  backwardDistance: number;
  /** Piece-by-piece motion legs up to T for drawing the 1D track trail. */
  segments: MotionSegment[];
}

export function computeNetChangeSummary(
  preset: NetChangePresetId,
  T: number,
): NetChangeSummary {
  const clampedT = Math.max(NCT_T_MIN, Math.min(NCT_T_MAX, T));
  const velocityNow = evaluateVelocity(preset, clampedT);
  const netDisplacement = evaluatePosition(preset, clampedT);

  if (clampedT <= 1e-9) {
    return {
      T: clampedT,
      velocityNow,
      netDisplacement: 0,
      totalDistance: 0,
      forwardDistance: 0,
      backwardDistance: 0,
      segments: [],
    };
  }

  const roots = findVelocityRoots(preset, clampedT);
  const breaks = [0, ...roots, clampedT];
  const segments: MotionSegment[] = [];
  let forwardDistance = 0;
  let backwardDistance = 0;

  for (let i = 0; i < breaks.length - 1; i += 1) {
    const tStart = breaks[i];
    const tEnd = breaks[i + 1];
    const sStart = evaluatePosition(preset, tStart);
    const sEnd = evaluatePosition(preset, tEnd);
    const deltaS = sEnd - sStart;
    const forward = deltaS >= 0;

    if (forward) {
      forwardDistance += deltaS;
    } else {
      backwardDistance += Math.abs(deltaS);
    }

    segments.push({
      tStart,
      tEnd,
      sStart,
      sEnd,
      deltaS,
      forward,
    });
  }

  return {
    T: clampedT,
    velocityNow,
    netDisplacement,
    totalDistance: forwardDistance + backwardDistance,
    forwardDistance,
    backwardDistance,
    segments,
  };
}

export function sampleVelocityCurves(
  preset: NetChangePresetId,
  samples = 240,
): {
  vPoints: Array<{ x: number; y: number }>;
  absPoints: Array<{ x: number; y: number }>;
} {
  const vPoints: Array<{ x: number; y: number }> = [];
  const absPoints: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = NCT_T_MIN + (i / samples) * (NCT_T_MAX - NCT_T_MIN);
    const v = evaluateVelocity(preset, t);
    vPoints.push({ x: t, y: v });
    absPoints.push({ x: t, y: Math.abs(v) });
  }
  return { vPoints, absPoints };
}
