import { clamp, type ViewportBounds } from '../shared/plot';

export type ParamCalcPresetId = 'loop' | 'astroid' | 'cycloid';
export type CriticalFeatureKind = 'horizontal' | 'vertical' | 'cusp';

export interface CriticalFeature {
  t: number;
  x: number;
  y: number;
  kind: CriticalFeatureKind;
  label: string;
}

export interface ParamCalcPresetMeta {
  id: ParamCalcPresetId;
  label: string;
  formulaTex: string;
  derivTex: string;
  tMin: number;
  tMax: number;
  defaultT: number;
  vectorScale: number;
  viewport: ViewportBounds;
}

export const PARAM_CALC_PRESETS: ParamCalcPresetMeta[] = [
  {
    id: 'loop',
    label: 'Cubic Loop',
    formulaTex: String.raw`x = t^2 - 2,\; y = t^3 - 3t`,
    derivTex: String.raw`\frac{dx}{dt} = 2t,\; \frac{dy}{dt} = 3t^2 - 3`,
    tMin: -2.05,
    tMax: 2.05,
    defaultT: 1.35,
    vectorScale: 0.28,
    viewport: { xMin: -4.0, xMax: 4.0, yMin: -2.75, yMax: 2.75 },
  },
  {
    id: 'astroid',
    label: 'Astroid',
    formulaTex: String.raw`x = 2.6\cos^3 t,\; y = 2.6\sin^3 t`,
    derivTex: String.raw`\frac{dx}{dt} = -7.8\cos^2 t\sin t,\; \frac{dy}{dt} = 7.8\sin^2 t\cos t`,
    tMin: 0,
    tMax: 2 * Math.PI,
    defaultT: 0.65,
    vectorScale: 0.32,
    viewport: { xMin: -4.4, xMax: 4.4, yMin: -3.025, yMax: 3.025 },
  },
  {
    id: 'cycloid',
    label: 'Cycloid',
    formulaTex: String.raw`x = 0.8(t-\sin t)-2.2,\; y = 0.8(1-\cos t)-0.5`,
    derivTex: String.raw`\frac{dx}{dt} = 0.8(1 - \cos t),\; \frac{dy}{dt} = 0.8\sin t`,
    tMin: 0,
    tMax: 2.4 * Math.PI,
    defaultT: 2.1,
    vectorScale: 0.9,
    viewport: { xMin: -3.4, xMax: 4.6, yMin: -2.2, yMax: 3.3 },
  },
];

export function getParamCalcPreset(id: ParamCalcPresetId): ParamCalcPresetMeta {
  return PARAM_CALC_PRESETS.find((p) => p.id === id) ?? PARAM_CALC_PRESETS[0];
}

export type TangentState = 'horizontal' | 'vertical' | 'cusp' | 'oblique';

export interface ParamCalcEvaluation {
  preset: ParamCalcPresetId;
  t: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  speed: number;
  slope: number | null;
  tangentState: TangentState;
}

export function evaluateParamCalc(
  preset: ParamCalcPresetId,
  rawT: number,
): ParamCalcEvaluation {
  const meta = getParamCalcPreset(preset);
  const t = clamp(rawT, meta.tMin, meta.tMax);

  let x = 0;
  let y = 0;
  let dx = 0;
  let dy = 0;

  if (preset === 'loop') {
    x = t * t - 2;
    y = t * t * t - 3 * t;
    dx = 2 * t;
    dy = 3 * t * t - 3;
  } else if (preset === 'astroid') {
    const c = Math.cos(t);
    const s = Math.sin(t);
    x = 2.6 * c * c * c;
    y = 2.6 * s * s * s;
    dx = -7.8 * c * c * s;
    dy = 7.8 * s * s * c;
  } else {
    const s = Math.sin(t);
    const c = Math.cos(t);
    x = 0.8 * (t - s) - 2.2;
    y = 0.8 * (1 - c) - 0.5;
    dx = 0.8 * (1 - c);
    dy = 0.8 * s;
  }

  const speed = Math.hypot(dx, dy);
  const eps = 0.04;
  let tangentState: TangentState = 'oblique';
  let slope: number | null = null;

  if (speed < eps) {
    tangentState = 'cusp';
  } else if (Math.abs(dx) < eps) {
    tangentState = 'vertical';
  } else if (Math.abs(dy) < eps) {
    tangentState = 'horizontal';
    slope = 0;
  } else {
    slope = dy / dx;
  }

  return { preset, t, x, y, dx, dy, speed, slope, tangentState };
}

export function getCriticalFeatures(preset: ParamCalcPresetId): CriticalFeature[] {
  const evalFeature = (t: number, kind: CriticalFeatureKind, label: string): CriticalFeature => {
    const ev = evaluateParamCalc(preset, t);
    return { t, x: ev.x, y: ev.y, kind, label };
  };

  if (preset === 'loop') {
    return [
      evalFeature(-1, 'horizontal', 'H (t=-1)'),
      evalFeature(1, 'horizontal', 'H (t=1)'),
      evalFeature(0, 'vertical', 'V (t=0)'),
    ];
  }

  if (preset === 'astroid') {
    return [
      evalFeature(0, 'cusp', 'Cusp'),
      evalFeature(Math.PI / 2, 'cusp', 'Cusp'),
      evalFeature(Math.PI, 'cusp', 'Cusp'),
      evalFeature((3 * Math.PI) / 2, 'cusp', 'Cusp'),
    ];
  }

  return [
    evalFeature(0, 'cusp', 'Cusp (t=0)'),
    evalFeature(Math.PI, 'horizontal', 'H (t=pi)'),
    evalFeature(2 * Math.PI, 'cusp', 'Cusp (t=2pi)'),
  ];
}

export function sampleParamCalcCurve(
  preset: ParamCalcPresetId,
  samples = 300,
): Array<{ t: number; x: number; y: number }> {
  const meta = getParamCalcPreset(preset);
  const pts: Array<{ t: number; x: number; y: number }> = [];
  for (let i = 0; i <= samples; i++) {
    const t = meta.tMin + ((meta.tMax - meta.tMin) * i) / samples;
    const ev = evaluateParamCalc(preset, t);
    pts.push({ t, x: ev.x, y: ev.y });
  }
  return pts;
}

export function findNearestParamCalcT(
  preset: ParamCalcPresetId,
  wx: number,
  wy: number,
  currentT: number,
): number {
  const meta = getParamCalcPreset(preset);
  const tSpan = meta.tMax - meta.tMin;
  const samples = 360;
  let bestT = clamp(currentT, meta.tMin, meta.tMax);
  let bestScore = Infinity;

  for (let i = 0; i <= samples; i++) {
    const t = meta.tMin + (tSpan * i) / samples;
    const ev = evaluateParamCalc(preset, t);
    const distSq = (ev.x - wx) * (ev.x - wx) + (ev.y - wy) * (ev.y - wy);
    const dtNorm = Math.abs(t - currentT) / tSpan;
    const score = distSq + 0.09 * dtNorm * dtNorm;
    if (score < bestScore) {
      bestScore = score;
      bestT = t;
    }
  }
  return bestT;
}

export const LOOP_CROSSING_T = Math.sqrt(3);
