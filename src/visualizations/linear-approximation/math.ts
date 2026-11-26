import { clamp, type ViewportBounds } from '../shared/plot';

export type LinearApproxPresetId = 'sqrt' | 'sine' | 'exp' | 'cubic';

export interface LinearApproxPresetMeta {
  id: LinearApproxPresetId;
  label: string;
  formulaTex: string;
  derivativeTex: string;
  aMin: number;
  aMax: number;
  xDomainMin: number;
  defaultA: number;
  defaultDx: number;
  fn: (x: number) => number;
  dfn: (x: number) => number;
  d2fn: (x: number) => number;
}

export const LINEAR_APPROX_PRESETS: ReadonlyArray<LinearApproxPresetMeta> = [
  {
    id: 'sqrt',
    label: '√x',
    formulaTex: String.raw`f(x) = \sqrt{x}`,
    derivativeTex: String.raw`f'(x) = \frac{1}{2\sqrt{x}}`,
    aMin: 0.4,
    aMax: 8.0,
    xDomainMin: 0.04,
    defaultA: 4.0,
    defaultDx: 0.9,
    fn: (x) => (x > 0 ? Math.sqrt(x) : Number.NaN),
    dfn: (x) => (x > 0 ? 0.5 / Math.sqrt(x) : Number.NaN),
    d2fn: (x) => (x > 0 ? -0.25 / Math.pow(x, 1.5) : Number.NaN),
  },
  {
    id: 'sine',
    label: 'sin x',
    formulaTex: String.raw`f(x) = \sin x`,
    derivativeTex: String.raw`f'(x) = \cos x`,
    aMin: -3.2,
    aMax: 3.2,
    xDomainMin: -10,
    defaultA: 0.8,
    defaultDx: 0.75,
    fn: (x) => Math.sin(x),
    dfn: (x) => Math.cos(x),
    d2fn: (x) => -Math.sin(x),
  },
  {
    id: 'exp',
    label: 'e^(0.5x)',
    formulaTex: String.raw`f(x) = e^{0.5x}`,
    derivativeTex: String.raw`f'(x) = 0.5e^{0.5x}`,
    aMin: -2.5,
    aMax: 3.5,
    xDomainMin: -10,
    defaultA: 0.6,
    defaultDx: 0.9,
    fn: (x) => Math.exp(0.5 * x),
    dfn: (x) => 0.5 * Math.exp(0.5 * x),
    d2fn: (x) => 0.25 * Math.exp(0.5 * x),
  },
  {
    id: 'cubic',
    label: '0.25x³ + 0.5x',
    formulaTex: String.raw`f(x) = 0.25x^3 + 0.5x`,
    derivativeTex: String.raw`f'(x) = 0.75x^2 + 0.5`,
    aMin: -2.4,
    aMax: 2.6,
    xDomainMin: -10,
    defaultA: 1.0,
    defaultDx: 0.6,
    fn: (x) => 0.25 * x * x * x + 0.5 * x,
    dfn: (x) => 0.75 * x * x + 0.5,
    d2fn: (x) => 1.5 * x,
  },
];

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 20;
export const DX_ABS_MAX = 2.4;

export function getLinearApproxPreset(id: LinearApproxPresetId): LinearApproxPresetMeta {
  return LINEAR_APPROX_PRESETS.find((p) => p.id === id) ?? LINEAR_APPROX_PRESETS[0];
}

export interface LinearApproxEvaluation {
  a: number;
  dx: number;
  x: number;
  fa: number;
  slope: number;
  secondDeriv: number;
  fx: number;
  lx: number;
  dy: number;
  deltaY: number;
  signedDiff: number;
  error: number;
  errorRatio: number;
  quadraticLimitRatio: number;
}

export function clampLinearApproxInputs(
  presetId: LinearApproxPresetId,
  aInput: number,
  dxInput: number,
): { a: number; dx: number } {
  const meta = getLinearApproxPreset(presetId);
  const a = clamp(aInput, meta.aMin, meta.aMax);
  const minDx = Math.max(-DX_ABS_MAX, meta.xDomainMin - a);
  const dx = clamp(dxInput, minDx, DX_ABS_MAX);
  return { a, dx };
}

export function evaluateLinearApprox(
  presetId: LinearApproxPresetId,
  aInput: number,
  dxInput: number,
): LinearApproxEvaluation {
  const meta = getLinearApproxPreset(presetId);
  const { a, dx } = clampLinearApproxInputs(presetId, aInput, dxInput);
  const x = a + dx;
  const fa = meta.fn(a);
  const slope = meta.dfn(a);
  const secondDeriv = meta.d2fn(a);
  const fx = meta.fn(x);
  const dy = slope * dx;
  const lx = fa + dy;
  const deltaY = fx - fa;
  const signedDiff = deltaY - dy;
  const error = Math.abs(signedDiff);
  const quadraticLimitRatio = 0.5 * Math.abs(secondDeriv);
  const errorRatio = Math.abs(dx) > 1e-6 ? error / (dx * dx) : quadraticLimitRatio;

  return {
    a,
    dx,
    x,
    fa,
    slope,
    secondDeriv,
    fx,
    lx,
    dy,
    deltaY,
    signedDiff,
    error,
    errorRatio,
    quadraticLimitRatio,
  };
}

export function computeLinearApproxViewport(
  centerX: number,
  centerY: number,
  zoomInput: number,
): ViewportBounds {
  const zoom = clamp(zoomInput, ZOOM_MIN, ZOOM_MAX);
  // Preserve 800:550 = 16:11 isometric aspect ratio so slopes appear geometrically true
  const halfX = 3.6 / zoom;
  const halfY = 2.475 / zoom;
  return {
    xMin: centerX - halfX,
    xMax: centerX + halfX,
    yMin: centerY - halfY,
    yMax: centerY + halfY,
  };
}

export function sampleLinearApproxCurve(
  presetId: LinearApproxPresetId,
  bounds: ViewportBounds,
  steps = 240,
): Array<{ x: number; y: number }> {
  const meta = getLinearApproxPreset(presetId);
  const points: Array<{ x: number; y: number }> = [];
  const span = bounds.xMax - bounds.xMin;
  for (let i = 0; i <= steps; i++) {
    const x = bounds.xMin + (i / steps) * span;
    if (x < meta.xDomainMin) {
      points.push({ x, y: Number.NaN });
      continue;
    }
    points.push({ x, y: meta.fn(x) });
  }
  return points;
}
