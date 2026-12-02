import { clamp, type ViewportBounds } from '../shared/plot';

export type ParametricPresetId = 'lissajous' | 'cycloid' | 'loop-cubic' | 'ellipse';
export type LissajousRatioId = '2:3' | '3:4' | '1:2';

export interface ParametricCurveParams {
  ratio: LissajousRatioId;
  delta: number;
}

export interface ParametricPresetMeta {
  id: ParametricPresetId;
  label: string;
  formulaTex: string;
  tMin: number;
  tMax: number;
  defaultT: number;
  viewport: ViewportBounds;
}

export const MAIN_PLOT_WIDTH = 800;
export const MAIN_PLOT_HEIGHT = 338;
const ASPECT_RATIO = MAIN_PLOT_WIDTH / MAIN_PLOT_HEIGHT; // ~2.36686

function balancedViewport(yMin: number, yMax: number, xCenter = 0): ViewportBounds {
  const ySpan = yMax - yMin;
  const xHalf = (ySpan * ASPECT_RATIO) / 2;
  return {
    xMin: xCenter - xHalf,
    xMax: xCenter + xHalf,
    yMin,
    yMax,
  };
}

export const PARAMETRIC_PRESETS: ParametricPresetMeta[] = [
  {
    id: 'lissajous',
    label: 'Lissajous',
    formulaTex: String.raw`x = 2.4\sin(at+\delta),\; y = 2\sin(bt)`,
    tMin: 0,
    tMax: 2 * Math.PI,
    defaultT: 1.4 * Math.PI,
    viewport: balancedViewport(-2.5, 2.5, 0),
  },
  {
    id: 'cycloid',
    label: 'Cycloid',
    formulaTex: String.raw`x = t - \sin t,\; y = 1 - \cos t`,
    tMin: 0,
    tMax: 4 * Math.PI,
    defaultT: 2 * Math.PI,
    viewport: balancedViewport(-1.5, 4.5, 2 * Math.PI),
  },
  {
    id: 'loop-cubic',
    label: 'Cubic Loop',
    formulaTex: String.raw`x = t^2 - 1.8,\; y = t^3 - 2.2t`,
    tMin: -1.9,
    tMax: 1.9,
    defaultT: Math.sqrt(2.2),
    viewport: balancedViewport(-3.0, 3.0, 0),
  },
  {
    id: 'ellipse',
    label: 'Ellipse',
    formulaTex: String.raw`x = 2.8\cos t,\; y = 1.8\sin t`,
    tMin: 0,
    tMax: 2 * Math.PI,
    defaultT: Math.PI / 3,
    viewport: balancedViewport(-2.4, 2.4, 0),
  },
];

export function getParametricPreset(id: ParametricPresetId): ParametricPresetMeta {
  return PARAMETRIC_PRESETS.find((p) => p.id === id) ?? PARAMETRIC_PRESETS[0];
}

export function parseLissajousRatio(ratio: LissajousRatioId): { a: number; b: number } {
  if (ratio === '3:4') return { a: 3, b: 4 };
  if (ratio === '1:2') return { a: 1, b: 2 };
  return { a: 2, b: 3 };
}

export function evaluateParametricPoint(
  preset: ParametricPresetId,
  t: number,
  params: ParametricCurveParams,
): { x: number; y: number } {
  if (preset === 'lissajous') {
    const { a, b } = parseLissajousRatio(params.ratio);
    return {
      x: 2.4 * Math.sin(a * t + params.delta),
      y: 2.0 * Math.sin(b * t),
    };
  }
  if (preset === 'cycloid') {
    return {
      x: t - Math.sin(t),
      y: 1 - Math.cos(t),
    };
  }
  if (preset === 'loop-cubic') {
    return {
      x: t * t - 1.8,
      y: t * t * t - 2.2 * t,
    };
  }
  return {
    x: 2.8 * Math.cos(t),
    y: 1.8 * Math.sin(t),
  };
}

export function sampleParametricTrajectory(
  preset: ParametricPresetId,
  tStart: number,
  tEnd: number,
  params: ParametricCurveParams,
  samples = 280,
): Array<{ t: number; x: number; y: number }> {
  const pts: Array<{ t: number; x: number; y: number }> = [];
  if (tEnd <= tStart) {
    const pt = evaluateParametricPoint(preset, tStart, params);
    return [{ t: tStart, x: pt.x, y: pt.y }];
  }
  for (let i = 0; i <= samples; i++) {
    const t = tStart + ((tEnd - tStart) * i) / samples;
    const pt = evaluateParametricPoint(preset, t, params);
    pts.push({ t, x: pt.x, y: pt.y });
  }
  return pts;
}

/**
 * Finds the parameter t nearest to pointer (wx, wy), gently favoring continuity near currentT
 * when two branches cross (such as the cubic loop or Lissajous figure).
 */
export function findNearestParametricT(
  preset: ParametricPresetId,
  wx: number,
  wy: number,
  currentT: number,
  params: ParametricCurveParams,
): number {
  const meta = getParametricPreset(preset);
  const tSpan = meta.tMax - meta.tMin;
  const samples = 360;
  let bestT = clamp(currentT, meta.tMin, meta.tMax);
  let bestScore = Infinity;

  for (let i = 0; i <= samples; i++) {
    const t = meta.tMin + (tSpan * i) / samples;
    const pt = evaluateParametricPoint(preset, t, params);
    const distSq = (pt.x - wx) * (pt.x - wx) + (pt.y - wy) * (pt.y - wy);
    const dtNorm = Math.abs(t - currentT) / tSpan;
    const score = distSq + 0.08 * dtNorm * dtNorm;
    if (score < bestScore) {
      bestScore = score;
      bestT = t;
    }
  }
  return bestT;
}

export function getTimeStripViewport(
  preset: ParametricPresetId,
  params: ParametricCurveParams,
): ViewportBounds {
  const meta = getParametricPreset(preset);
  if (preset === 'cycloid') {
    return { xMin: meta.tMin, xMax: meta.tMax, yMin: -0.6, yMax: 13.5 };
  }
  if (preset === 'loop-cubic') {
    return { xMin: meta.tMin, xMax: meta.tMax, yMin: -3.2, yMax: 3.2 };
  }
  void params;
  return { xMin: meta.tMin, xMax: meta.tMax, yMin: -3.2, yMax: 3.2 };
}

export const CUBIC_LOOP_CROSSING_X = 0.4;
export const CUBIC_LOOP_CROSSING_T = Math.sqrt(2.2);
