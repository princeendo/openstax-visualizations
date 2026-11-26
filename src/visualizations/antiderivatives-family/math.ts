import { clamp, type PlotTransform, type ViewportBounds } from '../shared/plot';

export type AntiderivativePresetId = 'parabola' | 'sine' | 'cubic' | 'exp';

export interface AntiderivativePresetMeta {
  id: AntiderivativePresetId;
  label: string;
  fTex: string;
  familyTex: string;
  shortTex: string;
  defaultX0: number;
  defaultY0: number;
}

export interface SlopeSegment {
  wx: number;
  wy: number;
  slope: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const ANTIDERIVATIVE_BOUNDS: ViewportBounds = {
  xMin: -3.4,
  xMax: 3.4,
  yMin: -3.2,
  yMax: 3.6,
};

export const GHOST_CONSTANTS = [-2, -1, 0, 1, 2] as const;

export const ANTIDERIVATIVE_PRESETS: AntiderivativePresetMeta[] = [
  {
    id: 'parabola',
    label: 'f(x) = x',
    fTex: String.raw`f(x) = x`,
    familyTex: String.raw`F(x) = \tfrac{1}{2}x^2 + C`,
    shortTex: String.raw`f(x) = x`,
    defaultX0: 1.0,
    defaultY0: 1.5,
  },
  {
    id: 'sine',
    label: 'f(x) = cos(x)',
    fTex: String.raw`f(x) = \cos(x)`,
    familyTex: String.raw`F(x) = \sin(x) + C`,
    shortTex: String.raw`f(x) = \cos x`,
    defaultX0: 0.5,
    defaultY0: 1.2,
  },
  {
    id: 'cubic',
    label: 'f(x) = 0.75x² − 1',
    fTex: String.raw`f(x) = 0.75x^2 - 1`,
    familyTex: String.raw`F(x) = 0.25x^3 - x + C`,
    shortTex: String.raw`0.75x^2 - 1`,
    defaultX0: 1.2,
    defaultY0: 0.4,
  },
  {
    id: 'exp',
    label: 'f(x) = 0.7 e^(0.5x)',
    fTex: String.raw`f(x) = 0.7\,e^{0.5x}`,
    familyTex: String.raw`F(x) = 1.4\,e^{0.5x} + C`,
    shortTex: String.raw`0.7\,e^{0.5x}`,
    defaultX0: 0,
    defaultY0: 1.0,
  },
];

const PRESET_MAP: Record<AntiderivativePresetId, AntiderivativePresetMeta> = {
  parabola: ANTIDERIVATIVE_PRESETS[0],
  sine: ANTIDERIVATIVE_PRESETS[1],
  cubic: ANTIDERIVATIVE_PRESETS[2],
  exp: ANTIDERIVATIVE_PRESETS[3],
};

export function getAntiderivativePreset(
  presetId: AntiderivativePresetId,
): AntiderivativePresetMeta {
  return PRESET_MAP[presetId];
}

export function evalDerivative(presetId: AntiderivativePresetId, x: number): number {
  switch (presetId) {
    case 'parabola':
      return x;
    case 'sine':
      return Math.cos(x);
    case 'cubic':
      return 0.75 * x * x - 1;
    case 'exp':
      return 0.7 * Math.exp(0.5 * x);
  }
}

export function evalBaseAntiderivative(presetId: AntiderivativePresetId, x: number): number {
  switch (presetId) {
    case 'parabola':
      return 0.5 * x * x;
    case 'sine':
      return Math.sin(x);
    case 'cubic':
      return 0.25 * x * x * x - x;
    case 'exp':
      return 1.4 * Math.exp(0.5 * x);
  }
}

export function computeConstantC(
  presetId: AntiderivativePresetId,
  x0: number,
  y0: number,
): number {
  return y0 - evalBaseAntiderivative(presetId, x0);
}

export function evalAntiderivative(
  presetId: AntiderivativePresetId,
  x: number,
  constantC: number,
): number {
  return evalBaseAntiderivative(presetId, x) + constantC;
}

export function sampleAntiderivativeCurve(
  presetId: AntiderivativePresetId,
  constantC: number,
  xMin = ANTIDERIVATIVE_BOUNDS.xMin,
  xMax = ANTIDERIVATIVE_BOUNDS.xMax,
  steps = 160,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const x = xMin + (i / steps) * (xMax - xMin);
    pts.push({ x, y: evalAntiderivative(presetId, x, constantC) });
  }
  return pts;
}

export function buildSlopeFieldSegments(
  presetId: AntiderivativePresetId,
  transform: PlotTransform,
  cols = 15,
  rows = 13,
  halfLenPx = 10,
): SlopeSegment[] {
  const { bounds, width, height, toScreenX, toScreenY } = transform;
  const xSpan = bounds.xMax - bounds.xMin;
  const ySpan = bounds.yMax - bounds.yMin;
  const scaleX = width / xSpan;
  const scaleY = height / ySpan;

  const segments: SlopeSegment[] = [];
  for (let c = 0; c < cols; c++) {
    const wx = bounds.xMin + ((c + 0.5) / cols) * xSpan;
    const slope = evalDerivative(presetId, wx);
    const dxScreen = scaleX;
    const dyScreen = -slope * scaleY;
    const norm = Math.hypot(dxScreen, dyScreen) || 1;
    const ux = (dxScreen / norm) * halfLenPx;
    const uy = (dyScreen / norm) * halfLenPx;

    for (let r = 0; r < rows; r++) {
      const wy = bounds.yMin + ((r + 0.5) / rows) * ySpan;
      const sx = toScreenX(wx);
      const sy = toScreenY(wy);
      segments.push({
        wx,
        wy,
        slope,
        x1: sx - ux,
        y1: sy - uy,
        x2: sx + ux,
        y2: sy + uy,
      });
    }
  }
  return segments;
}

export function clampInitialPoint(x0: number, y0: number): { x0: number; y0: number } {
  return {
    x0: clamp(x0, ANTIDERIVATIVE_BOUNDS.xMin + 0.2, ANTIDERIVATIVE_BOUNDS.xMax - 0.2),
    y0: clamp(y0, ANTIDERIVATIVE_BOUNDS.yMin + 0.2, ANTIDERIVATIVE_BOUNDS.yMax - 0.2),
  };
}
