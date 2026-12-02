import { clamp, type ViewportBounds } from '../shared/plot';

export type PartialFractionsPresetId = 'distinct-1' | 'distinct-2' | 'difference';

export interface PartialFractionsPreset {
  id: PartialFractionsPresetId;
  label: string;
  targetTex: string;
  r1: number;
  r2: number;
  exactA: number;
  exactB: number;
  exactATex: string;
  exactBTex: string;
  coverUpATex: string;
  coverUpBTex: string;
  defaultA: number;
  defaultB: number;
  defaultProbe: number;
  evaluateNumerator: (x: number) => number;
}

export const PF_VIEWPORT: ViewportBounds = {
  xMin: -4.2,
  xMax: 4.2,
  yMin: -5,
  yMax: 5,
};

export const PF_PRESETS: PartialFractionsPreset[] = [
  {
    id: 'distinct-1',
    label: '(3x − 1) / ((x + 1)(x − 2))',
    targetTex: String.raw`\frac{3x - 1}{(x + 1)(x - 2)}`,
    r1: -1,
    r2: 2,
    exactA: 4 / 3,
    exactB: 5 / 3,
    exactATex: String.raw`\frac{4}{3}`,
    exactBTex: String.raw`\frac{5}{3}`,
    coverUpATex: String.raw`A = \left.\frac{3x-1}{x-2}\right|_{x=-1} = \frac{4}{3}`,
    coverUpBTex: String.raw`B = \left.\frac{3x-1}{x+1}\right|_{x=2} = \frac{5}{3}`,
    defaultA: 0.6,
    defaultB: 2.5,
    defaultProbe: 0.5,
    evaluateNumerator: (x: number) => 3 * x - 1,
  },
  {
    id: 'distinct-2',
    label: '(2x + 5) / ((x + 2)(x − 1))',
    targetTex: String.raw`\frac{2x + 5}{(x + 2)(x - 1)}`,
    r1: -2,
    r2: 1,
    exactA: -1 / 3,
    exactB: 7 / 3,
    exactATex: String.raw`-\frac{1}{3}`,
    exactBTex: String.raw`\frac{7}{3}`,
    coverUpATex: String.raw`A = \left.\frac{2x+5}{x-1}\right|_{x=-2} = -\frac{1}{3}`,
    coverUpBTex: String.raw`B = \left.\frac{2x+5}{x+2}\right|_{x=1} = \frac{7}{3}`,
    defaultA: 1.0,
    defaultB: 1.1,
    defaultProbe: -0.5,
    evaluateNumerator: (x: number) => 2 * x + 5,
  },
  {
    id: 'difference',
    label: '4 / (x² − 1)',
    targetTex: String.raw`\frac{4}{x^2 - 1}`,
    r1: -1,
    r2: 1,
    exactA: -2,
    exactB: 2,
    exactATex: String.raw`-2`,
    exactBTex: String.raw`2`,
    coverUpATex: String.raw`A = \left.\frac{4}{x-1}\right|_{x=-1} = -2`,
    coverUpBTex: String.raw`B = \left.\frac{4}{x+1}\right|_{x=1} = 2`,
    defaultA: 1.2,
    defaultB: 1.2,
    defaultProbe: 2.0,
    evaluateNumerator: () => 4,
  },
];

export function getPartialFractionsPreset(id: PartialFractionsPresetId): PartialFractionsPreset {
  return PF_PRESETS.find((p) => p.id === id) ?? PF_PRESETS[0];
}

export function evaluateTargetRational(
  presetId: PartialFractionsPresetId,
  x: number,
): number | null {
  const preset = getPartialFractionsPreset(presetId);
  const denom = (x - preset.r1) * (x - preset.r2);
  if (Math.abs(denom) < 1e-6) return null;
  return preset.evaluateNumerator(x) / denom;
}

export function evaluatePoleTerm(coeff: number, pole: number, x: number): number | null {
  const d = x - pole;
  if (Math.abs(d) < 1e-6) return null;
  return coeff / d;
}

export function evaluatePartialSum(
  A: number,
  B: number,
  r1: number,
  r2: number,
  x: number,
): number | null {
  const t1 = evaluatePoleTerm(A, r1, x);
  const t2 = evaluatePoleTerm(B, r2, x);
  if (t1 === null || t2 === null) return null;
  return t1 + t2;
}

export function sampleRationalCurve(
  evalFn: (x: number) => number | null,
  xMin: number,
  xMax: number,
  poles: number[],
  stepsPerBranch = 120,
  yClamp = 14,
): Array<{ x: number; y: number }> {
  const sortedPoles = [...poles]
    .filter((p) => p > xMin && p < xMax)
    .sort((a, b) => a - b);

  const eps = 0.012;
  const segments: Array<[number, number]> = [];
  let cursor = xMin;

  for (const pole of sortedPoles) {
    if (pole - eps > cursor) {
      segments.push([cursor, pole - eps]);
    }
    cursor = pole + eps;
  }
  if (cursor < xMax) {
    segments.push([cursor, xMax]);
  }

  const pts: Array<{ x: number; y: number }> = [];
  segments.forEach(([segStart, segEnd], segIdx) => {
    if (segIdx > 0) {
      pts.push({ x: Number.NaN, y: Number.NaN });
    }
    for (let i = 0; i <= stepsPerBranch; i += 1) {
      const t = i / stepsPerBranch;
      const x = segStart + t * (segEnd - segStart);
      const y = evalFn(x);
      if (y === null || !Number.isFinite(y) || Math.abs(y) > yClamp) {
        pts.push({ x: Number.NaN, y: Number.NaN });
      } else {
        pts.push({ x, y });
      }
    }
  });

  return pts;
}

export function clampProbeAwayFromPoles(
  x: number,
  r1: number,
  r2: number,
  xMin = -3.9,
  xMax = 3.9,
  margin = 0.18,
): number {
  let next = clamp(x, xMin, xMax);
  for (const pole of [r1, r2]) {
    if (Math.abs(next - pole) < margin) {
      next = next >= pole ? pole + margin : pole - margin;
    }
  }
  return clamp(next, xMin, xMax);
}

export interface PartialFractionsReadout {
  targetY: number | null;
  term1Y: number | null;
  term2Y: number | null;
  sumY: number | null;
  probeError: number | null;
  rmsError: number;
  residualA: number;
  residualB: number;
  isMatched: boolean;
}

export function computePartialFractionsReadout(
  presetId: PartialFractionsPresetId,
  A: number,
  B: number,
  xProbe: number,
): PartialFractionsReadout {
  const preset = getPartialFractionsPreset(presetId);
  const targetY = evaluateTargetRational(presetId, xProbe);
  const term1Y = evaluatePoleTerm(A, preset.r1, xProbe);
  const term2Y = evaluatePoleTerm(B, preset.r2, xProbe);
  const sumY = term1Y !== null && term2Y !== null ? term1Y + term2Y : null;
  const probeError =
    targetY !== null && sumY !== null ? Math.abs(sumY - targetY) : null;

  let sqSum = 0;
  let count = 0;
  for (let i = 0; i <= 80; i += 1) {
    const x = PF_VIEWPORT.xMin + (i / 80) * (PF_VIEWPORT.xMax - PF_VIEWPORT.xMin);
    if (Math.abs(x - preset.r1) < 0.28 || Math.abs(x - preset.r2) < 0.28) {
      continue;
    }
    const r = evaluateTargetRational(presetId, x);
    const s = evaluatePartialSum(A, B, preset.r1, preset.r2, x);
    if (r !== null && s !== null) {
      const diff = s - r;
      sqSum += diff * diff;
      count += 1;
    }
  }

  const rmsError = count > 0 ? Math.sqrt(sqSum / count) : 0;
  const residualA = A - preset.exactA;
  const residualB = B - preset.exactB;
  const isMatched =
    Math.abs(residualA) < 0.025 && Math.abs(residualB) < 0.025;

  return {
    targetY,
    term1Y,
    term2Y,
    sumY,
    probeError,
    rmsError,
    residualA,
    residualB,
    isMatched,
  };
}
