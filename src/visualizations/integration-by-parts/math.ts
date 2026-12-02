import { clamp } from '../shared/plot';

export type IbpPresetId = 't-exp' | 'ln-t' | 't-sin' | 'diagonal';

export interface IbpPresetMeta {
  id: IbpPresetId;
  label: string;
  formulaTex: string;
  uTex: string;
  vTex: string;
  dvTex: string;
  duTex: string;
  tMin: number;
  tMax: number;
  defaultA: number;
  defaultB: number;
  vMax: number;
  uMax: number;
  integrandMax: number;
}

export interface IbpEvaluation {
  preset: IbpPresetId;
  a: number;
  b: number;
  ua: number;
  va: number;
  ub: number;
  vb: number;
  innerRect: number;
  outerRect: number;
  rectDelta: number;
  intUdv: number;
  intVdu: number;
  tileBalanceResidual: number;
}

export interface PhasePoint {
  t: number;
  u: number;
  v: number;
  du: number;
  dv: number;
}

export const IBP_PRESETS: ReadonlyArray<IbpPresetMeta> = [
  {
    id: 't-exp',
    label: 'Exponential',
    formulaTex: String.raw`\int_a^b (t + 0.4)\,d(e^{0.45t})`,
    uTex: String.raw`u(t) = t + 0.4`,
    vTex: String.raw`v(t) = e^{0.45t}`,
    dvTex: String.raw`dv = 0.45e^{0.45t}\,dt`,
    duTex: String.raw`du = dt`,
    tMin: 0,
    tMax: 2.8,
    defaultA: 0,
    defaultB: 2.1,
    vMax: 3.8,
    uMax: 3.5,
    integrandMax: 4.9,
  },
  {
    id: 'ln-t',
    label: 'Logarithm ln(t)',
    formulaTex: String.raw`\int_a^b \ln(t)\,dt`,
    uTex: String.raw`u(t) = \ln(t)`,
    vTex: String.raw`v(t) = t`,
    dvTex: String.raw`dv = dt`,
    duTex: String.raw`du = \tfrac{1}{t}\,dt`,
    tMin: 1,
    tMax: 4.5,
    defaultA: 1,
    defaultB: 3.2,
    vMax: 4.8,
    uMax: 1.75,
    integrandMax: 1.75,
  },
  {
    id: 't-sin',
    label: 'Sine Wave',
    formulaTex: String.raw`\int_a^b (0.6t+0.4)\,d(1.6\sin(0.65t)+0.5)`,
    uTex: String.raw`u(t) = 0.6t + 0.4`,
    vTex: String.raw`v(t) = 1.6\sin(0.65t) + 0.5`,
    dvTex: String.raw`dv = 1.04\cos(0.65t)\,dt`,
    duTex: String.raw`du = 0.6\,dt`,
    tMin: 0,
    tMax: 2.4,
    defaultA: 0,
    defaultB: 1.85,
    vMax: 2.35,
    uMax: 2.1,
    integrandMax: 1.45,
  },
  {
    id: 'diagonal',
    label: 'Symmetric u = v',
    formulaTex: String.raw`\int_a^b t\,dt`,
    uTex: String.raw`u(t) = t`,
    vTex: String.raw`v(t) = t`,
    dvTex: String.raw`dv = dt`,
    duTex: String.raw`du = dt`,
    tMin: 0,
    tMax: 3.0,
    defaultA: 0,
    defaultB: 2.2,
    vMax: 3.3,
    uMax: 3.3,
    integrandMax: 3.3,
  },
];

export const MIN_T_GAP = 0.08;

export function getIbpPreset(id: IbpPresetId): IbpPresetMeta {
  return IBP_PRESETS.find((p) => p.id === id) ?? IBP_PRESETS[0];
}

export function evaluateUV(preset: IbpPresetId, t: number): PhasePoint {
  const meta = getIbpPreset(preset);
  const clampedT = clamp(t, meta.tMin, meta.tMax);

  switch (preset) {
    case 't-exp': {
      const v = Math.exp(0.45 * clampedT);
      return {
        t: clampedT,
        u: clampedT + 0.4,
        v,
        du: 1,
        dv: 0.45 * v,
      };
    }
    case 'ln-t': {
      const safeT = Math.max(1, clampedT);
      return {
        t: safeT,
        u: Math.log(safeT),
        v: safeT,
        du: 1 / safeT,
        dv: 1,
      };
    }
    case 't-sin': {
      return {
        t: clampedT,
        u: 0.6 * clampedT + 0.4,
        v: 1.6 * Math.sin(0.65 * clampedT) + 0.5,
        du: 0.6,
        dv: 1.04 * Math.cos(0.65 * clampedT),
      };
    }
    case 'diagonal': {
      return {
        t: clampedT,
        u: clampedT,
        v: clampedT,
        du: 1,
        dv: 1,
      };
    }
  }
}

function antiderivativeVdu(preset: IbpPresetId, t: number): number {
  switch (preset) {
    case 't-exp':
      return Math.exp(0.45 * t) / 0.45;
    case 'ln-t':
      return t;
    case 't-sin':
      return 0.6 * (-(1.6 / 0.65) * Math.cos(0.65 * t) + 0.5 * t);
    case 'diagonal':
      return 0.5 * t * t;
  }
}

export function clampIbpBounds(
  preset: IbpPresetId,
  rawA: number,
  rawB: number,
): { a: number; b: number } {
  const meta = getIbpPreset(preset);
  const a = clamp(rawA, meta.tMin, meta.tMax - MIN_T_GAP);
  const b = clamp(rawB, a + MIN_T_GAP, meta.tMax);
  return { a, b };
}

export function evaluateIbp(preset: IbpPresetId, rawA: number, rawB: number): IbpEvaluation {
  const { a, b } = clampIbpBounds(preset, rawA, rawB);
  const pa = evaluateUV(preset, a);
  const pb = evaluateUV(preset, b);

  const innerRect = pa.u * pa.v;
  const outerRect = pb.u * pb.v;
  const rectDelta = outerRect - innerRect;

  const intVdu = antiderivativeVdu(preset, b) - antiderivativeVdu(preset, a);
  const intUdv = rectDelta - intVdu;
  const tileBalanceResidual = innerRect + intUdv + intVdu - outerRect;

  return {
    preset,
    a,
    b,
    ua: pa.u,
    va: pa.v,
    ub: pb.u,
    vb: pb.v,
    innerRect,
    outerRect,
    rectDelta,
    intUdv,
    intVdu,
    tileBalanceResidual,
  };
}

export function samplePhaseCurve(
  preset: IbpPresetId,
  tStart: number,
  tEnd: number,
  steps = 120,
): PhasePoint[] {
  const pts: PhasePoint[] = [];
  const count = Math.max(2, steps);
  for (let i = 0; i <= count; i += 1) {
    const t = tStart + (i / count) * (tEnd - tStart);
    pts.push(evaluateUV(preset, t));
  }
  return pts;
}

export function projectPointToT(
  preset: IbpPresetId,
  targetV: number,
  targetU: number,
  tStart: number,
  tEnd: number,
): number {
  const meta = getIbpPreset(preset);
  const lo = clamp(tStart, meta.tMin, meta.tMax);
  const hi = clamp(tEnd, lo, meta.tMax);
  if (hi - lo < 1e-6) return lo;

  const samples = 120;
  let bestT = lo;
  let bestDist2 = Number.POSITIVE_INFINITY;

  for (let i = 0; i <= samples; i += 1) {
    const t = lo + (i / samples) * (hi - lo);
    const pt = evaluateUV(preset, t);
    const dv = (pt.v - targetV) / meta.vMax;
    const du = (pt.u - targetU) / meta.uMax;
    const dist2 = dv * dv + du * du;
    if (dist2 < bestDist2) {
      bestDist2 = dist2;
      bestT = t;
    }
  }

  // Golden-section local refinement around bestT
  const step = (hi - lo) / samples;
  let left = Math.max(lo, bestT - step);
  let right = Math.min(hi, bestT + step);
  const phi = (Math.sqrt(5) - 1) / 2;

  const distAt = (t: number) => {
    const pt = evaluateUV(preset, t);
    const dv = (pt.v - targetV) / meta.vMax;
    const du = (pt.u - targetU) / meta.uMax;
    return dv * dv + du * du;
  };

  for (let iter = 0; iter < 18; iter += 1) {
    const m1 = right - phi * (right - left);
    const m2 = left + phi * (right - left);
    if (distAt(m1) < distAt(m2)) {
      right = m2;
    } else {
      left = m1;
    }
  }

  return 0.5 * (left + right);
}
