import { clamp, type ViewportBounds } from '../shared/plot';

export type OptimizationPresetId = 'open-box' | 'inscribed-rect' | 'river-fence';

export interface OptimizationPresetMeta {
  id: OptimizationPresetId;
  label: string;
  shortFormulaTex: string;
  objectiveLabel: string;
  objectiveTex: string;
  derivativeTex: string;
  xSymbol: string;
  unitLabel: string;
  objectiveUnit: string;
  xMin: number;
  xMax: number;
  dragMin: number;
  dragMax: number;
  step: number;
  xOpt: number;
  optValue: number;
  defaultX: number;
  plotBounds: ViewportBounds;
}

export interface OptimizationEvaluation {
  x: number;
  value: number;
  derivative: number;
  secondDerivative: number;
  primaryDim: number;
  secondaryDim: number;
  tertiaryDim?: number;
  isNearOptimum: boolean;
}

const OPEN_BOX_X_OPT = 3 - Math.sqrt(21) / 3;
const INSCRIBED_X_OPT = 2 / Math.sqrt(3);
const RIVER_X_OPT = 30;

function evalRawValue(presetId: OptimizationPresetId, x: number): number {
  switch (presetId) {
    case 'open-box':
      return x * (10 - 2 * x) * (8 - 2 * x);
    case 'inscribed-rect':
      return 2 * x * (4 - x * x);
    case 'river-fence':
      return x * (120 - 2 * x);
  }
}

function evalRawDerivative(presetId: OptimizationPresetId, x: number): number {
  switch (presetId) {
    case 'open-box':
      return 12 * x * x - 72 * x + 80;
    case 'inscribed-rect':
      return 8 - 6 * x * x;
    case 'river-fence':
      return 120 - 4 * x;
  }
}

function evalRawSecondDerivative(presetId: OptimizationPresetId, x: number): number {
  switch (presetId) {
    case 'open-box':
      return 24 * x - 72;
    case 'inscribed-rect':
      return -12 * x;
    case 'river-fence':
      return -4;
  }
}

export const OPTIMIZATION_PRESETS: OptimizationPresetMeta[] = [
  {
    id: 'open-box',
    label: 'Open-Top Box (10 × 8)',
    shortFormulaTex: String.raw`V(x) = x(10-2x)(8-2x)`,
    objectiveLabel: 'V(x)',
    objectiveTex: String.raw`V(x) = x(10 - 2x)(8 - 2x)`,
    derivativeTex: String.raw`V'(x) = 12x^2 - 72x + 80`,
    xSymbol: 'x',
    unitLabel: 'in',
    objectiveUnit: 'in³',
    xMin: 0,
    xMax: 4,
    dragMin: 0.1,
    dragMax: 3.9,
    step: 0.02,
    xOpt: OPEN_BOX_X_OPT,
    optValue: evalRawValue('open-box', OPEN_BOX_X_OPT),
    defaultX: 0.55,
    plotBounds: { xMin: -0.25, xMax: 4.25, yMin: -6, yMax: 62 },
  },
  {
    id: 'inscribed-rect',
    label: 'Inscribed Rectangle',
    shortFormulaTex: String.raw`A(x) = 2x(4 - x^2)`,
    objectiveLabel: 'A(x)',
    objectiveTex: String.raw`A(x) = 2x(4 - x^2)`,
    derivativeTex: String.raw`A'(x) = 8 - 6x^2`,
    xSymbol: 'x',
    unitLabel: '',
    objectiveUnit: 'units²',
    xMin: 0,
    xMax: 2,
    dragMin: 0.08,
    dragMax: 1.94,
    step: 0.01,
    xOpt: INSCRIBED_X_OPT,
    optValue: evalRawValue('inscribed-rect', INSCRIBED_X_OPT),
    defaultX: 0.65,
    plotBounds: { xMin: -0.15, xMax: 2.15, yMin: -0.8, yMax: 7.2 },
  },
  {
    id: 'river-fence',
    label: 'River Pasture (120 m)',
    shortFormulaTex: String.raw`A(x) = x(120 - 2x)`,
    objectiveLabel: 'A(x)',
    objectiveTex: String.raw`A(x) = x(120 - 2x)`,
    derivativeTex: String.raw`A'(x) = 120 - 4x`,
    xSymbol: 'x',
    unitLabel: 'm',
    objectiveUnit: 'm²',
    xMin: 0,
    xMax: 60,
    dragMin: 2,
    dragMax: 58,
    step: 0.5,
    xOpt: RIVER_X_OPT,
    optValue: evalRawValue('river-fence', RIVER_X_OPT),
    defaultX: 14,
    plotBounds: { xMin: -4, xMax: 64, yMin: -180, yMax: 2100 },
  },
];

const PRESET_MAP: Record<OptimizationPresetId, OptimizationPresetMeta> = {
  'open-box': OPTIMIZATION_PRESETS[0],
  'inscribed-rect': OPTIMIZATION_PRESETS[1],
  'river-fence': OPTIMIZATION_PRESETS[2],
};

export function getOptimizationPreset(presetId: OptimizationPresetId): OptimizationPresetMeta {
  return PRESET_MAP[presetId];
}

export function evaluateOptimization(
  presetId: OptimizationPresetId,
  rawX: number,
): OptimizationEvaluation {
  const meta = getOptimizationPreset(presetId);
  const x = clamp(rawX, meta.xMin, meta.xMax);
  const value = evalRawValue(presetId, x);
  const derivative = evalRawDerivative(presetId, x);
  const secondDerivative = evalRawSecondDerivative(presetId, x);
  const optTolerance = (meta.xMax - meta.xMin) * 0.012;
  const isNearOptimum = Math.abs(x - meta.xOpt) <= optTolerance;

  switch (presetId) {
    case 'open-box':
      return {
        x,
        value,
        derivative,
        secondDerivative,
        primaryDim: 10 - 2 * x,
        secondaryDim: 8 - 2 * x,
        tertiaryDim: x,
        isNearOptimum,
      };
    case 'inscribed-rect':
      return {
        x,
        value,
        derivative,
        secondDerivative,
        primaryDim: 2 * x,
        secondaryDim: 4 - x * x,
        isNearOptimum,
      };
    case 'river-fence':
      return {
        x,
        value,
        derivative,
        secondDerivative,
        primaryDim: 120 - 2 * x,
        secondaryDim: x,
        isNearOptimum,
      };
  }
}

export function sampleObjectiveCurve(
  presetId: OptimizationPresetId,
  steps = 160,
): Array<{ x: number; y: number }> {
  const meta = getOptimizationPreset(presetId);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = meta.xMin + t * (meta.xMax - meta.xMin);
    pts.push({ x, y: evalRawValue(presetId, x) });
  }
  return pts;
}

export function sampleParabolaForInscribed(steps = 120): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const x = -2.15 + (i / steps) * 4.3;
    pts.push({ x, y: 4 - x * x });
  }
  return pts;
}
