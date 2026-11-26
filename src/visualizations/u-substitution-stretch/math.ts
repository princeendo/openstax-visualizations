import { clamp, type ViewportBounds } from '../shared/plot';

export type USubPresetId = 'linear-sin' | 'quad-gauss' | 'shift-sqrt';

export interface USubPresetMeta {
  id: USubPresetId;
  label: string;
  uSubTex: string;
  xIntegrandTex: string;
  uIntegrandTex: string;
  gPrimeTex: string;
  xMinBound: number;
  xMaxBound: number;
  defaultA: number;
  defaultB: number;
  xViewport: ViewportBounds;
  uViewport: ViewportBounds;
}

export const USUB_PRESETS: USubPresetMeta[] = [
  {
    id: 'linear-sin',
    label: 'u = 2x (Stretch)',
    uSubTex: String.raw`u = 2x`,
    xIntegrandTex: String.raw`2\sin(2x)`,
    uIntegrandTex: String.raw`\sin(u)`,
    gPrimeTex: String.raw`du = 2\,dx`,
    xMinBound: -1.8,
    xMaxBound: 1.8,
    defaultA: 0,
    defaultB: 0.79,
    xViewport: { xMin: -2.2, xMax: 2.2, yMin: -2.5, yMax: 2.5 },
    uViewport: { xMin: -4.4, xMax: 4.4, yMin: -2.5, yMax: 2.5 },
  },
  {
    id: 'quad-gauss',
    label: 'u = x² (Fold & Flip)',
    uSubTex: String.raw`u = x^2`,
    xIntegrandTex: String.raw`2x\,e^{-x^2}`,
    uIntegrandTex: String.raw`e^{-u}`,
    gPrimeTex: String.raw`du = 2x\,dx`,
    xMinBound: -1.8,
    xMaxBound: 1.8,
    defaultA: -1.2,
    defaultB: 0.6,
    xViewport: { xMin: -2.1, xMax: 2.1, yMin: -1.25, yMax: 1.35 },
    uViewport: { xMin: -0.4, xMax: 3.8, yMin: -1.25, yMax: 1.35 },
  },
  {
    id: 'shift-sqrt',
    label: 'u = x + 2 (Shift)',
    uSubTex: String.raw`u = x + 2`,
    xIntegrandTex: String.raw`\sqrt{x + 2}`,
    uIntegrandTex: String.raw`\sqrt{u}`,
    gPrimeTex: String.raw`du = dx`,
    xMinBound: -1.9,
    xMaxBound: 2.3,
    defaultA: -1.0,
    defaultB: 1.5,
    xViewport: { xMin: -2.3, xMax: 2.7, yMin: -0.4, yMax: 2.5 },
    uViewport: { xMin: -0.3, xMax: 4.7, yMin: -0.4, yMax: 2.5 },
  },
];

export function getUSubPreset(id: USubPresetId): USubPresetMeta {
  return USUB_PRESETS.find((p) => p.id === id) ?? USUB_PRESETS[0];
}

export function clampBoundsForPreset(
  id: USubPresetId,
  a: number,
  b: number,
  minGap = 0.15,
): { a: number; b: number } {
  const meta = getUSubPreset(id);
  const clampedA = clamp(a, meta.xMinBound, meta.xMaxBound - minGap);
  const clampedB = clamp(b, clampedA + minGap, meta.xMaxBound);
  return { a: clampedA, b: clampedB };
}

export function evaluateG(id: USubPresetId, x: number): number {
  switch (id) {
    case 'linear-sin':
      return 2 * x;
    case 'quad-gauss':
      return x * x;
    case 'shift-sqrt':
      return x + 2;
  }
}

export function evaluateGPrime(id: USubPresetId, x: number): number {
  switch (id) {
    case 'linear-sin':
      return 2;
    case 'quad-gauss':
      return 2 * x;
    case 'shift-sqrt':
      return 1;
  }
}

export function evaluateXIntegrand(id: USubPresetId, x: number): number | null {
  switch (id) {
    case 'linear-sin':
      return 2 * Math.sin(2 * x);
    case 'quad-gauss':
      return 2 * x * Math.exp(-x * x);
    case 'shift-sqrt':
      if (x < -2) return null;
      return Math.sqrt(Math.max(0, x + 2));
  }
}

export function evaluateUIntegrand(id: USubPresetId, u: number): number | null {
  switch (id) {
    case 'linear-sin':
      return Math.sin(u);
    case 'quad-gauss':
      return Math.exp(-u);
    case 'shift-sqrt':
      if (u < 0) return null;
      return Math.sqrt(Math.max(0, u));
  }
}

export function exactXAntiderivative(id: USubPresetId, x: number): number {
  switch (id) {
    case 'linear-sin':
      return -Math.cos(2 * x);
    case 'quad-gauss':
      return -Math.exp(-x * x);
    case 'shift-sqrt':
      return (2 / 3) * Math.pow(Math.max(0, x + 2), 1.5);
  }
}

export function exactUAntiderivative(id: USubPresetId, u: number): number {
  switch (id) {
    case 'linear-sin':
      return -Math.cos(u);
    case 'quad-gauss':
      return -Math.exp(-u);
    case 'shift-sqrt':
      return (2 / 3) * Math.pow(Math.max(0, u), 1.5);
  }
}

export function exactXIntegral(id: USubPresetId, a: number, b: number): number {
  return exactXAntiderivative(id, b) - exactXAntiderivative(id, a);
}

export function exactUIntegral(id: USubPresetId, ua: number, ub: number): number {
  return exactUAntiderivative(id, ub) - exactUAntiderivative(id, ua);
}

export interface USubEvaluation {
  a: number;
  b: number;
  ua: number;
  ub: number;
  isReversed: boolean;
  xIntegral: number;
  uIntegral: number;
  difference: number;
  xSpan: number;
  uSignedSpan: number;
  uMagnitudeSpan: number;
  widthRatio: number;
  midpointX: number;
  midpointU: number;
  midpointGPrime: number;
}

export function evaluateUSub(id: USubPresetId, a: number, b: number): USubEvaluation {
  const ua = evaluateG(id, a);
  const ub = evaluateG(id, b);
  const xIntegral = exactXIntegral(id, a, b);
  const uIntegral = exactUIntegral(id, ua, ub);
  const xSpan = b - a;
  const uSignedSpan = ub - ua;
  const uMagnitudeSpan = Math.abs(uSignedSpan);
  const midpointX = 0.5 * (a + b);

  return {
    a,
    b,
    ua,
    ub,
    isReversed: ub < ua - 1e-9,
    xIntegral,
    uIntegral,
    difference: Math.abs(xIntegral - uIntegral),
    xSpan,
    uSignedSpan,
    uMagnitudeSpan,
    widthRatio: xSpan > 1e-9 ? uMagnitudeSpan / xSpan : 0,
    midpointX,
    midpointU: evaluateG(id, midpointX),
    midpointGPrime: evaluateGPrime(id, midpointX),
  };
}

export function sampleXCurve(
  id: USubPresetId,
  xMin: number,
  xMax: number,
  steps = 220,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + (i / steps) * (xMax - xMin);
    const y = evaluateXIntegrand(id, x);
    pts.push({ x, y: y ?? Number.NaN });
  }
  return pts;
}

export function sampleUCurve(
  id: USubPresetId,
  uMin: number,
  uMax: number,
  steps = 220,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const u = uMin + (i / steps) * (uMax - uMin);
    const y = evaluateUIntegrand(id, u);
    pts.push({ x: u, y: y ?? Number.NaN });
  }
  return pts;
}

export function simpsonIntegrate(
  fn: (t: number) => number,
  a: number,
  b: number,
  subintervals = 200,
): number {
  if (Math.abs(b - a) < 1e-12) return 0;
  const n = subintervals % 2 === 0 ? subintervals : subintervals + 1;
  const h = (b - a) / n;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < n; i += 1) {
    const x = a + i * h;
    sum += (i % 2 === 0 ? 2 : 4) * fn(x);
  }
  return (h / 3) * sum;
}
