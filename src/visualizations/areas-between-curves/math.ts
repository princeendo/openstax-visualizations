import type { ViewportBounds } from '../shared/plot';

export type AreaPresetId = 'parabola-line' | 'cubic-cross' | 'trig-lens';
export type AreaMode = 'geometric' | 'naive';

export interface AreaPresetMeta {
  id: AreaPresetId;
  label: string;
  formulaTex: string;
  defaultA: number;
  defaultB: number;
  defaultSlice: number;
}

export const AREAS_VIEWPORT: ViewportBounds = {
  xMin: -3.2,
  xMax: 3.2,
  yMin: -2.8,
  yMax: 3.6,
};

export const AREA_PRESETS: AreaPresetMeta[] = [
  {
    id: 'parabola-line',
    label: 'Parabola & Line',
    formulaTex: String.raw`f(x) = 3 - 0.5x^2,\; g(x) = 0.5x + 0.5`,
    defaultA: -2.79,
    defaultB: 1.79,
    defaultSlice: -0.5,
  },
  {
    id: 'cubic-cross',
    label: 'Cubic Crossing',
    formulaTex: String.raw`f(x) = 0.4x^3 - 0.8x,\; g(x) = 0.5x`,
    defaultA: -1.8,
    defaultB: 1.8,
    defaultSlice: 0.9,
  },
  {
    id: 'trig-lens',
    label: 'Trig Lens',
    formulaTex: String.raw`f(x) = \cos(x) + 0.5,\; g(x) = \sin(x) + 0.5`,
    defaultA: -2.35,
    defaultB: 2.0,
    defaultSlice: 1.2,
  },
];

export function getAreaPreset(id: AreaPresetId): AreaPresetMeta {
  return AREA_PRESETS.find((p) => p.id === id) ?? AREA_PRESETS[0];
}

export interface CurvePairSample {
  x: number;
  f: number;
  g: number;
  diff: number;
  absDiff: number;
  yTop: number;
  yBot: number;
  dominant: 'f' | 'g' | 'tie';
}

export function evaluateCurvePair(preset: AreaPresetId, x: number): CurvePairSample {
  let f = 0;
  let g = 0;

  switch (preset) {
    case 'parabola-line':
      f = 3 - 0.5 * x * x;
      g = 0.5 * x + 0.5;
      break;
    case 'cubic-cross':
      f = 0.4 * x * x * x - 0.8 * x;
      g = 0.5 * x;
      break;
    case 'trig-lens':
      f = Math.cos(x) + 0.5;
      g = Math.sin(x) + 0.5;
      break;
  }

  const diff = f - g;
  const absDiff = Math.abs(diff);
  const dominant = Math.abs(diff) < 1e-9 ? 'tie' : diff > 0 ? 'f' : 'g';

  return {
    x,
    f,
    g,
    diff,
    absDiff,
    yTop: Math.max(f, g),
    yBot: Math.min(f, g),
    dominant,
  };
}

export function sampleCurvePair(
  preset: AreaPresetId,
  xMin: number,
  xMax: number,
  steps = 220,
): {
  fPoints: Array<{ x: number; y: number }>;
  gPoints: Array<{ x: number; y: number }>;
} {
  const fPoints: Array<{ x: number; y: number }> = [];
  const gPoints: Array<{ x: number; y: number }> = [];
  const safeSteps = Math.max(2, steps);

  for (let i = 0; i <= safeSteps; i += 1) {
    const x = xMin + (i / safeSteps) * (xMax - xMin);
    const val = evaluateCurvePair(preset, x);
    fPoints.push({ x, y: val.f });
    gPoints.push({ x, y: val.g });
  }

  return { fPoints, gPoints };
}

function bisectCrossing(
  preset: AreaPresetId,
  left: number,
  right: number,
  iterations = 42,
): number {
  let lo = left;
  let hi = right;
  let fLo = evaluateCurvePair(preset, lo).diff;

  for (let i = 0; i < iterations; i += 1) {
    const mid = 0.5 * (lo + hi);
    const fMid = evaluateCurvePair(preset, mid).diff;
    if (Math.abs(fMid) < 1e-13) return mid;
    if ((fLo > 0 && fMid > 0) || (fLo < 0 && fMid < 0)) {
      lo = mid;
      fLo = fMid;
    } else {
      hi = mid;
    }
  }

  return 0.5 * (lo + hi);
}

/**
 * Finds interior crossing points where f(x) = g(x) strictly inside (a, b).
 */
export function findCrossingsInInterval(
  preset: AreaPresetId,
  a: number,
  b: number,
  scanSamples = 400,
): number[] {
  if (b <= a + 1e-9) return [];

  const crossings: number[] = [];
  const margin = Math.min(1e-5, (b - a) * 1e-3);
  let prevX = a;
  let prevDiff = evaluateCurvePair(preset, prevX).diff;

  for (let i = 1; i <= scanSamples; i += 1) {
    const currX = a + (i / scanSamples) * (b - a);
    const currDiff = evaluateCurvePair(preset, currX).diff;

    if (Math.abs(currDiff) < 1e-10 && currX > a + margin && currX < b - margin) {
      if (crossings.length === 0 || currX - crossings[crossings.length - 1] > 1e-3) {
        crossings.push(currX);
      }
    } else if ((prevDiff > 0 && currDiff < 0) || (prevDiff < 0 && currDiff > 0)) {
      const root = bisectCrossing(preset, prevX, currX);
      if (
        root > a + margin &&
        root < b - margin &&
        (crossings.length === 0 || root - crossings[crossings.length - 1] > 1e-3)
      ) {
        crossings.push(root);
      }
    }

    prevX = currX;
    prevDiff = currDiff;
  }

  return crossings;
}

function simpsonIntegral(
  fn: (x: number) => number,
  a: number,
  b: number,
  subintervals = 60,
): number {
  if (b <= a) return 0;
  const n = subintervals % 2 === 0 ? subintervals : subintervals + 1;
  const h = (b - a) / n;
  let sum = fn(a) + fn(b);

  for (let i = 1; i < n; i += 1) {
    const x = a + i * h;
    sum += (i % 2 === 0 ? 2 : 4) * fn(x);
  }

  return (h / 3) * sum;
}

export interface AreaSubinterval {
  x0: number;
  x1: number;
  dominant: 'f' | 'g';
  geometric: number;
  signed: number;
}

export interface AreaIntegralSummary {
  geometricArea: number;
  naiveSignedArea: number;
  fAboveArea: number;
  gAboveArea: number;
  crossings: number[];
  subintervals: AreaSubinterval[];
}

export function computeAreaIntegrals(
  preset: AreaPresetId,
  a: number,
  b: number,
): AreaIntegralSummary {
  if (b <= a + 1e-9) {
    return {
      geometricArea: 0,
      naiveSignedArea: 0,
      fAboveArea: 0,
      gAboveArea: 0,
      crossings: [],
      subintervals: [],
    };
  }

  const crossings = findCrossingsInInterval(preset, a, b);
  const knots = [a, ...crossings, b];
  const subintervals: AreaSubinterval[] = [];

  let geometricArea = 0;
  let naiveSignedArea = 0;
  let fAboveArea = 0;
  let gAboveArea = 0;

  for (let i = 0; i < knots.length - 1; i += 1) {
    const x0 = knots[i];
    const x1 = knots[i + 1];
    if (x1 - x0 < 1e-8) continue;

    const midVal = evaluateCurvePair(preset, 0.5 * (x0 + x1));
    const dominant: 'f' | 'g' = midVal.diff >= 0 ? 'f' : 'g';
    const signed = simpsonIntegral((x) => evaluateCurvePair(preset, x).diff, x0, x1, 64);
    const geometric = Math.abs(signed);

    subintervals.push({
      x0,
      x1,
      dominant,
      geometric,
      signed,
    });

    geometricArea += geometric;
    naiveSignedArea += signed;
    if (dominant === 'f') {
      fAboveArea += geometric;
    } else {
      gAboveArea += geometric;
    }
  }

  return {
    geometricArea,
    naiveSignedArea,
    fAboveArea,
    gAboveArea,
    crossings,
    subintervals,
  };
}

export interface ShadedRegionBand {
  dominant: 'f' | 'g';
  x0: number;
  x1: number;
  topPoints: Array<{ x: number; y: number }>;
  botPoints: Array<{ x: number; y: number }>;
}

/**
 * Splits [a, b] at every crossing so each shaded region is a clean non-crossing band
 * bounded by y_top on top and y_bot on bottom.
 */
export function buildShadedRegions(
  preset: AreaPresetId,
  a: number,
  b: number,
  samplesPerRegion = 48,
): ShadedRegionBand[] {
  if (b <= a + 1e-9) return [];

  const crossings = findCrossingsInInterval(preset, a, b);
  const knots = [a, ...crossings, b];
  const bands: ShadedRegionBand[] = [];

  for (let k = 0; k < knots.length - 1; k += 1) {
    const x0 = knots[k];
    const x1 = knots[k + 1];
    if (x1 - x0 < 1e-6) continue;

    const mid = evaluateCurvePair(preset, 0.5 * (x0 + x1));
    const dominant: 'f' | 'g' = mid.diff >= 0 ? 'f' : 'g';

    const topPoints: Array<{ x: number; y: number }> = [];
    const botPoints: Array<{ x: number; y: number }> = [];

    for (let i = 0; i <= samplesPerRegion; i += 1) {
      const x = x0 + (i / samplesPerRegion) * (x1 - x0);
      const val = evaluateCurvePair(preset, x);
      topPoints.push({ x, y: dominant === 'f' ? val.f : val.g });
      botPoints.push({ x, y: dominant === 'f' ? val.g : val.f });
    }

    bands.push({
      dominant,
      x0,
      x1,
      topPoints,
      botPoints,
    });
  }

  return bands;
}
