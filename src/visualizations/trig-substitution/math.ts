import { clamp, type ViewportBounds } from '../shared/plot';

export type TrigSubPresetId =
  | 'sqrt-a2-minus-x2'
  | 'inv-sqrt-a2-plus-x2'
  | 'inv-sqrt-x2-minus-a2';

export interface TrigSubPresetMeta {
  id: TrigSubPresetId;
  label: string;
  shortTex: string;
  integralTex: string;
  subTex: string;
  dxTex: string;
  radicalTex: string;
  collapsedIntegrandTex: string;
  a: number;
  x0: number;
  xMin: number;
  xMax: number;
  defaultX: number;
  viewport: ViewportBounds;
  adjLabel: string;
  oppLabel: string;
  hypLabel: string;
  subFormulaSvg: string;
  dxFormulaSvg: string;
  radicalFormulaSvg: string;
}

export interface TrigSubEval {
  preset: TrigSubPresetId;
  a: number;
  x: number;
  x0: number;
  theta: number;
  thetaDeg: number;
  fx: number;
  radicalVal: number;
  adj: number;
  opp: number;
  hyp: number;
  integral: number;
  trigThetaIntegrand: number;
}

export const TRIG_SUB_PRESETS: ReadonlyArray<TrigSubPresetMeta> = [
  {
    id: 'sqrt-a2-minus-x2',
    label: '√(4 − x²)',
    shortTex: String.raw`\sqrt{4-x^2}`,
    integralTex: String.raw`\int_0^x \sqrt{4 - t^2}\,dt = 2\theta + \sin(2\theta)`,
    subTex: String.raw`x = 2\sin\theta`,
    dxTex: String.raw`dx = 2\cos\theta\,d\theta`,
    radicalTex: String.raw`\sqrt{4 - x^2} = 2\cos\theta`,
    collapsedIntegrandTex: String.raw`\int 4\cos^2\theta\,d\theta`,
    a: 2,
    x0: 0,
    xMin: -1.95,
    xMax: 1.95,
    defaultX: 1.0,
    viewport: { xMin: -2.2, xMax: 2.2, yMin: -0.25, yMax: 2.35 },
    adjLabel: '√(4-x²)',
    oppLabel: 'x',
    hypLabel: '2',
    subFormulaSvg: 'x = 2 sin(θ)',
    dxFormulaSvg: 'dx = 2 cos(θ) dθ',
    radicalFormulaSvg: '√(4 - x²) = 2 cos(θ)',
  },
  {
    id: 'inv-sqrt-a2-plus-x2',
    label: '1 / √(4 + x²)',
    shortTex: String.raw`\frac{1}{\sqrt{4+x^2}}`,
    integralTex: String.raw`\int_0^x \frac{dt}{\sqrt{4 + t^2}} = \ln\!\left(\frac{\sqrt{4+x^2}+x}{2}\right)`,
    subTex: String.raw`x = 2\tan\theta`,
    dxTex: String.raw`dx = 2\sec^2\theta\,d\theta`,
    radicalTex: String.raw`\sqrt{4 + x^2} = 2\sec\theta`,
    collapsedIntegrandTex: String.raw`\int \sec\theta\,d\theta`,
    a: 2,
    x0: 0,
    xMin: -3.5,
    xMax: 3.5,
    defaultX: 2.0,
    viewport: { xMin: -3.75, xMax: 3.75, yMin: -0.08, yMax: 0.65 },
    adjLabel: '2',
    oppLabel: 'x',
    hypLabel: '√(4+x²)',
    subFormulaSvg: 'x = 2 tan(θ)',
    dxFormulaSvg: 'dx = 2 sec²(θ) dθ',
    radicalFormulaSvg: '√(4 + x²) = 2 sec(θ)',
  },
  {
    id: 'inv-sqrt-x2-minus-a2',
    label: '1 / (x√(x² − 4))',
    shortTex: String.raw`\frac{1}{x\sqrt{x^2-4}}`,
    integralTex: String.raw`\int_2^x \frac{dt}{t\sqrt{t^2 - 4}} = \frac{\theta}{2} = \frac{1}{2}\operatorname{arcsec}\!\left(\frac{x}{2}\right)`,
    subTex: String.raw`x = 2\sec\theta`,
    dxTex: String.raw`dx = 2\sec\theta\tan\theta\,d\theta`,
    radicalTex: String.raw`\sqrt{x^2 - 4} = 2\tan\theta`,
    collapsedIntegrandTex: String.raw`\int \frac{1}{2}\,d\theta`,
    a: 2,
    x0: 2,
    xMin: 2.05,
    xMax: 5.0,
    defaultX: 4.0,
    viewport: { xMin: 1.65, xMax: 5.2, yMin: -0.12, yMax: 1.35 },
    adjLabel: '2',
    oppLabel: '√(x²-4)',
    hypLabel: 'x',
    subFormulaSvg: 'x = 2 sec(θ)',
    dxFormulaSvg: 'dx = 2 sec(θ)tan(θ) dθ',
    radicalFormulaSvg: '√(x² - 4) = 2 tan(θ)',
  },
];

export function getTrigSubPreset(id: TrigSubPresetId): TrigSubPresetMeta {
  return TRIG_SUB_PRESETS.find((p) => p.id === id) ?? TRIG_SUB_PRESETS[0];
}

export function evaluateTrigSubIntegrand(preset: TrigSubPresetId, t: number): number | null {
  switch (preset) {
    case 'sqrt-a2-minus-x2': {
      const inner = 4 - t * t;
      return inner >= 0 ? Math.sqrt(inner) : null;
    }
    case 'inv-sqrt-a2-plus-x2':
      return 1 / Math.sqrt(4 + t * t);
    case 'inv-sqrt-x2-minus-a2': {
      if (t <= 2.0001) return null;
      return 1 / (t * Math.sqrt(t * t - 4));
    }
  }
}

export function evaluateTrigSub(preset: TrigSubPresetId, rawX: number): TrigSubEval {
  const meta = getTrigSubPreset(preset);
  const x = clamp(rawX, meta.xMin, meta.xMax);
  const a = meta.a;

  switch (preset) {
    case 'sqrt-a2-minus-x2': {
      const radicalVal = Math.sqrt(Math.max(0, a * a - x * x));
      const theta = Math.asin(clamp(x / a, -1, 1));
      const integral = 2 * theta + 0.5 * x * radicalVal;
      const cosT = Math.cos(theta);
      return {
        preset,
        a,
        x,
        x0: meta.x0,
        theta,
        thetaDeg: (theta * 180) / Math.PI,
        fx: radicalVal,
        radicalVal,
        adj: radicalVal,
        opp: x,
        hyp: a,
        integral,
        trigThetaIntegrand: 4 * cosT * cosT,
      };
    }
    case 'inv-sqrt-a2-plus-x2': {
      const radicalVal = Math.sqrt(a * a + x * x);
      const theta = Math.atan(x / a);
      const integral = Math.log((radicalVal + x) / a);
      const secT = 1 / Math.cos(theta);
      return {
        preset,
        a,
        x,
        x0: meta.x0,
        theta,
        thetaDeg: (theta * 180) / Math.PI,
        fx: 1 / radicalVal,
        radicalVal,
        adj: a,
        opp: x,
        hyp: radicalVal,
        integral,
        trigThetaIntegrand: secT,
      };
    }
    case 'inv-sqrt-x2-minus-a2': {
      const radicalVal = Math.sqrt(Math.max(0, x * x - a * a));
      const theta = Math.acos(clamp(a / x, -1, 1));
      const integral = 0.5 * theta;
      return {
        preset,
        a,
        x,
        x0: meta.x0,
        theta,
        thetaDeg: (theta * 180) / Math.PI,
        fx: 1 / (x * radicalVal),
        radicalVal,
        adj: a,
        opp: radicalVal,
        hyp: x,
        integral,
        trigThetaIntegrand: 0.5,
      };
    }
  }
}

export function xFromTheta(preset: TrigSubPresetId, theta: number): number {
  const meta = getTrigSubPreset(preset);
  switch (preset) {
    case 'sqrt-a2-minus-x2':
      return clamp(meta.a * Math.sin(theta), meta.xMin, meta.xMax);
    case 'inv-sqrt-a2-plus-x2':
      return clamp(meta.a * Math.tan(theta), meta.xMin, meta.xMax);
    case 'inv-sqrt-x2-minus-a2': {
      const safeCos = Math.max(0.15, Math.cos(clamp(theta, 0.05, Math.PI / 2 - 0.05)));
      return clamp(meta.a / safeCos, meta.xMin, meta.xMax);
    }
  }
}

export function sampleTrigSubCurve(
  preset: TrigSubPresetId,
  steps = 220,
): Array<{ x: number; y: number }> {
  const meta = getTrigSubPreset(preset);
  const lo = preset === 'inv-sqrt-x2-minus-a2' ? 2.012 : meta.viewport.xMin;
  const hi = preset === 'sqrt-a2-minus-x2' ? 2 : meta.viewport.xMax;
  const start = preset === 'sqrt-a2-minus-x2' ? -2 : lo;

  const pts: Array<{ x: number; y: number }> = [];
  const count = Math.max(2, steps);
  for (let i = 0; i <= count; i += 1) {
    const t = start + (i / count) * (hi - start);
    const val = evaluateTrigSubIntegrand(preset, t);
    if (val !== null && Number.isFinite(val)) {
      pts.push({ x: t, y: Math.min(val, meta.viewport.yMax * 1.4) });
    }
  }
  return pts;
}
