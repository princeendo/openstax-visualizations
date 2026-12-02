export type AlternatingPresetId = 'alt-harmonic' | 'leibniz' | 'alt-p2';

export interface AlternatingPresetMeta {
  id: AlternatingPresetId;
  label: string;
  formulaTex: string;
  termTex: string;
  limitTex: string;
  trueSum: number;
  description: string;
}

export interface AlternatingStep {
  k: number;
  bk: number;
  term: number;
  partialSum: number;
  nextBk: number;
  nextPartialSum: number;
  remainder: number;
  absError: number;
  intervalMin: number;
  intervalMax: number;
  isOdd: boolean;
}

export const MAX_ALT_N = 18;

export const ALTERNATING_PRESETS: AlternatingPresetMeta[] = [
  {
    id: 'alt-harmonic',
    label: 'Alt. Harmonic',
    formulaTex: String.raw`\sum_{n=1}^{\infty} \frac{(-1)^{n-1}}{n} = \ln 2`,
    termTex: String.raw`b_n = \frac{1}{n}`,
    limitTex: String.raw`\ln 2 \approx 0.6931`,
    trueSum: Math.LN2,
    description: 'Shrinks as 1/n — guaranteed to trap ln 2, though many hops are needed for tight precision.',
  },
  {
    id: 'leibniz',
    label: 'Leibniz π/4',
    formulaTex: String.raw`\sum_{n=1}^{\infty} \frac{(-1)^{n-1}}{2n-1} = \frac{\pi}{4}`,
    termTex: String.raw`b_n = \frac{1}{2n-1}`,
    limitTex: String.raw`\frac{\pi}{4} \approx 0.7854`,
    trueSum: Math.PI / 4,
    description: 'Odd reciprocals step left and right around π/4, pinching the true sum on every single term.',
  },
  {
    id: 'alt-p2',
    label: 'Alt. p = 2',
    formulaTex: String.raw`\sum_{n=1}^{\infty} \frac{(-1)^{n-1}}{n^2} = \frac{\pi^2}{12}`,
    termTex: String.raw`b_n = \frac{1}{n^2}`,
    limitTex: String.raw`\frac{\pi^2}{12} \approx 0.8225`,
    trueSum: (Math.PI * Math.PI) / 12,
    description: 'Step sizes 1/n² collapse quadratically, locking onto π²/12 within just a handful of hops.',
  },
];

export function getAlternatingPreset(id: AlternatingPresetId): AlternatingPresetMeta {
  return ALTERNATING_PRESETS.find((item) => item.id === id) ?? ALTERNATING_PRESETS[0];
}

export function evaluateAlternatingMagnitude(preset: AlternatingPresetId, n: number): number {
  const safeN = Math.max(1, Math.floor(n));
  switch (preset) {
    case 'alt-harmonic':
      return 1 / safeN;
    case 'leibniz':
      return 1 / (2 * safeN - 1);
    case 'alt-p2':
      return 1 / (safeN * safeN);
  }
}

export function computeAlternatingSteps(
  preset: AlternatingPresetId,
  maxN = MAX_ALT_N,
): AlternatingStep[] {
  const meta = getAlternatingPreset(preset);
  const safeMax = Math.max(1, Math.floor(maxN));
  const steps: AlternatingStep[] = [];
  let running = 0;

  for (let k = 1; k <= safeMax; k += 1) {
    const isOdd = k % 2 === 1;
    const bk = evaluateAlternatingMagnitude(preset, k);
    const term = isOdd ? bk : -bk;
    running += term;

    const nextBk = evaluateAlternatingMagnitude(preset, k + 1);
    const nextTerm = (k + 1) % 2 === 1 ? nextBk : -nextBk;
    const nextPartialSum = running + nextTerm;

    const remainder = meta.trueSum - running;
    const absError = Math.abs(remainder);
    const intervalMin = Math.min(running, nextPartialSum);
    const intervalMax = Math.max(running, nextPartialSum);

    steps.push({
      k,
      bk,
      term,
      partialSum: running,
      nextBk,
      nextPartialSum,
      remainder,
      absError,
      intervalMin,
      intervalMax,
      isOdd,
    });
  }

  return steps;
}
