import { clamp, type PlotTransform, type ViewportBounds } from '../shared/plot';

export type DiffEqBasicsPresetId = 'exp-growth' | 'circle-slope' | 'linear-decay';

export interface DiffEqBasicsPresetMeta {
  id: DiffEqBasicsPresetId;
  label: string;
  odeTex: string;
  shortTex: string;
  generalFamilyTex: string;
  defaultX0: number;
  defaultY0: number;
}

export interface SlopeSegment {
  wx: number;
  wy: number;
  slope: number | null;
  isVertical: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export const DIFF_EQ_BASICS_BOUNDS: ViewportBounds = {
  xMin: -3.2,
  xMax: 3.2,
  yMin: -3.0,
  yMax: 3.0,
};

export const DIFF_EQ_BASICS_PRESETS: DiffEqBasicsPresetMeta[] = [
  {
    id: 'exp-growth',
    label: "y' = 0.6y",
    odeTex: String.raw`y' = 0.6\,y`,
    shortTex: String.raw`y' = 0.6y`,
    generalFamilyTex: String.raw`y(x) = C\,e^{0.6x}`,
    defaultX0: 0,
    defaultY0: 1.0,
  },
  {
    id: 'circle-slope',
    label: "y' = -x/y",
    odeTex: String.raw`y' = -\frac{x}{y}`,
    shortTex: String.raw`y' = -x/y`,
    generalFamilyTex: String.raw`x^2 + y^2 = R^2`,
    defaultX0: 1.2,
    defaultY0: 1.6,
  },
  {
    id: 'linear-decay',
    label: "y' = -y + x",
    odeTex: String.raw`y' = -y + x`,
    shortTex: String.raw`y' = -y + x`,
    generalFamilyTex: String.raw`y(x) = x - 1 + C\,e^{-x}`,
    defaultX0: -1.4,
    defaultY0: 1.6,
  },
];

const PRESET_MAP: Record<DiffEqBasicsPresetId, DiffEqBasicsPresetMeta> = {
  'exp-growth': DIFF_EQ_BASICS_PRESETS[0],
  'circle-slope': DIFF_EQ_BASICS_PRESETS[1],
  'linear-decay': DIFF_EQ_BASICS_PRESETS[2],
};

export function getDiffEqBasicsPreset(id: DiffEqBasicsPresetId): DiffEqBasicsPresetMeta {
  return PRESET_MAP[id];
}

export function clampInitialPoint(
  presetId: DiffEqBasicsPresetId,
  x0: number,
  y0: number,
): { x0: number; y0: number } {
  const cx = clamp(x0, DIFF_EQ_BASICS_BOUNDS.xMin + 0.2, DIFF_EQ_BASICS_BOUNDS.xMax - 0.2);
  let cy = clamp(y0, DIFF_EQ_BASICS_BOUNDS.yMin + 0.2, DIFF_EQ_BASICS_BOUNDS.yMax - 0.2);

  if (presetId === 'circle-slope') {
    if (Math.abs(cy) < 0.15) {
      cy = cy >= 0 ? 0.15 : -0.15;
    }
  } else if (presetId === 'exp-growth') {
    if (Math.abs(cy) < 0.06) {
      cy = 0;
    }
  }

  return { x0: cx, y0: cy };
}

/** Evaluates RHS F(x, y) of y' = F(x, y). Returns null where undefined (y = 0 for circle-slope). */
export function evalFieldSlope(
  presetId: DiffEqBasicsPresetId,
  x: number,
  y: number,
): number | null {
  switch (presetId) {
    case 'exp-growth':
      return 0.6 * y;
    case 'circle-slope':
      if (Math.abs(y) < 1e-6) return null;
      return -x / y;
    case 'linear-decay':
      return -y + x;
  }
}

/** Evaluates the unique solution y(x) passing through (x0, y0), or null outside its domain. */
export function evalSolution(
  presetId: DiffEqBasicsPresetId,
  x0: number,
  y0: number,
  x: number,
): number | null {
  switch (presetId) {
    case 'exp-growth':
      return y0 * Math.exp(0.6 * (x - x0));
    case 'circle-slope': {
      const rSq = x0 * x0 + y0 * y0;
      const diff = rSq - x * x;
      if (diff < -1e-9) return null;
      const mag = Math.sqrt(Math.max(0, diff));
      return y0 >= 0 ? mag : -mag;
    }
    case 'linear-decay':
      return x - 1 + (y0 - x0 + 1) * Math.exp(-(x - x0));
  }
}

/** Evaluates LHS y'(x) analytically from the solution formula, or null where vertical/undefined. */
export function evalSolutionDerivative(
  presetId: DiffEqBasicsPresetId,
  x0: number,
  y0: number,
  x: number,
): number | null {
  switch (presetId) {
    case 'exp-growth':
      return 0.6 * y0 * Math.exp(0.6 * (x - x0));
    case 'circle-slope': {
      const y = evalSolution(presetId, x0, y0, x);
      if (y === null || Math.abs(y) < 1e-6) return null;
      return -x / y;
    }
    case 'linear-decay':
      return 1 - (y0 - x0 + 1) * Math.exp(-(x - x0));
  }
}

/** Samples the unique solution through (x0, y0) across the viewport. */
export function sampleSolutionCurve(
  presetId: DiffEqBasicsPresetId,
  x0: number,
  y0: number,
  bounds: ViewportBounds = DIFF_EQ_BASICS_BOUNDS,
  steps = 180,
): Point2D[] {
  if (presetId === 'circle-slope') {
    const r = Math.hypot(x0, y0);
    if (r < 1e-6) return [];
    const pts: Point2D[] = [];
    const sign = y0 >= 0 ? 1 : -1;
    for (let i = 0; i <= steps; i++) {
      // Trace left-to-right from x = -r to x = +r
      const theta = Math.PI - (i / steps) * Math.PI;
      pts.push({
        x: r * Math.cos(theta),
        y: sign * r * Math.sin(theta),
      });
    }
    return pts;
  }

  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = bounds.xMin + (i / steps) * (bounds.xMax - bounds.xMin);
    const y = evalSolution(presetId, x0, y0, x);
    if (y !== null && Number.isFinite(y)) {
      pts.push({ x, y });
    }
  }
  return pts;
}

/** Builds 5 representative ghost family curves for visual context. */
export function buildGhostFamilyCurves(
  presetId: DiffEqBasicsPresetId,
  bounds: ViewportBounds = DIFF_EQ_BASICS_BOUNDS,
): Array<{ id: string; points: Point2D[] }> {
  switch (presetId) {
    case 'exp-growth': {
      const params = [-1.5, -0.6, 0, 0.6, 1.5];
      return params.map((c) => ({
        id: `exp-${c}`,
        points: sampleSolutionCurve('exp-growth', 0, c, bounds, 140),
      }));
    }
    case 'circle-slope': {
      const radii = [0.6, 1.2, 1.8, 2.4, 2.9];
      return radii.map((r) => {
        const pts: Point2D[] = [];
        const steps = 120;
        for (let i = 0; i <= steps; i++) {
          const theta = (i / steps) * Math.PI * 2;
          pts.push({ x: r * Math.cos(theta), y: r * Math.sin(theta) });
        }
        return { id: `circle-${r}`, points: pts };
      });
    }
    case 'linear-decay': {
      const constants = [-2, -1, 0, 1, 2];
      return constants.map((c) => ({
        id: `lin-${c}`,
        points: sampleSolutionCurve('linear-decay', 0, c - 1, bounds, 140),
      }));
    }
  }
}

/** Builds slope field tick segments in screen coordinates. */
export function buildSlopeFieldSegments(
  presetId: DiffEqBasicsPresetId,
  transform: PlotTransform,
  cols = 15,
  rows = 13,
  halfLenPx = 9.5,
): SlopeSegment[] {
  const { bounds, width, height, toScreenX, toScreenY } = transform;
  const xSpan = bounds.xMax - bounds.xMin;
  const ySpan = bounds.yMax - bounds.yMin;
  const scaleX = width / xSpan;
  const scaleY = height / ySpan;

  const segments: SlopeSegment[] = [];
  for (let c = 0; c < cols; c++) {
    const wx = bounds.xMin + ((c + 0.5) / cols) * xSpan;
    for (let r = 0; r < rows; r++) {
      const wy = bounds.yMin + ((r + 0.5) / rows) * ySpan;
      const sx = toScreenX(wx);
      const sy = toScreenY(wy);
      const slope = evalFieldSlope(presetId, wx, wy);

      if (slope === null) {
        if (presetId === 'circle-slope' && Math.abs(wx) > 1e-4) {
          segments.push({
            wx,
            wy,
            slope: null,
            isVertical: true,
            x1: sx,
            y1: sy - halfLenPx,
            x2: sx,
            y2: sy + halfLenPx,
          });
        }
        continue;
      }

      const dxScreen = scaleX;
      const dyScreen = -slope * scaleY;
      const norm = Math.hypot(dxScreen, dyScreen) || 1;
      const ux = (dxScreen / norm) * halfLenPx;
      const uy = (dyScreen / norm) * halfLenPx;

      segments.push({
        wx,
        wy,
        slope,
        isVertical: false,
        x1: sx - ux,
        y1: sy - uy,
        x2: sx + ux,
        y2: sy + uy,
      });
    }
  }

  return segments;
}

/** Computes a fixed screen-length tangent segment centered at (x0, y0). */
export function buildScreenTangentSegment(
  x0: number,
  y0: number,
  slope: number | null,
  transform: PlotTransform,
  halfLenPx = 72,
): { x1: number; y1: number; x2: number; y2: number } {
  const sx = transform.toScreenX(x0);
  const sy = transform.toScreenY(y0);

  if (slope === null || !Number.isFinite(slope)) {
    return { x1: sx, y1: sy - halfLenPx, x2: sx, y2: sy + halfLenPx };
  }

  const xSpan = transform.bounds.xMax - transform.bounds.xMin;
  const ySpan = transform.bounds.yMax - transform.bounds.yMin;
  const scaleX = transform.width / xSpan;
  const scaleY = transform.height / ySpan;

  const dxScreen = scaleX;
  const dyScreen = -slope * scaleY;
  const norm = Math.hypot(dxScreen, dyScreen) || 1;
  const ux = (dxScreen / norm) * halfLenPx;
  const uy = (dyScreen / norm) * halfLenPx;

  return {
    x1: sx - ux,
    y1: sy - uy,
    x2: sx + ux,
    y2: sy + uy,
  };
}

/** Follow the connected visible part of the candidate, stopping before a singularity. */
export function trialPath(id: DiffEqBasicsPresetId, x0: number, y0: number, straight: boolean) {
  const initial = evalFieldSlope(id, x0, y0)!;
  function at(i: number) {
    const x = x0 + i / 100;
    const y = straight ? y0 + initial * (x - x0) : evalSolution(id, x0, y0, x);
    if (y === null || Math.abs(x) > 3.06 || Math.abs(y) > 2.86) return null;
    const slope = straight ? initial : evalSolutionDerivative(id, x0, y0, x);
    if (slope === null) return null;
    return { x, y, slope, required: evalFieldSlope(id, x, y) };
  }
  const points = [at(0)!];
  for (const direction of [-1, 1]) {
    for (let i = direction; ; i += direction) {
      const p = at(i);
      if (!p) break;
      if (direction < 0) points.unshift(p);
      else points.push(p);
    }
  }
  return points;
}
