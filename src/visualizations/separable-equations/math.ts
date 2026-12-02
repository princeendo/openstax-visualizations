import { clamp, type PlotTransform, type ViewportBounds } from '../shared/plot';

export type SeparablePresetId = 'equilibrium-band' | 'blow-up' | 'sine-sep';

export interface SeparablePresetMeta {
  id: SeparablePresetId;
  label: string;
  odeTex: string;
  shortTex: string;
  separatedTex: string;
  equilibria: number[];
  defaultX0: number;
  defaultY0: number;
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

export interface DomainInfo {
  xMinDomain: number;
  xMaxDomain: number;
  asymptotes: number[];
  isEquilibrium: boolean;
}

export const SEPARABLE_BOUNDS: ViewportBounds = {
  xMin: -3.0,
  xMax: 3.5,
  yMin: -2.5,
  yMax: 3.5,
};

export const SEPARABLE_PRESETS: SeparablePresetMeta[] = [
  {
    id: 'equilibrium-band',
    label: "y' = y(2 - y)",
    odeTex: String.raw`y' = y(2 - y)`,
    shortTex: String.raw`y' = y(2-y)`,
    separatedTex: String.raw`\frac{dy}{y(2-y)} = dx`,
    equilibria: [0, 2],
    defaultX0: 0,
    defaultY0: 0.5,
  },
  {
    id: 'blow-up',
    label: "y' = 0.45y²",
    odeTex: String.raw`y' = 0.45\,y^2`,
    shortTex: String.raw`y' = 0.45y^2`,
    separatedTex: String.raw`y^{-2}\,dy = 0.45\,dx`,
    equilibria: [0],
    defaultX0: 0,
    defaultY0: 1.1,
  },
  {
    id: 'sine-sep',
    label: "y' = 0.6x(1 - y²)",
    odeTex: String.raw`y' = 0.6\,x(1 - y^2)`,
    shortTex: String.raw`0.6x(1-y^2)`,
    separatedTex: String.raw`\frac{dy}{1 - y^2} = 0.6x\,dx`,
    equilibria: [-1, 1],
    defaultX0: 0,
    defaultY0: 0.4,
  },
];

const PRESET_MAP: Record<SeparablePresetId, SeparablePresetMeta> = {
  'equilibrium-band': SEPARABLE_PRESETS[0],
  'blow-up': SEPARABLE_PRESETS[1],
  'sine-sep': SEPARABLE_PRESETS[2],
};

export function getSeparablePreset(id: SeparablePresetId): SeparablePresetMeta {
  return PRESET_MAP[id];
}

export function clampInitialPoint(
  presetId: SeparablePresetId,
  x0: number,
  y0: number,
  snapToEquilibrium = false,
): { x0: number; y0: number } {
  const cx = clamp(x0, SEPARABLE_BOUNDS.xMin + 0.2, SEPARABLE_BOUNDS.xMax - 0.2);
  let cy = clamp(y0, SEPARABLE_BOUNDS.yMin + 0.2, SEPARABLE_BOUNDS.yMax - 0.2);

  if (snapToEquilibrium) {
    for (const eq of PRESET_MAP[presetId].equilibria) {
      if (Math.abs(cy - eq) < 0.06) {
        cy = eq;
        break;
      }
    }
  }
  return { x0: cx, y0: cy };
}

/** Evaluates RHS f(x, y) for y' = f(x, y). */
export function evalSeparableSlope(
  presetId: SeparablePresetId,
  x: number,
  y: number,
): number {
  switch (presetId) {
    case 'equilibrium-band':
      return y * (2 - y);
    case 'blow-up':
      return 0.45 * y * y;
    case 'sine-sep':
      return 0.6 * x * (1 - y * y);
  }
}

/** Computes the maximal interval of existence containing x0 and any finite blow-up asymptotes. */
export function computeDomainInfo(
  presetId: SeparablePresetId,
  x0: number,
  y0: number,
): DomainInfo {
  const eps = 1e-8;
  switch (presetId) {
    case 'equilibrium-band': {
      if (Math.abs(y0) < eps || Math.abs(y0 - 2) < eps) {
        return { xMinDomain: -Infinity, xMaxDomain: Infinity, asymptotes: [], isEquilibrium: true };
      }
      if (y0 > 0 && y0 < 2) {
        return { xMinDomain: -Infinity, xMaxDomain: Infinity, asymptotes: [], isEquilibrium: false };
      }
      if (y0 > 2) {
        const xStar = x0 - 0.5 * Math.log(y0 / (y0 - 2));
        return {
          xMinDomain: xStar,
          xMaxDomain: Infinity,
          asymptotes: [xStar],
          isEquilibrium: false,
        };
      }
      // y0 < 0
      const xStar = x0 + 0.5 * Math.log((2 - y0) / -y0);
      return {
        xMinDomain: -Infinity,
        xMaxDomain: xStar,
        asymptotes: [xStar],
        isEquilibrium: false,
      };
    }

    case 'blow-up': {
      if (Math.abs(y0) < eps) {
        return { xMinDomain: -Infinity, xMaxDomain: Infinity, asymptotes: [], isEquilibrium: true };
      }
      const xStar = x0 + 1 / (0.45 * y0);
      if (y0 > 0) {
        return {
          xMinDomain: -Infinity,
          xMaxDomain: xStar,
          asymptotes: [xStar],
          isEquilibrium: false,
        };
      }
      return {
        xMinDomain: xStar,
        xMaxDomain: Infinity,
        asymptotes: [xStar],
        isEquilibrium: false,
      };
    }

    case 'sine-sep': {
      if (Math.abs(y0 - 1) < eps || Math.abs(y0 + 1) < eps) {
        return { xMinDomain: -Infinity, xMaxDomain: Infinity, asymptotes: [], isEquilibrium: true };
      }
      if (Math.abs(y0) < 1) {
        return { xMinDomain: -Infinity, xMaxDomain: Infinity, asymptotes: [], isEquilibrium: false };
      }
      const uStar = Math.atanh(-1 / y0);
      const cSq = x0 * x0 + uStar / 0.3;
      if (y0 > 1) {
        if (cSq <= 0) {
          return { xMinDomain: -Infinity, xMaxDomain: Infinity, asymptotes: [], isEquilibrium: false };
        }
        const c = Math.sqrt(cSq);
        if (x0 >= 0) {
          return {
            xMinDomain: c,
            xMaxDomain: Infinity,
            asymptotes: [c],
            isEquilibrium: false,
          };
        }
        return {
          xMinDomain: -Infinity,
          xMaxDomain: -c,
          asymptotes: [-c],
          isEquilibrium: false,
        };
      }
      // y0 < -1 => uStar > 0 => cSq > x0^2 >= 0
      const c = Math.sqrt(cSq);
      return {
        xMinDomain: -c,
        xMaxDomain: c,
        asymptotes: [-c, c],
        isEquilibrium: false,
      };
    }
  }
}

/** Evaluates exact analytic solution y(x) on its maximal connected interval through (x0, y0). */
export function evalSeparableSolution(
  presetId: SeparablePresetId,
  x0: number,
  y0: number,
  x: number,
): number | null {
  const domain = computeDomainInfo(presetId, x0, y0);
  if (x <= domain.xMinDomain + 1e-9 && Number.isFinite(domain.xMinDomain)) return null;
  if (x >= domain.xMaxDomain - 1e-9 && Number.isFinite(domain.xMaxDomain)) return null;
  if (domain.isEquilibrium) {
    if (presetId === 'equilibrium-band') return Math.abs(y0) < 1 ? 0 : 2;
    if (presetId === 'blow-up') return 0;
    return y0 >= 0 ? 1 : -1;
  }

  switch (presetId) {
    case 'equilibrium-band': {
      const e = Math.exp(-2 * (x - x0));
      const denom = y0 + (2 - y0) * e;
      if (Math.abs(denom) < 1e-12) return null;
      return (2 * y0) / denom;
    }
    case 'blow-up': {
      const denom = 1 - 0.45 * y0 * (x - x0);
      if (Math.abs(denom) < 1e-12) return null;
      return y0 / denom;
    }
    case 'sine-sep': {
      const th = Math.tanh(0.3 * (x * x - x0 * x0));
      const denom = 1 + y0 * th;
      if (Math.abs(denom) < 1e-12) return null;
      return (y0 + th) / denom;
    }
  }
}

/** Samples the connected solution curve within viewport bounds without crossing poles. */
export function sampleSeparableCurve(
  presetId: SeparablePresetId,
  x0: number,
  y0: number,
  bounds: ViewportBounds = SEPARABLE_BOUNDS,
  steps = 220,
): Point2D[] {
  const domain = computeDomainInfo(presetId, x0, y0);
  const lo = Math.max(bounds.xMin, Number.isFinite(domain.xMinDomain) ? domain.xMinDomain + 1e-4 : bounds.xMin);
  const hi = Math.min(bounds.xMax, Number.isFinite(domain.xMaxDomain) ? domain.xMaxDomain - 1e-4 : bounds.xMax);
  if (lo >= hi) return [];

  const yClipLo = bounds.yMin - 0.6;
  const yClipHi = bounds.yMax + 0.6;

  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = lo + (i / steps) * (hi - lo);
    const y = evalSeparableSolution(presetId, x0, y0, x);
    if (y === null || !Number.isFinite(y)) continue;

    if (y >= yClipLo && y <= yClipHi) {
      pts.push({ x, y });
    } else {
      // Clamp extreme y to clip envelope so polyline exits cleanly past the SVG edge
      pts.push({ x, y: clamp(y, yClipLo, yClipHi) });
    }
  }
  return pts;
}

/** Builds sibling solution curves to illustrate phase-line trapping vs escape. */
export function buildSiblingCurves(
  presetId: SeparablePresetId,
  bounds: ViewportBounds = SEPARABLE_BOUNDS,
): Array<{ id: string; points: Point2D[] }> {
  const seeds: Record<SeparablePresetId, Array<{ x0: number; y0: number }>> = {
    'equilibrium-band': [
      { x0: 0, y0: -0.45 },
      { x0: 0, y0: 0.25 },
      { x0: 0, y0: 1.0 },
      { x0: 0, y0: 1.75 },
      { x0: 0, y0: 2.45 },
    ],
    'blow-up': [
      { x0: -1.5, y0: -1.3 },
      { x0: -1.5, y0: -0.5 },
      { x0: -1.5, y0: 0.3 },
      { x0: -1.0, y0: 0.65 },
      { x0: 0.6, y0: 0.9 },
    ],
    'sine-sep': [
      { x0: 0, y0: -1.45 },
      { x0: 0, y0: -0.6 },
      { x0: 0, y0: 0 },
      { x0: 0, y0: 0.6 },
      { x0: 0, y0: 1.45 },
    ],
  };

  return seeds[presetId].map((seed, idx) => ({
    id: `${presetId}-sib-${idx}`,
    points: sampleSeparableCurve(presetId, seed.x0, seed.y0, bounds, 160),
  }));
}

/** Builds slope field tick segments in screen coordinates. */
export function buildSlopeFieldSegments(
  presetId: SeparablePresetId,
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
      const slope = evalSeparableSlope(presetId, wx, wy);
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
