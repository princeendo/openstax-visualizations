import { clamp, type ViewportBounds } from '../shared/plot';

export type ComparisonPresetId = 'direct-converge' | 'direct-diverge' | 'lct-rescue';
export type ComparisonFocusMode = 'terms-inset' | 'ratio-full';

export const COMPARISON_MAX_N = 20;

export interface ComparisonPresetMeta {
  id: ComparisonPresetId;
  label: string;
  aTex: string;
  bTex: string;
  benchmarkConverges: boolean;
  directConclusion: 'converges' | 'diverges' | 'inconclusive';
  lctConclusion: 'converges' | 'diverges';
  limitRatio: number;
}

export const COMPARISON_PRESETS: ComparisonPresetMeta[] = [
  {
    id: 'direct-converge',
    label: 'Direct: 1/(n²+2)',
    aTex: String.raw`a_n = \frac{1}{n^2 + 2}`,
    bTex: String.raw`b_n = \frac{1}{n^2}`,
    benchmarkConverges: true,
    directConclusion: 'converges',
    lctConclusion: 'converges',
    limitRatio: 1,
  },
  {
    id: 'direct-diverge',
    label: 'Direct: 1/(√n−0.3)',
    aTex: String.raw`a_n = \frac{1}{\sqrt{n} - 0.3}`,
    bTex: String.raw`b_n = \frac{1}{\sqrt{n}}`,
    benchmarkConverges: false,
    directConclusion: 'diverges',
    lctConclusion: 'diverges',
    limitRatio: 1,
  },
  {
    id: 'lct-rescue',
    label: 'LCT Rescue: 1/(n²−0.5n)',
    aTex: String.raw`a_n = \frac{1}{n^2 - 0.5n}`,
    bTex: String.raw`b_n = \frac{1}{n^2}`,
    benchmarkConverges: true,
    directConclusion: 'inconclusive',
    lctConclusion: 'converges',
    limitRatio: 1,
  },
];

export function getComparisonPreset(id: ComparisonPresetId): ComparisonPresetMeta {
  return COMPARISON_PRESETS.find((item) => item.id === id) ?? COMPARISON_PRESETS[0];
}

export interface ComparisonTermRow {
  index: number;
  a: number;
  b: number;
  ratio: number;
  diff: number;
}

export interface ComparisonSummary {
  preset: ComparisonPresetId;
  n: number;
  rows: ComparisonTermRow[];
  currentRow: ComparisonTermRow;
  partialSumA: number;
  partialSumB: number;
  meta: ComparisonPresetMeta;
}

export function evaluateComparisonPair(
  preset: ComparisonPresetId,
  n: number,
): { a: number; b: number; ratio: number } {
  const k = Math.max(1, Math.round(n));
  switch (preset) {
    case 'direct-converge': {
      const a = 1 / (k * k + 2);
      const b = 1 / (k * k);
      return { a, b, ratio: a / b };
    }
    case 'direct-diverge': {
      const a = 1 / (Math.sqrt(k) - 0.3);
      const b = 1 / Math.sqrt(k);
      return { a, b, ratio: a / b };
    }
    case 'lct-rescue': {
      const a = 1 / (k * k - 0.5 * k);
      const b = 1 / (k * k);
      return { a, b, ratio: a / b };
    }
  }
}

export function computeComparisonSummary(
  preset: ComparisonPresetId,
  n: number,
  maxN = COMPARISON_MAX_N,
): ComparisonSummary {
  const clampedN = clamp(Math.round(n), 1, maxN);
  const meta = getComparisonPreset(preset);
  const rows: ComparisonTermRow[] = [];

  let partialSumA = 0;
  let partialSumB = 0;

  for (let k = 1; k <= maxN; k += 1) {
    const { a, b, ratio } = evaluateComparisonPair(preset, k);
    rows.push({
      index: k,
      a,
      b,
      ratio,
      diff: a - b,
    });
    if (k <= clampedN) {
      partialSumA += a;
      partialSumB += b;
    }
  }

  return {
    preset,
    n: clampedN,
    rows,
    currentRow: rows[clampedN - 1],
    partialSumA,
    partialSumB,
    meta,
  };
}

export function computeComparisonViewport(
  summary: ComparisonSummary,
  focusMode: ComparisonFocusMode,
  tailZoom: boolean,
): ViewportBounds {
  if (focusMode === 'ratio-full') {
    return {
      xMin: 0,
      xMax: COMPARISON_MAX_N + 1,
      yMin: -0.1,
      yMax: 2.25,
    };
  }

  const startIdx = tailZoom ? 2 : 0; // index 2 corresponds to n = 3
  let maxY = 0.05;
  for (let i = startIdx; i < summary.rows.length; i += 1) {
    maxY = Math.max(maxY, summary.rows[i].a, summary.rows[i].b);
  }

  const xMin = tailZoom ? 2.4 : 0;
  return {
    xMin,
    xMax: COMPARISON_MAX_N + 0.9,
    yMin: -maxY * 0.1,
    yMax: maxY * 1.15,
  };
}
