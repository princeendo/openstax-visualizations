import { clamp, type PlotTransform, type ViewportBounds } from '../shared/plot';

export type EulerPresetId = 'exp' | 'wave' | 'saddle';

export interface EulerPresetMeta {
  id: EulerPresetId;
  label: string;
  odeTex: string;
  shortTex: string;
  exactTex: string;
  defaultX0: number;
  defaultY0: number;
  defaultH: number;
}

export interface Point2D {
  x: number;
  y: number;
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

export interface EulerStepResult {
  points: Point2D[];
  steps: number;
  xEnd: number;
  yEulerEnd: number;
  yExactEnd: number;
  globalError: number;
}

export const EULER_BOUNDS: ViewportBounds = {
  xMin: -2.5,
  xMax: 4.0,
  yMin: -2.8,
  yMax: 3.4,
};

export const EULER_H_MIN = 0.1;
export const EULER_H_MAX = 1.0;

export const EULER_PRESETS: EulerPresetMeta[] = [
  {
    id: 'exp',
    label: "y' = 0.55y",
    odeTex: String.raw`y' = 0.55\,y`,
    shortTex: String.raw`y' = 0.55y`,
    exactTex: String.raw`y(x) = y_0\,e^{0.55(x - x_0)}`,
    defaultX0: 0,
    defaultY0: 0.35,
    defaultH: 0.8,
  },
  {
    id: 'wave',
    label: "y' = cos(x) - 0.3y",
    odeTex: String.raw`y' = \cos(x) - 0.3\,y`,
    shortTex: String.raw`y' = \cos x - 0.3y`,
    exactTex: String.raw`y_p(x) = \frac{0.3\cos x + \sin x}{1.09}`,
    defaultX0: -1.4,
    defaultY0: 0.5,
    defaultH: 0.9,
  },
  {
    id: 'saddle',
    label: "y' = x - y",
    odeTex: String.raw`y' = x - y`,
    shortTex: String.raw`y' = x - y`,
    exactTex: String.raw`y(x) = x - 1 + C\,e^{-(x - x_0)}`,
    defaultX0: -1.5,
    defaultY0: 1.5,
    defaultH: 0.5,
  },
];

const PRESET_MAP: Record<EulerPresetId, EulerPresetMeta> = {
  exp: EULER_PRESETS[0],
  wave: EULER_PRESETS[1],
  saddle: EULER_PRESETS[2],
};

export function getEulerPreset(id: EulerPresetId): EulerPresetMeta {
  return PRESET_MAP[id];
}

export function clampInitialPoint(x0: number, y0: number): { x0: number; y0: number } {
  return {
    x0: clamp(x0, EULER_BOUNDS.xMin + 0.2, EULER_BOUNDS.xMax - 1.0),
    y0: clamp(y0, EULER_BOUNDS.yMin + 0.2, EULER_BOUNDS.yMax - 0.2),
  };
}

export function clampStepSize(h: number): number {
  return clamp(Math.round(h * 100) / 100, EULER_H_MIN, EULER_H_MAX);
}

/** Evaluates f(x, y) for y' = f(x, y). */
export function evalSlope(presetId: EulerPresetId, x: number, y: number): number {
  switch (presetId) {
    case 'exp':
      return 0.55 * y;
    case 'wave':
      return Math.cos(x) - 0.3 * y;
    case 'saddle':
      return x - y;
  }
}

/** Evaluates exact analytic solution y(x) satisfying y(x0) = y0. */
export function evalExactSolution(
  presetId: EulerPresetId,
  x0: number,
  y0: number,
  x: number,
): number {
  switch (presetId) {
    case 'exp':
      return y0 * Math.exp(0.55 * (x - x0));
    case 'wave': {
      const part = (t: number) => (0.3 * Math.cos(t) + Math.sin(t)) / 1.09;
      return part(x) + (y0 - part(x0)) * Math.exp(-0.3 * (x - x0));
    }
    case 'saddle':
      return x - 1 + (y0 - x0 + 1) * Math.exp(-(x - x0));
  }
}

/** Classical 4th-order Runge-Kutta integrator for verification and general reference. */
export function integrateRK4(
  presetId: EulerPresetId,
  x0: number,
  y0: number,
  xEnd: number,
  steps = 200,
): number {
  if (steps <= 0 || xEnd === x0) return y0;
  const dt = (xEnd - x0) / steps;
  let x = x0;
  let y = y0;
  for (let i = 0; i < steps; i++) {
    const k1 = evalSlope(presetId, x, y);
    const k2 = evalSlope(presetId, x + 0.5 * dt, y + 0.5 * dt * k1);
    const k3 = evalSlope(presetId, x + 0.5 * dt, y + 0.5 * dt * k2);
    const k4 = evalSlope(presetId, x + dt, y + dt * k3);
    y += (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    x += dt;
  }
  return y;
}

/** Runs Euler's method forward from (x0, y0) with uniform step size h up to xLimit. */
export function computeEulerPath(
  presetId: EulerPresetId,
  x0: number,
  y0: number,
  stepH: number,
  xLimit = EULER_BOUNDS.xMax,
): EulerStepResult {
  const h = clampStepSize(stepH);
  const points: Point2D[] = [{ x: x0, y: y0 }];
  let x = x0;
  let y = y0;
  let steps = 0;

  while (x + h <= xLimit + 1e-6 && steps < 200) {
    const slope = evalSlope(presetId, x, y);
    y = y + h * slope;
    x = x + h;
    steps += 1;
    points.push({ x, y });
  }

  const xEnd = x;
  const yEulerEnd = y;
  const yExactEnd = evalExactSolution(presetId, x0, y0, xEnd);
  const globalError = Math.abs(yEulerEnd - yExactEnd);

  return {
    points,
    steps,
    xEnd,
    yEulerEnd,
    yExactEnd,
    globalError,
  };
}

/** Samples exact solution over [xStart, xEnd]. */
export function sampleExactCurve(
  presetId: EulerPresetId,
  x0: number,
  y0: number,
  xStart: number,
  xEnd: number,
  steps = 160,
): Point2D[] {
  if (xEnd <= xStart) return [{ x: xStart, y: evalExactSolution(presetId, x0, y0, xStart) }];
  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = xStart + (i / steps) * (xEnd - xStart);
    pts.push({ x, y: evalExactSolution(presetId, x0, y0, x) });
  }
  return pts;
}

/** Builds direction field tick segments in screen coordinates. */
export function buildDirectionField(
  presetId: EulerPresetId,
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
      const slope = evalSlope(presetId, wx, wy);
      const sx = toScreenX(wx);
      const sy = toScreenY(wy);

      const dxScreen = scaleX;
      const dyScreen = -slope * scaleY;
      const norm = Math.hypot(dxScreen, dyScreen) || 1;
      const ux = (dxScreen / norm) * halfLenPx;
      const uy = (dyScreen / norm) * halfLenPx;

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
