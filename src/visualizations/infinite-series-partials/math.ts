import { clamp } from '../shared/plot';

export type SeriesPresetId = 'geometric' | 'telescoping' | 'harmonic';

export interface SeriesPresetMeta {
  id: SeriesPresetId;
  label: string;
  formulaTex: string;
  termTex: string;
  description: string;
}

export const SERIES_MAX_N = 32;

export const SERIES_PRESETS: SeriesPresetMeta[] = [
  {
    id: 'geometric',
    label: 'Geometric',
    formulaTex: String.raw`\sum_{n=0}^{\infty} r^n`,
    termTex: String.raw`a_k = r^{k-1}`,
    description: 'Converges to 1/(1−r) when |r| < 1; diverges when |r| ≥ 1.',
  },
  {
    id: 'telescoping',
    label: 'Telescoping',
    formulaTex: String.raw`\sum_{n=1}^{\infty}\!\left(\frac{1}{n}-\frac{1}{n+1}\right)`,
    termTex: String.raw`a_n = \frac{1}{n}-\frac{1}{n+1}`,
    description: 'Inner terms cancel in pairs, leaving S_N = 1 − 1/(N+1) → 1.',
  },
  {
    id: 'harmonic',
    label: 'Harmonic',
    formulaTex: String.raw`\sum_{n=1}^{\infty}\frac{1}{n}`,
    termTex: String.raw`a_n = \frac{1}{n}`,
    description: 'Terms shrink to 0, yet partial sums climb past every ceiling.',
  },
];

export function getSeriesPreset(id: SeriesPresetId): SeriesPresetMeta {
  return SERIES_PRESETS.find((item) => item.id === id) ?? SERIES_PRESETS[0];
}

export interface SeriesTerm {
  index: number;
  term: number;
  partialSum: number;
}

export interface SeriesSummary {
  preset: SeriesPresetId;
  r: number;
  n: number;
  terms: SeriesTerm[];
  currentTerm: number;
  currentPartialSum: number;
  converges: boolean;
  limitSum: number | null;
  remainingGap: number | null;
}

/**
 * Evaluates the k-th term (1-indexed) of the selected series preset.
 * For geometric, k = 1 corresponds to n = 0 (r^0 = 1), so S_N = sum_{n=0}^{N-1} r^n.
 */
export function evaluateSeriesTerm(preset: SeriesPresetId, k: number, r = 0.5): number {
  const idx = Math.max(1, Math.round(k));
  switch (preset) {
    case 'geometric':
      return Math.pow(r, idx - 1);
    case 'telescoping':
      return 1 / idx - 1 / (idx + 1);
    case 'harmonic':
      return 1 / idx;
  }
}

export function getSeriesLimit(preset: SeriesPresetId, r = 0.5): number | null {
  switch (preset) {
    case 'geometric':
      return Math.abs(r) < 1 ? 1 / (1 - r) : null;
    case 'telescoping':
      return 1;
    case 'harmonic':
      return null;
  }
}

export function computeSeriesSummary(
  preset: SeriesPresetId,
  n: number,
  r = 0.5,
  maxN = SERIES_MAX_N,
): SeriesSummary {
  const clampedN = clamp(Math.round(n), 1, maxN);
  const clampedR = clamp(r, -0.85, 1.15);
  const terms: SeriesTerm[] = [];
  let running = 0;

  for (let k = 1; k <= maxN; k += 1) {
    const term = evaluateSeriesTerm(preset, k, clampedR);
    running += term;
    terms.push({
      index: k,
      term,
      partialSum: running,
    });
  }

  const limitSum = getSeriesLimit(preset, clampedR);
  const converges = limitSum !== null;
  const active = terms[clampedN - 1];

  return {
    preset,
    r: clampedR,
    n: clampedN,
    terms,
    currentTerm: active.term,
    currentPartialSum: active.partialSum,
    converges,
    limitSum,
    remainingGap: limitSum !== null ? limitSum - active.partialSum : null,
  };
}

/** For harmonic blocks, every term from m + 1 through 2m is at least 1/(2m). */
export function seriesSteps(preset: SeriesPresetId, r: number) {
  const ends = preset === 'harmonic' ? [1, 2, 4, 8, 16, 32] : [1, 2, 3, 4, 5, 6, 7, 8];
  const { terms } = computeSeriesSummary(preset, SERIES_MAX_N, r);
  return ends.map((n, i) => {
    const before = ends[i - 1] ?? 0;
    const previous = before === 0 ? 0 : terms[before - 1].partialSum;
    const total = terms[n - 1].partialSum;
    return { n, previous, total, rise: total - previous, parts: terms.slice(before, n) };
  });
}
