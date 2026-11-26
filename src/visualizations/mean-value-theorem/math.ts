import { clamp, type ViewportBounds } from '../shared/plot';

export type MvtPresetId = 'cubic' | 'sine' | 'parabola' | 'corner';

export interface MvtPresetMeta {
  id: MvtPresetId;
  label: string;
  tex: string;
  derivTex: string;
  smoothEverywhere: boolean;
}

export const MVT_VIEWPORT: ViewportBounds = {
  xMin: -3.2,
  xMax: 3.2,
  yMin: -2.6,
  yMax: 3.0,
};

export const MVT_PARALLEL_TOLERANCE = 0.06;

export const MVT_PRESETS: MvtPresetMeta[] = [
  {
    id: 'cubic',
    label: 'Cubic',
    tex: String.raw`f(x) = 0.25x^3 - 0.9x + 0.5`,
    derivTex: String.raw`f'(x) = 0.75x^2 - 0.9`,
    smoothEverywhere: true,
  },
  {
    id: 'sine',
    label: 'Sine Wave',
    tex: String.raw`f(x) = 1.4\sin(x)`,
    derivTex: String.raw`f'(x) = 1.4\cos(x)`,
    smoothEverywhere: true,
  },
  {
    id: 'parabola',
    label: 'Parabola',
    tex: String.raw`f(x) = 0.45x^2 - 0.8`,
    derivTex: String.raw`f'(x) = 0.9x`,
    smoothEverywhere: true,
  },
  {
    id: 'corner',
    label: 'Corner 1.6 − |x|',
    tex: String.raw`f(x) = 1.6 - |x|`,
    derivTex: String.raw`f'(x) = \pm 1\ (x \ne 0)`,
    smoothEverywhere: false,
  },
];

export function getMvtPreset(id: MvtPresetId): MvtPresetMeta {
  return MVT_PRESETS.find((item) => item.id === id) ?? MVT_PRESETS[0];
}

export function evaluateMvtFunction(preset: MvtPresetId, x: number): number {
  switch (preset) {
    case 'cubic':
      return 0.25 * x * x * x - 0.9 * x + 0.5;
    case 'sine':
      return 1.4 * Math.sin(x);
    case 'parabola':
      return 0.45 * x * x - 0.8;
    case 'corner':
      return 1.6 - Math.abs(x);
  }
}

export function evaluateMvtDerivative(preset: MvtPresetId, x: number): number | null {
  switch (preset) {
    case 'cubic':
      return 0.75 * x * x - 0.9;
    case 'sine':
      return 1.4 * Math.cos(x);
    case 'parabola':
      return 0.9 * x;
    case 'corner':
      if (Math.abs(x) < 1e-4) return null;
      return x < 0 ? 1 : -1;
  }
}

export function isDifferentiableOnOpenInterval(
  preset: MvtPresetId,
  a: number,
  b: number,
): boolean {
  const left = Math.min(a, b);
  const right = Math.max(a, b);
  if (preset === 'corner' && left < 0 && right > 0) {
    return false;
  }
  return true;
}

export function findMvtPoints(preset: MvtPresetId, a: number, b: number): number[] {
  const left = Math.min(a, b);
  const right = Math.max(a, b);
  if (right - left <= 1e-6) return [];

  const fa = evaluateMvtFunction(preset, left);
  const fb = evaluateMvtFunction(preset, right);
  const secantSlope = (fb - fa) / (right - left);
  const eps = 1e-5;
  const minX = left + eps;
  const maxX = right - eps;

  if (preset === 'parabola') {
    const mid = 0.5 * (left + right);
    return mid > minX && mid < maxX ? [mid] : [];
  }

  if (preset === 'cubic') {
    const rhs = (secantSlope + 0.9) / 0.75;
    if (rhs < -1e-12) return [];
    if (rhs <= 1e-12) {
      return 0 > minX && 0 < maxX ? [0] : [];
    }
    const r = Math.sqrt(rhs);
    return [-r, r].filter((x) => x > minX && x < maxX);
  }

  if (preset === 'sine') {
    const ratio = secantSlope / 1.4;
    if (Math.abs(ratio) > 1 + 1e-9) return [];
    const alpha = Math.acos(clamp(ratio, -1, 1));
    const candidates: number[] = [];
    for (let k = -2; k <= 2; k += 1) {
      const shift = k * 2 * Math.PI;
      candidates.push(alpha + shift, -alpha + shift);
    }
    const inside = candidates
      .filter((x) => x > minX && x < maxX)
      .sort((u, v) => u - v);
    const deduped: number[] = [];
    for (const x of inside) {
      if (deduped.length === 0 || Math.abs(x - deduped[deduped.length - 1]) > 1e-6) {
        deduped.push(x);
      }
    }
    return deduped;
  }

  // corner: if 0 is strictly inside (left, right), |secantSlope| < 1 while f'(x) is +/-1, so no MVT point exists.
  if (left < 0 && right > 0) {
    return [];
  }
  // Entire interval lies on one linear side of the V, so every interior point matches.
  return [0.5 * (left + right)];
}

export interface MvtAnalysis {
  a: number;
  b: number;
  fa: number;
  fb: number;
  secantSlope: number;
  xProbe: number;
  fProbe: number;
  tangentSlope: number | null;
  slopeDiff: number | null;
  isParallelMatch: boolean;
  differentiableOnOpen: boolean;
  cornerBroken: boolean;
  mvtPoints: number[];
}

export function analyzeMvt(
  preset: MvtPresetId,
  rawA: number,
  rawB: number,
  rawProbe: number,
): MvtAnalysis {
  const a = Math.min(rawA, rawB);
  const b = Math.max(rawA, rawB);
  const span = Math.max(0.05, b - a);
  const margin = Math.min(0.04, span * 0.15);
  const xProbe = clamp(rawProbe, a + margin, b - margin);

  const fa = evaluateMvtFunction(preset, a);
  const fb = evaluateMvtFunction(preset, b);
  const secantSlope = (fb - fa) / Math.max(1e-6, b - a);
  const fProbe = evaluateMvtFunction(preset, xProbe);
  const tangentSlope = evaluateMvtDerivative(preset, xProbe);
  const slopeDiff = tangentSlope === null ? null : Math.abs(tangentSlope - secantSlope);
  const isParallelMatch = slopeDiff !== null && slopeDiff < MVT_PARALLEL_TOLERANCE;
  const differentiableOnOpen = isDifferentiableOnOpenInterval(preset, a, b);
  const mvtPoints = findMvtPoints(preset, a, b);

  return {
    a,
    b,
    fa,
    fb,
    secantSlope,
    xProbe,
    fProbe,
    tangentSlope,
    slopeDiff,
    isParallelMatch,
    differentiableOnOpen,
    cornerBroken: !differentiableOnOpen && mvtPoints.length === 0,
    mvtPoints,
  };
}

export function sampleMvtCurve(
  preset: MvtPresetId,
  viewport: ViewportBounds = MVT_VIEWPORT,
  steps = 260,
): Array<{ x: number; y: number }> {
  const xs: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = viewport.xMin + (i / steps) * (viewport.xMax - viewport.xMin);
    xs.push(x);
  }
  if (preset === 'corner' && viewport.xMin < 0 && viewport.xMax > 0) {
    if (!xs.some((v) => Math.abs(v) < 1e-6)) {
      xs.push(0);
      xs.sort((u, v) => u - v);
    }
  }
  return xs.map((x) => ({ x, y: evaluateMvtFunction(preset, x) }));
}
