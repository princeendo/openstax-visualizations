import { clamp, type ViewportBounds } from '../shared/plot';

export type TrigIntegralPresetId = 'sin-squared' | 'cos-squared' | 'sin-cubed' | 'sin2-cos2';

export interface TrigIntegralPresetMeta {
  id: TrigIntegralPresetId;
  label: string;
  shortTex: string;
  identityTex: string;
  antiderivTex: string;
  strategyLabel: string;
  midline: number;
  midlineLabel: string;
  defaultB: number;
}

export interface TrigIntegralEval {
  preset: TrigIntegralPresetId;
  b: number;
  fx: number;
  midline: number;
  integral: number;
  averageValue: number;
  midlineRectArea: number;
  oscillationResidual: number;
}

export const TWO_PI = 2 * Math.PI;
export const TRIG_INT_VIEWPORT: ViewportBounds = {
  xMin: -0.25,
  xMax: 6.6,
  yMin: -1.2,
  yMax: 1.4,
};

export const TRIG_INTEGRAL_PRESETS: ReadonlyArray<TrigIntegralPresetMeta> = [
  {
    id: 'sin-squared',
    label: 'sin²(x)',
    shortTex: String.raw`\sin^2(x)`,
    identityTex: String.raw`\sin^2(x) = \frac{1}{2} - \frac{1}{2}\cos(2x)`,
    antiderivTex: String.raw`\int_0^b \sin^2(x)\,dx = \frac{b}{2} - \frac{1}{4}\sin(2b)`,
    strategyLabel: 'Even power → Half-angle reduction',
    midline: 0.5,
    midlineLabel: 'y = 1/2',
    defaultB: TWO_PI,
  },
  {
    id: 'cos-squared',
    label: 'cos²(x)',
    shortTex: String.raw`\cos^2(x)`,
    identityTex: String.raw`\cos^2(x) = \frac{1}{2} + \frac{1}{2}\cos(2x)`,
    antiderivTex: String.raw`\int_0^b \cos^2(x)\,dx = \frac{b}{2} + \frac{1}{4}\sin(2b)`,
    strategyLabel: 'Even power → Half-angle reduction',
    midline: 0.5,
    midlineLabel: 'y = 1/2',
    defaultB: TWO_PI,
  },
  {
    id: 'sin-cubed',
    label: 'sin³(x)',
    shortTex: String.raw`\sin^3(x)`,
    identityTex: String.raw`\sin^3(x) = (1 - \cos^2 x)\sin x`,
    antiderivTex: String.raw`\int_0^b \sin^3(x)\,dx = \frac{2}{3} - \cos(b) + \frac{1}{3}\cos^3(b)`,
    strategyLabel: 'Odd power → Peel sin(x), let u = cos(x)',
    midline: 0,
    midlineLabel: 'y = 0',
    defaultB: TWO_PI,
  },
  {
    id: 'sin2-cos2',
    label: 'sin²(x)cos²(x)',
    shortTex: String.raw`\sin^2(x)\cos^2(x)`,
    identityTex: String.raw`\sin^2(x)\cos^2(x) = \frac{1}{8}\bigl(1 - \cos(4x)\bigr)`,
    antiderivTex: String.raw`\int_0^b \sin^2(x)\cos^2(x)\,dx = \frac{b}{8} - \frac{1}{32}\sin(4b)`,
    strategyLabel: 'Both even → Double half-angle (4x ripple)',
    midline: 0.125,
    midlineLabel: 'y = 1/8',
    defaultB: TWO_PI,
  },
];

export function getTrigIntegralPreset(id: TrigIntegralPresetId): TrigIntegralPresetMeta {
  return TRIG_INTEGRAL_PRESETS.find((p) => p.id === id) ?? TRIG_INTEGRAL_PRESETS[0];
}

export function evaluateTrigIntegrand(preset: TrigIntegralPresetId, x: number): number {
  const s = Math.sin(x);
  const c = Math.cos(x);
  switch (preset) {
    case 'sin-squared':
      return s * s;
    case 'cos-squared':
      return c * c;
    case 'sin-cubed':
      return s * s * s;
    case 'sin2-cos2':
      return s * s * c * c;
  }
}

export function evaluateTrigIntegralExact(preset: TrigIntegralPresetId, bRaw: number): number {
  const b = clamp(bRaw, 0, TWO_PI);
  switch (preset) {
    case 'sin-squared':
      return 0.5 * b - 0.25 * Math.sin(2 * b);
    case 'cos-squared':
      return 0.5 * b + 0.25 * Math.sin(2 * b);
    case 'sin-cubed': {
      const cb = Math.cos(b);
      return 2 / 3 - cb + (cb * cb * cb) / 3;
    }
    case 'sin2-cos2':
      return b / 8 - Math.sin(4 * b) / 32;
  }
}

export function evaluateTrigIntegralState(
  preset: TrigIntegralPresetId,
  bRaw: number,
): TrigIntegralEval {
  const b = clamp(bRaw, 0, TWO_PI);
  const meta = getTrigIntegralPreset(preset);
  const fx = evaluateTrigIntegrand(preset, b);
  const integral = evaluateTrigIntegralExact(preset, b);
  const averageValue = b > 1e-6 ? integral / b : fx;
  const midlineRectArea = meta.midline * b;
  const oscillationResidual = integral - midlineRectArea;

  return {
    preset,
    b,
    fx,
    midline: meta.midline,
    integral,
    averageValue,
    midlineRectArea,
    oscillationResidual,
  };
}

export function sampleTrigIntegrand(
  preset: TrigIntegralPresetId,
  xStart = 0,
  xEnd = TWO_PI,
  steps = 220,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  const count = Math.max(2, steps);
  for (let i = 0; i <= count; i += 1) {
    const x = xStart + (i / count) * (xEnd - xStart);
    pts.push({ x, y: evaluateTrigIntegrand(preset, x) });
  }
  return pts;
}
