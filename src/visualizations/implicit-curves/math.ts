import { clamp, type ViewportBounds } from '../shared/plot';

export type ImplicitPresetId = 'circle' | 'ellipse' | 'rotated-ellipse' | 'folium';

export interface ImplicitPresetMeta {
  id: ImplicitPresetId;
  label: string;
  equationTex: string;
  derivativeTex: string;
  defaultT: number;
  isClosed: boolean;
}

export interface ImplicitCurvePoint {
  x: number;
  y: number;
  t: number;
  fx: number;
  fy: number;
  dydx: number | null;
  isHorizontal: boolean;
  isVertical: boolean;
  isSingular: boolean;
}

export interface SpecialTangentPoint {
  x: number;
  y: number;
  t: number;
  kind: 'horizontal' | 'vertical';
}

export interface SamplePoint {
  x: number;
  y: number;
  t: number;
}

export const IMPLICIT_PLOT_WIDTH = 800;
export const IMPLICIT_PLOT_HEIGHT = 550;
const yExtent = 3.4;
const xExtent = (yExtent * IMPLICIT_PLOT_WIDTH) / IMPLICIT_PLOT_HEIGHT;

export const IMPLICIT_VIEWPORT: ViewportBounds = {
  xMin: -xExtent,
  xMax: xExtent,
  yMin: -yExtent,
  yMax: yExtent,
};

export const IMPLICIT_PRESETS: ImplicitPresetMeta[] = [
  {
    id: 'circle',
    label: 'Circle',
    equationTex: String.raw`x^2 + y^2 = 4`,
    derivativeTex: String.raw`\frac{dy}{dx} = -\frac{x}{y}`,
    defaultT: 0.9,
    isClosed: true,
  },
  {
    id: 'ellipse',
    label: 'Ellipse',
    equationTex: String.raw`\frac{x^2}{9} + \frac{y^2}{4} = 1`,
    derivativeTex: String.raw`\frac{dy}{dx} = -\frac{4x}{9y}`,
    defaultT: 0.8,
    isClosed: true,
  },
  {
    id: 'rotated-ellipse',
    label: 'Tilted Ellipse',
    equationTex: String.raw`x^2 - xy + y^2 = 3`,
    derivativeTex: String.raw`\frac{dy}{dx} = \frac{2x - y}{x - 2y}`,
    defaultT: 0.95,
    isClosed: true,
  },
  {
    id: 'folium',
    label: 'Folium of Descartes',
    equationTex: String.raw`x^3 + y^3 = 3xy`,
    derivativeTex: String.raw`\frac{dy}{dx} = \frac{y - x^2}{y^2 - x}`,
    defaultT: 1.0,
    isClosed: false,
  },
];

export function getImplicitPreset(id: ImplicitPresetId): ImplicitPresetMeta {
  return IMPLICIT_PRESETS.find((p) => p.id === id) ?? IMPLICIT_PRESETS[0];
}

/**
 * Evaluates the implicit relation F(x, y) where F(x, y) = 0 defines the curve.
 */
export function evaluateImplicitF(preset: ImplicitPresetId, x: number, y: number): number {
  switch (preset) {
    case 'circle':
      return x * x + y * y - 4;
    case 'ellipse':
      return (x * x) / 9 + (y * y) / 4 - 1;
    case 'rotated-ellipse':
      return x * x - x * y + y * y - 3;
    case 'folium':
      return x * x * x + y * y * y - 3 * x * y;
  }
}

/**
 * Evaluates partial derivatives (Fx, Fy) of F(x, y).
 */
export function evaluateImplicitGradient(
  preset: ImplicitPresetId,
  x: number,
  y: number,
): { fx: number; fy: number } {
  switch (preset) {
    case 'circle':
      return { fx: 2 * x, fy: 2 * y };
    case 'ellipse':
      return { fx: (2 * x) / 9, fy: y / 2 };
    case 'rotated-ellipse':
      return { fx: 2 * x - y, fy: 2 * y - x };
    case 'folium':
      return { fx: 3 * (x * x - y), fy: 3 * (y * y - x) };
  }
}

/**
 * Evaluates parameterized coordinates (x(t), y(t)) for a preset.
 */
export function evaluateParametricXY(
  preset: ImplicitPresetId,
  t: number,
): { x: number; y: number } {
  switch (preset) {
    case 'circle':
      return { x: 2 * Math.cos(t), y: 2 * Math.sin(t) };
    case 'ellipse':
      return { x: 3 * Math.cos(t), y: 2 * Math.sin(t) };
    case 'rotated-ellipse': {
      const u = Math.SQRT2 * Math.sqrt(3) * Math.cos(t); // sqrt(6) cos t
      const v = Math.SQRT2 * Math.sin(t);
      return {
        x: (u + v) / Math.SQRT2,
        y: (u - v) / Math.SQRT2,
      };
    }
    case 'folium': {
      const denom = 1 + t * t * t;
      if (Math.abs(denom) < 1e-6) {
        return { x: Number.NaN, y: Number.NaN };
      }
      return {
        x: (3 * t) / denom,
        y: (3 * t * t) / denom,
      };
    }
  }
}

/**
 * Evaluates curve coordinates, gradient components, and slope dy/dx = -Fx/Fy at parameter t.
 */
export function evaluateImplicitPoint(preset: ImplicitPresetId, t: number): ImplicitCurvePoint {
  const { x, y } = evaluateParametricXY(preset, t);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return {
      x: Number.NaN,
      y: Number.NaN,
      t,
      fx: Number.NaN,
      fy: Number.NaN,
      dydx: null,
      isHorizontal: false,
      isVertical: false,
      isSingular: true,
    };
  }

  const { fx, fy } = evaluateImplicitGradient(preset, x, y);
  const eps = 1e-4;
  const fxZero = Math.abs(fx) < eps;
  const fyZero = Math.abs(fy) < eps;
  const isSingular = fxZero && fyZero;
  const isHorizontal = fxZero && !fyZero;
  const isVertical = fyZero && !fxZero;
  const dydx = fyZero ? null : -fx / fy;

  return {
    x,
    y,
    t,
    fx,
    fy,
    dydx,
    isHorizontal,
    isVertical,
    isSingular,
  };
}

/**
 * Samples smooth continuous branches for rendering the curve without asymptote jumps.
 */
export function sampleImplicitBranches(
  preset: ImplicitPresetId,
  samplesPerLoop = 260,
): SamplePoint[][] {
  if (preset !== 'folium') {
    const pts: SamplePoint[] = [];
    for (let i = 0; i <= samplesPerLoop; i += 1) {
      const t = (i / samplesPerLoop) * Math.PI * 2;
      const { x, y } = evaluateParametricXY(preset, t);
      pts.push({ x, y, t });
    }
    return [pts];
  }

  // Folium Branch 1: upper-left wing -> origin -> loop -> back toward origin
  // Use a smooth reparameterization around t in [-0.78, 22] with high density in the loop [0, 3]
  const branch1: SamplePoint[] = [];
  const wingNegSteps = 60;
  for (let i = 0; i < wingNegSteps; i += 1) {
    const frac = i / wingNegSteps;
    const t = -0.78 + frac * 0.78;
    const { x, y } = evaluateParametricXY('folium', t);
    branch1.push({ x, y, t });
  }
  const loopSteps = 160;
  for (let i = 0; i <= loopSteps; i += 1) {
    const u = i / loopSteps;
    // Maps u in [0, 1] smoothly from t = 0 to t = 24 with dense samples near [0, 3]
    const t = u < 0.99 ? (3 * u) / (1.12 - u) : 24;
    const { x, y } = evaluateParametricXY('folium', t);
    branch1.push({ x, y, t });
  }

  // Folium Branch 2: lower-right wing (t in [-24, -1.36])
  const branch2: SamplePoint[] = [];
  const wingPosSteps = 140;
  for (let i = 0; i <= wingPosSteps; i += 1) {
    const u = i / wingPosSteps;
    // Maps u = 0 -> t = -24 (near origin) to u = 1 -> t = -1.36 (lower-right exit)
    const t = -1.36 - 22.64 * Math.pow(1 - u, 2.4);
    const { x, y } = evaluateParametricXY('folium', t);
    branch2.push({ x, y, t });
  }

  return [branch1, branch2];
}

/**
 * Returns exact horizontal (Fx = 0, Fy != 0) and vertical (Fy = 0, Fx != 0) tangent points.
 */
export function getSpecialTangentPoints(preset: ImplicitPresetId): SpecialTangentPoint[] {
  switch (preset) {
    case 'circle':
      return [
        { x: 0, y: 2, t: Math.PI / 2, kind: 'horizontal' },
        { x: 0, y: -2, t: (3 * Math.PI) / 2, kind: 'horizontal' },
        { x: 2, y: 0, t: 0, kind: 'vertical' },
        { x: -2, y: 0, t: Math.PI, kind: 'vertical' },
      ];
    case 'ellipse':
      return [
        { x: 0, y: 2, t: Math.PI / 2, kind: 'horizontal' },
        { x: 0, y: -2, t: (3 * Math.PI) / 2, kind: 'horizontal' },
        { x: 3, y: 0, t: 0, kind: 'vertical' },
        { x: -3, y: 0, t: Math.PI, kind: 'vertical' },
      ];
    case 'rotated-ellipse': {
      const h1 = evaluateParametricXY('rotated-ellipse', (5 * Math.PI) / 6);
      const h2 = evaluateParametricXY('rotated-ellipse', (11 * Math.PI) / 6);
      const v1 = evaluateParametricXY('rotated-ellipse', Math.PI / 6);
      const v2 = evaluateParametricXY('rotated-ellipse', (7 * Math.PI) / 6);
      return [
        { ...h1, t: (5 * Math.PI) / 6, kind: 'horizontal' },
        { ...h2, t: (11 * Math.PI) / 6, kind: 'horizontal' },
        { ...v1, t: Math.PI / 6, kind: 'vertical' },
        { ...v2, t: (7 * Math.PI) / 6, kind: 'vertical' },
      ];
    }
    case 'folium': {
      const tVert = Math.cbrt(0.5); // 2^(-1/3) -> x = 2^(2/3), y = 2^(1/3)
      const tHoriz = Math.cbrt(2); // 2^(1/3) -> x = 2^(1/3), y = 2^(2/3)
      return [
        { ...evaluateParametricXY('folium', tHoriz), t: tHoriz, kind: 'horizontal' },
        { ...evaluateParametricXY('folium', tVert), t: tVert, kind: 'vertical' },
      ];
    }
  }
}

/**
 * Computes a tangent line segment centered at (point.x, point.y) using the orthogonal
 * direction to the gradient (Fx, Fy), i.e. (-Fy, Fx), which stays well-defined at vertical tangents.
 */
export function computeTangentSegment(
  point: ImplicitCurvePoint,
  halfLength = 2.4,
): { x1: number; y1: number; x2: number; y2: number } | null {
  if (point.isSingular || !Number.isFinite(point.fx) || !Number.isFinite(point.fy)) {
    return null;
  }
  const norm = Math.hypot(point.fx, point.fy);
  if (norm < 1e-8) return null;

  const vx = -point.fy / norm;
  const vy = point.fx / norm;
  return {
    x1: point.x - halfLength * vx,
    y1: point.y - halfLength * vy,
    x2: point.x + halfLength * vx,
    y2: point.y + halfLength * vy,
  };
}

/**
 * Finds the nearest parameter t on the curve to pointer coordinates (wx, wy),
 * first scanning sampled branches and then refining locally.
 */
export function findNearestT(
  preset: ImplicitPresetId,
  wx: number,
  wy: number,
  branches: ReadonlyArray<ReadonlyArray<SamplePoint>>,
): number {
  let bestT = 0;
  let bestDistSq = Number.POSITIVE_INFINITY;
  let bestBranchIdx = 0;
  let bestIdx = 0;

  for (let b = 0; b < branches.length; b += 1) {
    const branch = branches[b];
    for (let i = 0; i < branch.length; i += 1) {
      const pt = branch[i];
      const dx = pt.x - wx;
      const dy = pt.y - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestT = pt.t;
        bestBranchIdx = b;
        bestIdx = i;
      }
    }
  }

  // Local golden-section refinement between neighbor sample parameters
  const branch = branches[bestBranchIdx];
  if (!branch || branch.length < 3) return bestT;

  const leftIdx = Math.max(0, bestIdx - 1);
  const rightIdx = Math.min(branch.length - 1, bestIdx + 1);
  let lo = branch[leftIdx].t;
  let hi = branch[rightIdx].t;
  if (lo > hi) {
    const tmp = lo;
    lo = hi;
    hi = tmp;
  }
  if (hi - lo < 1e-7) return bestT;

  const phi = (Math.sqrt(5) - 1) / 2;
  const distSqAt = (t: number) => {
    const p = evaluateParametricXY(preset, t);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return Number.POSITIVE_INFINITY;
    const dx = p.x - wx;
    const dy = p.y - wy;
    return dx * dx + dy * dy;
  };

  let c = hi - phi * (hi - lo);
  let d = lo + phi * (hi - lo);
  let fc = distSqAt(c);
  let fd = distSqAt(d);

  for (let iter = 0; iter < 16; iter += 1) {
    if (fc < fd) {
      hi = d;
      d = c;
      fd = fc;
      c = hi - phi * (hi - lo);
      fc = distSqAt(c);
    } else {
      lo = c;
      c = d;
      fc = fd;
      d = lo + phi * (hi - lo);
      fd = distSqAt(d);
    }
  }

  const mid = 0.5 * (lo + hi);
  return distSqAt(mid) < bestDistSq ? mid : bestT;
}

/**
 * Maps a unified slider fraction s in [0, 1] onto parameter t for Folium of Descartes,
 * avoiding the asymptote at t = -1.
 */
export function foliumSliderToT(s: number): number {
  const frac = clamp(s, 0, 1);
  if (frac <= 0.72) {
    const u = frac / 0.72;
    if (u < 0.25) {
      return -0.78 + (u / 0.25) * 0.78;
    }
    const v = (u - 0.25) / 0.75;
    return v < 0.99 ? (3 * v) / (1.12 - v) : 24;
  }
  const u = (frac - 0.72) / 0.28;
  return -1.36 - 22.64 * Math.pow(1 - u, 2.4);
}

/**
 * Inverse mapping from Folium parameter t to slider fraction s in [0, 1].
 */
export function foliumTToSlider(t: number): number {
  if (t >= -0.78) {
    if (t <= 0) {
      const u = ((t + 0.78) / 0.78) * 0.25;
      return clamp(u * 0.72, 0, 0.72);
    }
    const clampedT = clamp(t, 0, 24);
    const v = clampedT >= 24 ? 1 : (1.12 * clampedT) / (3 + clampedT);
    const u = 0.25 + 0.75 * v;
    return clamp(u * 0.72, 0, 0.72);
  }
  const clampedT = clamp(t, -24, -1.36);
  const ratio = clamp((-1.36 - clampedT) / 22.64, 0, 1);
  const u = 1 - Math.pow(ratio, 1 / 2.4);
  return clamp(0.72 + u * 0.28, 0.72, 1);
}
