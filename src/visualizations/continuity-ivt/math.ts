import type { ViewportBounds } from '../shared/plot';

export type IvtPresetId = 'continuous' | 'jump-break' | 'hole-break';

export interface IvtPresetMeta {
  id: IvtPresetId;
  label: string;
  formulaTex: string;
  description: string;
}

export interface IvtAnalysis {
  fa: number;
  fb: number;
  isContinuousOnInterval: boolean;
  lBetweenEndpoints: boolean;
  crossings: number[];
  ivtGuaranteed: boolean;
  ivtViolation: boolean;
}

export const IVT_BREAK_X = 0.8;
export const IVT_HOLE_Y = 1.48;
export const IVT_HOLE_DOT_Y = 3.1;

export const IVT_VIEWPORT: ViewportBounds = {
  xMin: -3,
  xMax: 3.5,
  yMin: -2.5,
  yMax: 4,
};

export const IVT_PRESETS: IvtPresetMeta[] = [
  {
    id: 'continuous',
    label: 'Continuous Cubic',
    formulaTex: String.raw`f(x) = 0.35x^3 - 1.1x + 1.2`,
    description: 'Unbroken on [a, b]: every height L between f(a) and f(b) hits the curve at least once.',
  },
  {
    id: 'jump-break',
    label: 'Jump at x = 0.8',
    formulaTex: String.raw`f(x) = \begin{cases} 0.35x + 0.4 & x < 0.8 \\ 0.35x + 2.2 & x \ge 0.8 \end{cases}`,
    description: 'Leaps from 0.68 to 2.48 at x = 0.8—jumping cleanly over target heights L inside the gap.',
  },
  {
    id: 'hole-break',
    label: 'Hole at x = 0.8',
    formulaTex: String.raw`f(x) = \begin{cases} 0.6x + 1.0 & x \ne 0.8 \\ 3.1 & x = 0.8 \end{cases}`,
    description: 'A single missing point at (0.8, 1.48) lets L = 1.48 slip right through the gap with zero crossings.',
  },
];

const BREAK_TOL = 1e-6;

export function getIvtPreset(id: IvtPresetId): IvtPresetMeta {
  return IVT_PRESETS.find((preset) => preset.id === id) ?? IVT_PRESETS[0];
}

/** Evaluates the IVT preset function at x. */
export function evaluateIvtFunction(preset: IvtPresetId, x: number): number {
  switch (preset) {
    case 'continuous':
      return 0.35 * x * x * x - 1.1 * x + 1.2;
    case 'jump-break':
      return x < IVT_BREAK_X ? 0.35 * x + 0.4 : 0.35 * x + 2.2;
    case 'hole-break':
      if (Math.abs(x - IVT_BREAK_X) < BREAK_TOL) return IVT_HOLE_DOT_Y;
      return 0.6 * x + 1.0;
  }
}

/** Samples continuous curve branches for SVG rendering. */
export function sampleIvtBranches(
  preset: IvtPresetId,
  xMin = IVT_VIEWPORT.xMin,
  xMax = IVT_VIEWPORT.xMax,
  steps = 200,
): Array<Array<{ x: number; y: number }>> {
  if (preset === 'continuous') {
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i += 1) {
      const x = xMin + ((xMax - xMin) * i) / steps;
      pts.push({ x, y: evaluateIvtFunction(preset, x) });
    }
    return [pts];
  }

  const leftPts: Array<{ x: number; y: number }> = [];
  const rightPts: Array<{ x: number; y: number }> = [];
  const half = Math.max(40, Math.floor(steps / 2));
  const leftEnd = IVT_BREAK_X - 1e-4;
  const rightStart = IVT_BREAK_X + 1e-4;

  for (let i = 0; i <= half; i += 1) {
    const x = xMin + ((leftEnd - xMin) * i) / half;
    leftPts.push({ x, y: evaluateIvtFunction(preset, x) });
  }
  for (let i = 0; i <= half; i += 1) {
    const x = rightStart + ((xMax - rightStart) * i) / half;
    rightPts.push({ x, y: evaluateIvtFunction(preset, x) });
  }

  return [leftPts, rightPts];
}

function bisectRoot(
  fn: (x: number) => number,
  loInit: number,
  hiInit: number,
  target: number,
): number {
  let lo = loInit;
  let hi = hiInit;
  let fLo = fn(lo) - target;

  for (let iter = 0; iter < 42; iter += 1) {
    const mid = 0.5 * (lo + hi);
    const fMid = fn(mid) - target;
    if (Math.abs(fMid) < 1e-12) return mid;
    if ((fLo <= 0 && fMid <= 0) || (fLo >= 0 && fMid >= 0)) {
      lo = mid;
      fLo = fMid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

function scanContinuousRoots(
  fn: (x: number) => number,
  start: number,
  end: number,
  target: number,
  steps = 200,
): number[] {
  if (end - start <= 1e-5) return [];
  const roots: number[] = [];
  let prevX = start;
  let prevG = fn(prevX) - target;

  for (let i = 1; i <= steps; i += 1) {
    const x = start + ((end - start) * i) / steps;
    const g = fn(x) - target;

    if (Math.abs(g) < 1e-7) {
      roots.push(x);
    } else if ((prevG < 0 && g > 0) || (prevG > 0 && g < 0)) {
      roots.push(bisectRoot(fn, prevX, x, target));
    }
    prevX = x;
    prevG = g;
  }

  return roots;
}

/** Finds all interior roots c in (a, b) where f(c) = L without crossing discontinuities. */
export function findCrossings(
  preset: IvtPresetId,
  a: number,
  b: number,
  L: number,
): number[] {
  const low = Math.min(a, b);
  const high = Math.max(a, b);
  if (high - low < 1e-4) return [];

  const fn = (x: number) => evaluateIvtFunction(preset, x);
  const rawRoots: number[] = [];

  if (preset === 'continuous' || high < IVT_BREAK_X || low > IVT_BREAK_X) {
    rawRoots.push(...scanContinuousRoots(fn, low, high, L, 240));
  } else {
    if (low < IVT_BREAK_X - 1e-4) {
      rawRoots.push(...scanContinuousRoots(fn, low, IVT_BREAK_X - 1e-4, L, 160));
    }
    if (high > IVT_BREAK_X + 1e-4) {
      rawRoots.push(...scanContinuousRoots(fn, IVT_BREAK_X + 1e-4, high, L, 160));
    }
    if (low < IVT_BREAK_X && IVT_BREAK_X < high) {
      const atBreak = fn(IVT_BREAK_X);
      if (Math.abs(atBreak - L) < 5e-3) {
        rawRoots.push(IVT_BREAK_X);
      }
    }
  }

  const interior = rawRoots
    .filter((c) => c > low + 1e-4 && c < high - 1e-4)
    .sort((u, v) => u - v);

  const deduped: number[] = [];
  for (const c of interior) {
    if (deduped.length === 0 || Math.abs(c - deduped[deduped.length - 1]) > 1e-3) {
      deduped.push(c);
    }
  }
  return deduped;
}

/** Evaluates IVT preconditions, crossings, and whether continuity was violated. */
export function analyzeIvt(
  preset: IvtPresetId,
  a: number,
  b: number,
  L: number,
): IvtAnalysis {
  const low = Math.min(a, b);
  const high = Math.max(a, b);
  const fa = evaluateIvtFunction(preset, low);
  const fb = evaluateIvtFunction(preset, high);

  const isContinuousOnInterval =
    preset === 'continuous' || high < IVT_BREAK_X || low > IVT_BREAK_X;

  const minEnd = Math.min(fa, fb);
  const maxEnd = Math.max(fa, fb);
  const lBetweenEndpoints = L > minEnd + 1e-4 && L < maxEnd - 1e-4;
  const crossings = findCrossings(preset, low, high, L);

  return {
    fa,
    fb,
    isContinuousOnInterval,
    lBetweenEndpoints,
    crossings,
    ivtGuaranteed: isContinuousOnInterval && lBetweenEndpoints,
    ivtViolation: !isContinuousOnInterval && lBetweenEndpoints && crossings.length === 0,
  };
}
