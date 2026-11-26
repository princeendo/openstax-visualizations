import { clamp, type ViewportBounds } from '../shared/plot';

export type LhopitalPresetId = 'sin-over-x' | 'exp-over-x' | 'second-order' | 'ln-over-x';

export interface LhopitalPresetMeta {
  id: LhopitalPresetId;
  label: string;
  shortTex: string;
  fTex: string;
  gTex: string;
  limitTex: string;
  lhopitalOrder: 1 | 2;
  fPrime0: number;
  gPrime0: number;
  fDoublePrime0: number;
  gDoublePrime0: number;
  limitValue: number;
  minDomainX: number;
  defaultZoom: number;
  defaultProbe: number;
}

export interface LhopitalEvaluation {
  x: number;
  fx: number;
  gx: number;
  fTan: number;
  gTan: number;
  ratio: number;
  exactLimit: number;
  fPrimeAtX: number;
  gPrimeAtX: number;
  isDomainValid: boolean;
}

export const BASE_HALF_X = 1.8;
export const BASE_HALF_Y = (BASE_HALF_X * 550) / 800; // 1.2375 for 1:1 geometric aspect ratio

export const LHOPITAL_PRESETS: LhopitalPresetMeta[] = [
  {
    id: 'sin-over-x',
    label: 'sin(2x) / x',
    shortTex: String.raw`\frac{\sin(2x)}{x}`,
    fTex: String.raw`f(x) = \sin(2x)`,
    gTex: String.raw`g(x) = x`,
    limitTex: String.raw`\lim_{x\to 0}\frac{\sin(2x)}{x} = \frac{f'(0)}{g'(0)} = \frac{2}{1} = 2`,
    lhopitalOrder: 1,
    fPrime0: 2,
    gPrime0: 1,
    fDoublePrime0: 0,
    gDoublePrime0: 0,
    limitValue: 2,
    minDomainX: -Infinity,
    defaultZoom: 2,
    defaultProbe: 0.42,
  },
  {
    id: 'exp-over-x',
    label: '(eˣ − 1) / (2x)',
    shortTex: String.raw`\frac{e^x - 1}{2x}`,
    fTex: String.raw`f(x) = e^x - 1`,
    gTex: String.raw`g(x) = 2x`,
    limitTex: String.raw`\lim_{x\to 0}\frac{e^x - 1}{2x} = \frac{f'(0)}{g'(0)} = \frac{1}{2} = 0.5`,
    lhopitalOrder: 1,
    fPrime0: 1,
    gPrime0: 2,
    fDoublePrime0: 1,
    gDoublePrime0: 0,
    limitValue: 0.5,
    minDomainX: -Infinity,
    defaultZoom: 2,
    defaultProbe: 0.45,
  },
  {
    id: 'second-order',
    label: '(1 − cos x) / x²',
    shortTex: String.raw`\frac{1 - \cos(x)}{x^2}`,
    fTex: String.raw`f(x) = 1 - \cos(x)`,
    gTex: String.raw`g(x) = x^2`,
    limitTex: String.raw`\lim_{x\to 0}\frac{1-\cos x}{x^2} = \frac{f''(0)}{g''(0)} = \frac{1}{2} = 0.5`,
    lhopitalOrder: 2,
    fPrime0: 0,
    gPrime0: 0,
    fDoublePrime0: 1,
    gDoublePrime0: 2,
    limitValue: 0.5,
    minDomainX: -Infinity,
    defaultZoom: 3,
    defaultProbe: 0.35,
  },
  {
    id: 'ln-over-x',
    label: 'ln(1 + 3x) / (2x)',
    shortTex: String.raw`\frac{\ln(1 + 3x)}{2x}`,
    fTex: String.raw`f(x) = \ln(1 + 3x)`,
    gTex: String.raw`g(x) = 2x`,
    limitTex: String.raw`\lim_{x\to 0}\frac{\ln(1+3x)}{2x} = \frac{f'(0)}{g'(0)} = \frac{3}{2} = 1.5`,
    lhopitalOrder: 1,
    fPrime0: 3,
    gPrime0: 2,
    fDoublePrime0: -9,
    gDoublePrime0: 0,
    limitValue: 1.5,
    minDomainX: -0.31,
    defaultZoom: 2.5,
    defaultProbe: 0.32,
  },
];

const PRESET_MAP: Record<LhopitalPresetId, LhopitalPresetMeta> = {
  'sin-over-x': LHOPITAL_PRESETS[0],
  'exp-over-x': LHOPITAL_PRESETS[1],
  'second-order': LHOPITAL_PRESETS[2],
  'ln-over-x': LHOPITAL_PRESETS[3],
};

export function getLhopitalPreset(presetId: LhopitalPresetId): LhopitalPresetMeta {
  return PRESET_MAP[presetId];
}

export function getZoomBounds(zoom: number): ViewportBounds {
  const z = clamp(zoom, 1, 30);
  const halfX = BASE_HALF_X / z;
  const halfY = BASE_HALF_Y / z;
  return {
    xMin: -halfX,
    xMax: halfX,
    yMin: -halfY,
    yMax: halfY,
  };
}

export function evalNumerator(presetId: LhopitalPresetId, x: number): number {
  switch (presetId) {
    case 'sin-over-x':
      return Math.sin(2 * x);
    case 'exp-over-x':
      return Math.exp(x) - 1;
    case 'second-order':
      return 1 - Math.cos(x);
    case 'ln-over-x':
      return 1 + 3 * x > 1e-9 ? Math.log(1 + 3 * x) : Number.NaN;
  }
}

export function evalDenominator(presetId: LhopitalPresetId, x: number): number {
  switch (presetId) {
    case 'sin-over-x':
      return x;
    case 'exp-over-x':
      return 2 * x;
    case 'second-order':
      return x * x;
    case 'ln-over-x':
      return 2 * x;
  }
}

export function evalNumeratorPrime(presetId: LhopitalPresetId, x: number): number {
  switch (presetId) {
    case 'sin-over-x':
      return 2 * Math.cos(2 * x);
    case 'exp-over-x':
      return Math.exp(x);
    case 'second-order':
      return Math.sin(x);
    case 'ln-over-x':
      return 1 + 3 * x > 1e-9 ? 3 / (1 + 3 * x) : Number.NaN;
  }
}

export function evalDenominatorPrime(presetId: LhopitalPresetId, x: number): number {
  switch (presetId) {
    case 'sin-over-x':
      return 1;
    case 'exp-over-x':
      return 2;
    case 'second-order':
      return 2 * x;
    case 'ln-over-x':
      return 2;
  }
}

export function clampProbeForZoom(
  presetId: LhopitalPresetId,
  rawX: number,
  zoom: number,
): number {
  const meta = getLhopitalPreset(presetId);
  const bounds = getZoomBounds(zoom);
  const edgePad = 0.86;
  const minX = Math.max(bounds.xMin * edgePad, meta.minDomainX);
  const maxX = bounds.xMax * edgePad;
  const clamped = clamp(rawX, minX, maxX);
  const minAbs = 0.004 / clamp(zoom, 1, 30);
  if (Math.abs(clamped) < minAbs) {
    return clamped >= 0 ? minAbs : -minAbs;
  }
  return clamped;
}

export function evaluateLhopital(
  presetId: LhopitalPresetId,
  x: number,
): LhopitalEvaluation {
  const meta = getLhopitalPreset(presetId);
  const fx = evalNumerator(presetId, x);
  const gx = evalDenominator(presetId, x);
  const isDomainValid = Number.isFinite(fx) && Number.isFinite(gx);
  const fTan = meta.fPrime0 * x;
  const gTan = meta.gPrime0 * x;
  const ratio = isDomainValid && Math.abs(gx) > 1e-12 ? fx / gx : Number.NaN;

  return {
    x,
    fx,
    gx,
    fTan,
    gTan,
    ratio,
    exactLimit: meta.limitValue,
    fPrimeAtX: evalNumeratorPrime(presetId, x),
    gPrimeAtX: evalDenominatorPrime(presetId, x),
    isDomainValid,
  };
}

export function sampleLhopitalCurves(
  presetId: LhopitalPresetId,
  xMin: number,
  xMax: number,
  steps = 200,
): {
  fPts: Array<{ x: number; y: number }>;
  gPts: Array<{ x: number; y: number }>;
} {
  const fPts: Array<{ x: number; y: number }> = [];
  const gPts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const x = xMin + (i / steps) * (xMax - xMin);
    fPts.push({ x, y: evalNumerator(presetId, x) });
    gPts.push({ x, y: evalDenominator(presetId, x) });
  }
  return { fPts, gPts };
}
