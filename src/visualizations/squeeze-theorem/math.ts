import type { ViewportBounds } from '../shared/plot';

export type SqueezePresetId = 'quadratic-squeeze' | 'linear-squeeze' | 'unsqueezed';

export interface SqueezePresetMeta {
  id: SqueezePresetId;
  label: string;
  fTex: string;
  gTex: string;
  hTex: string;
  pinchesToZero: boolean;
  description: string;
}

export interface SqueezeEvaluation {
  x: number;
  g: number;
  f: number | null;
  h: number;
  sandwiched: boolean;
}

export interface SqueezeSampleSet {
  leftF: Array<{ x: number; y: number }>;
  rightF: Array<{ x: number; y: number }>;
  lowerG: Array<{ x: number; y: number }>;
  upperH: Array<{ x: number; y: number }>;
}

export const SQUEEZE_PRESETS: SqueezePresetMeta[] = [
  {
    id: 'quadratic-squeeze',
    label: 'x² sin(1/x)',
    fTex: String.raw`f(x) = x^2\sin\!\left(\tfrac{1}{x}\right)`,
    gTex: String.raw`g(x) = -x^2`,
    hTex: String.raw`h(x) = +x^2`,
    pinchesToZero: true,
    description: 'Both envelopes ±x² squeeze tightly to 0 at the origin, forcing f(x) → 0.',
  },
  {
    id: 'linear-squeeze',
    label: '|x| sin(1/x)',
    fTex: String.raw`f(x) = |x|\sin\!\left(\tfrac{1}{x}\right)`,
    gTex: String.raw`g(x) = -|x|`,
    hTex: String.raw`h(x) = +|x|`,
    pinchesToZero: true,
    description: 'Linear V-shaped envelopes ±|x| pinch at (0, 0), so the oscillation still dampens to 0.',
  },
  {
    id: 'unsqueezed',
    label: 'sin(1/x) (Unsqueezed)',
    fTex: String.raw`f(x) = \sin\!\left(\tfrac{1}{x}\right)`,
    gTex: String.raw`g(x) = -1`,
    hTex: String.raw`h(x) = +1`,
    pinchesToZero: false,
    description: 'Envelopes −1 and +1 never meet at x = 0, leaving room for endless full-height oscillation.',
  },
];

const BASE_HALF_X = 1.6;
const BASE_HALF_Y = 1.15;
const ZERO_TOL = 1e-9;

export function getSqueezePreset(id: SqueezePresetId): SqueezePresetMeta {
  return SQUEEZE_PRESETS.find((preset) => preset.id === id) ?? SQUEEZE_PRESETS[0];
}

/** Computes viewport centered on (0, 0) for zoom in [1, 25]. */
export function computeSqueezeViewport(
  preset: SqueezePresetId,
  zoom: number,
): ViewportBounds {
  const safeZoom = Math.min(25, Math.max(1, zoom));
  const halfX = BASE_HALF_X / safeZoom;
  // Keep ±1 envelopes visible on unsqueezed while zooming horizontally into x = 0
  const halfY = preset === 'unsqueezed' ? 1.25 : BASE_HALF_Y / safeZoom;

  return {
    xMin: -halfX,
    xMax: halfX,
    yMin: -halfY,
    yMax: halfY,
  };
}

/** Evaluates g(x) <= f(x) <= h(x) at a given x. */
export function evaluateSqueeze(preset: SqueezePresetId, x: number): SqueezeEvaluation {
  const atZero = Math.abs(x) < ZERO_TOL;

  switch (preset) {
    case 'quadratic-squeeze': {
      const env = x * x;
      const g = env === 0 ? 0 : -env;
      const h = env;
      const f = atZero ? null : env * Math.sin(1 / x);
      const sandwiched = f === null ? true : g - 1e-12 <= f && f <= h + 1e-12;
      return { x, g, f, h, sandwiched };
    }
    case 'linear-squeeze': {
      const env = Math.abs(x);
      const g = env === 0 ? 0 : -env;
      const h = env;
      const f = atZero ? null : env * Math.sin(1 / x);
      const sandwiched = f === null ? true : g - 1e-12 <= f && f <= h + 1e-12;
      return { x, g, f, h, sandwiched };
    }
    case 'unsqueezed': {
      const g = -1;
      const h = 1;
      const f = atZero ? null : Math.sin(1 / x);
      const sandwiched = f === null ? true : g - 1e-12 <= f && f <= h + 1e-12;
      return { x, g, f, h, sandwiched };
    }
  }
}

/**
 * Generates adaptive samples denser near x = 0 (default 600 points for f(x))
 * plus smooth envelope samples for g(x) and h(x).
 */
export function sampleSqueezePoints(
  preset: SqueezePresetId,
  bounds: ViewportBounds,
  fSampleCount = 600,
  envelopeCount = 160,
): SqueezeSampleSet {
  const halfSamples = Math.max(40, Math.floor(fSampleCount / 2));
  const power = 2.2;
  const minFrac = 1e-3;

  const leftF: Array<{ x: number; y: number }> = [];
  const rightF: Array<{ x: number; y: number }> = [];

  for (let i = halfSamples; i >= 1; i -= 1) {
    const u = i / halfSamples;
    const x = bounds.xMin * Math.max(minFrac, Math.pow(u, power));
    const ev = evaluateSqueeze(preset, x);
    if (ev.f !== null) leftF.push({ x, y: ev.f });
  }

  for (let i = 1; i <= halfSamples; i += 1) {
    const u = i / halfSamples;
    const x = bounds.xMax * Math.max(minFrac, Math.pow(u, power));
    const ev = evaluateSqueeze(preset, x);
    if (ev.f !== null) rightF.push({ x, y: ev.f });
  }

  const lowerG: Array<{ x: number; y: number }> = [];
  const upperH: Array<{ x: number; y: number }> = [];
  const envSteps = Math.max(32, envelopeCount);

  for (let i = 0; i <= envSteps; i += 1) {
    const x = bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / envSteps;
    const ev = evaluateSqueeze(preset, x);
    lowerG.push({ x, y: ev.g });
    upperH.push({ x, y: ev.h });
  }

  return { leftF, rightF, lowerG, upperH };
}
