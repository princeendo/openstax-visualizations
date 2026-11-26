import type { ViewportBounds } from '../shared/plot';

export type LimitPresetId = 'hole' | 'jump' | 'asymptote' | 'oscillate';

export interface LimitPresetMeta {
  id: LimitPresetId;
  label: string;
  formulaTex: string;
  description: string;
}

export interface LimitSummary {
  leftLimit: number | '-inf' | '+inf';
  rightLimit: number | '-inf' | '+inf';
  limitValue: number | null;
  limitExists: boolean;
  functionValue: number | null;
  isContinuousAtAnchor: boolean;
  hasDraggableDot: boolean;
  openCircles: number[];
}

export const ANCHOR_X = 1;

export const LIMIT_VIEWPORT: ViewportBounds = {
  xMin: -2.5,
  xMax: 4.5,
  yMin: -1.5,
  yMax: 4.8,
};

export const LIMIT_PRESETS: LimitPresetMeta[] = [
  {
    id: 'hole',
    label: 'Removable Hole',
    formulaTex: String.raw`f(x) = \frac{x^2 - 1}{x - 1}`,
    description: 'Undefined by the fraction at x = 1, yet both sides approach 2 regardless of where the dot sits.',
  },
  {
    id: 'jump',
    label: 'Jump Discontinuity',
    formulaTex: String.raw`f(x) = \begin{cases} 0.8x + 0.5 & x < 1 \\ 0.4x + 2.4 & x > 1 \end{cases}`,
    description: 'Left and right sides head to different heights (1.3 vs 2.8), so the two-sided limit does not exist.',
  },
  {
    id: 'asymptote',
    label: 'Vertical Asymptote',
    formulaTex: String.raw`f(x) = \frac{0.6}{x - 1} + 1`,
    description: 'As x approaches 1, f(x) plunges toward −∞ on the left and shoots toward +∞ on the right.',
  },
  {
    id: 'oscillate',
    label: 'Continuous Curve',
    formulaTex: String.raw`f(x) = 0.5x^2 + 1.5`,
    description: 'Smooth and unbroken: both one-sided limits match f(1) = 2.0.',
  },
];

const ANCHOR_TOL = 1e-7;
const CONTINUITY_DOT_TOL = 0.03;

export function getLimitPreset(id: LimitPresetId): LimitPresetMeta {
  return LIMIT_PRESETS.find((preset) => preset.id === id) ?? LIMIT_PRESETS[0];
}

/** Evaluates f(x) for the given preset, using dotY as f(1) on hole/jump presets. */
export function evaluateLimitFunction(
  preset: LimitPresetId,
  x: number,
  dotY = 2,
): number | null {
  const atAnchor = Math.abs(x - ANCHOR_X) < ANCHOR_TOL;

  switch (preset) {
    case 'hole':
      return atAnchor ? dotY : x + 1;
    case 'jump':
      if (atAnchor) return dotY;
      return x < ANCHOR_X ? 0.8 * x + 0.5 : 0.4 * x + 2.4;
    case 'asymptote':
      if (Math.abs(x - ANCHOR_X) < 1e-5) return null;
      return 0.6 / (x - ANCHOR_X) + 1;
    case 'oscillate':
      return 0.5 * x * x + 1.5;
  }
}

/** Summarizes one-sided limits, overall limit, and continuity at x = 1. */
export function getLimitSummary(preset: LimitPresetId, dotY: number): LimitSummary {
  switch (preset) {
    case 'hole':
      return {
        leftLimit: 2,
        rightLimit: 2,
        limitValue: 2,
        limitExists: true,
        functionValue: dotY,
        isContinuousAtAnchor: Math.abs(dotY - 2) < CONTINUITY_DOT_TOL,
        hasDraggableDot: true,
        openCircles: [2],
      };
    case 'jump':
      return {
        leftLimit: 1.3,
        rightLimit: 2.8,
        limitValue: null,
        limitExists: false,
        functionValue: dotY,
        isContinuousAtAnchor: false,
        hasDraggableDot: true,
        openCircles: [1.3, 2.8],
      };
    case 'asymptote':
      return {
        leftLimit: '-inf',
        rightLimit: '+inf',
        limitValue: null,
        limitExists: false,
        functionValue: null,
        isContinuousAtAnchor: false,
        hasDraggableDot: false,
        openCircles: [],
      };
    case 'oscillate':
      return {
        leftLimit: 2,
        rightLimit: 2,
        limitValue: 2,
        limitExists: true,
        functionValue: 2,
        isContinuousAtAnchor: true,
        hasDraggableDot: false,
        openCircles: [],
      };
  }
}

/** Samples left and right curve branches separately around x = 1. */
export function sampleLimitBranches(
  preset: LimitPresetId,
  xMin = LIMIT_VIEWPORT.xMin,
  xMax = LIMIT_VIEWPORT.xMax,
  stepsPerSide = 120,
): { leftPoints: Array<{ x: number; y: number }>; rightPoints: Array<{ x: number; y: number }> } {
  const gap = preset === 'asymptote' ? 0.015 : 1e-4;
  const leftEnd = Math.max(xMin, ANCHOR_X - gap);
  const rightStart = Math.min(xMax, ANCHOR_X + gap);

  const leftPoints: Array<{ x: number; y: number }> = [];
  const rightPoints: Array<{ x: number; y: number }> = [];

  if (leftEnd > xMin) {
    for (let i = 0; i <= stepsPerSide; i += 1) {
      const x = xMin + ((leftEnd - xMin) * i) / stepsPerSide;
      const y = evaluateLimitFunction(preset, x);
      if (y !== null && Number.isFinite(y)) {
        leftPoints.push({ x, y });
      }
    }
  }

  if (xMax > rightStart) {
    for (let i = 0; i <= stepsPerSide; i += 1) {
      const x = rightStart + ((xMax - rightStart) * i) / stepsPerSide;
      const y = evaluateLimitFunction(preset, x);
      if (y !== null && Number.isFinite(y)) {
        rightPoints.push({ x, y });
      }
    }
  }

  return { leftPoints, rightPoints };
}
