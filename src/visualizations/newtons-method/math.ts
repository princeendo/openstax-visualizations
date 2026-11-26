import { clamp, type ViewportBounds } from '../shared/plot';

export type NewtonPresetId = 'sqrt2' | 'cubic-trap' | 'trig';

export interface NewtonPresetMeta {
  id: NewtonPresetId;
  label: string;
  fTex: string;
  dfTex: string;
  shortTex: string;
  defaultX0: number;
  defaultSteps: number;
  xDragMin: number;
  xDragMax: number;
}

export interface NewtonStep {
  k: number;
  xk: number;
  fxk: number;
  dfxk: number;
  xNext: number | null;
  absF: number;
  isFlatTangent: boolean;
}

export interface NewtonTrace {
  steps: NewtonStep[];
  iterates: number[];
  stoppedReason: 'completed' | 'flat-tangent' | 'diverged';
  isCyclicTrap: boolean;
}

export const NEWTON_BOUNDS: ViewportBounds = {
  xMin: -3.2,
  xMax: 3.2,
  yMin: -3.0,
  yMax: 4.0,
};

export const FLAT_DERIVATIVE_THRESHOLD = 1e-4;

export const NEWTON_PRESETS: NewtonPresetMeta[] = [
  {
    id: 'sqrt2',
    label: 'x² − 2',
    fTex: String.raw`f(x) = x^2 - 2`,
    dfTex: String.raw`f'(x) = 2x`,
    shortTex: String.raw`x^2 - 2`,
    defaultX0: 2.6,
    defaultSteps: 4,
    xDragMin: -3.0,
    xDragMax: 3.0,
  },
  {
    id: 'cubic-trap',
    label: 'x³ − 2x + 2',
    fTex: String.raw`f(x) = x^3 - 2x + 2`,
    dfTex: String.raw`f'(x) = 3x^2 - 2`,
    shortTex: String.raw`x^3 - 2x + 2`,
    defaultX0: 0,
    defaultSteps: 5,
    xDragMin: -2.6,
    xDragMax: 2.6,
  },
  {
    id: 'trig',
    label: 'cos(x) − 0.5x',
    fTex: String.raw`f(x) = \cos(x) - 0.5x`,
    dfTex: String.raw`f'(x) = -\sin(x) - 0.5`,
    shortTex: String.raw`\cos x - 0.5x`,
    defaultX0: -0.2,
    defaultSteps: 4,
    xDragMin: -3.0,
    xDragMax: 3.0,
  },
];

const PRESET_MAP: Record<NewtonPresetId, NewtonPresetMeta> = {
  sqrt2: NEWTON_PRESETS[0],
  'cubic-trap': NEWTON_PRESETS[1],
  trig: NEWTON_PRESETS[2],
};

export function getNewtonPreset(presetId: NewtonPresetId): NewtonPresetMeta {
  return PRESET_MAP[presetId];
}

export function evalNewtonFunction(presetId: NewtonPresetId, x: number): number {
  switch (presetId) {
    case 'sqrt2':
      return x * x - 2;
    case 'cubic-trap':
      return x * x * x - 2 * x + 2;
    case 'trig':
      return Math.cos(x) - 0.5 * x;
  }
}

export function evalNewtonDerivative(presetId: NewtonPresetId, x: number): number {
  switch (presetId) {
    case 'sqrt2':
      return 2 * x;
    case 'cubic-trap':
      return 3 * x * x - 2;
    case 'trig':
      return -Math.sin(x) - 0.5;
  }
}

export function runNewtonMethod(
  presetId: NewtonPresetId,
  rawX0: number,
  stepCount: number,
): NewtonTrace {
  const meta = getNewtonPreset(presetId);
  const clampedCount = Math.round(clamp(stepCount, 1, 6));
  const x0 = clamp(rawX0, meta.xDragMin, meta.xDragMax);

  const steps: NewtonStep[] = [];
  const iterates: number[] = [x0];
  let stoppedReason: NewtonTrace['stoppedReason'] = 'completed';
  let currentX = x0;

  for (let k = 0; k < clampedCount; k++) {
    const fxk = evalNewtonFunction(presetId, currentX);
    const dfxk = evalNewtonDerivative(presetId, currentX);
    const absF = Math.abs(fxk);

    if (!Number.isFinite(fxk) || !Number.isFinite(dfxk)) {
      stoppedReason = 'diverged';
      break;
    }

    if (Math.abs(dfxk) < FLAT_DERIVATIVE_THRESHOLD) {
      steps.push({
        k,
        xk: currentX,
        fxk,
        dfxk,
        xNext: null,
        absF,
        isFlatTangent: true,
      });
      stoppedReason = 'flat-tangent';
      break;
    }

    const xNext = currentX - fxk / dfxk;
    if (!Number.isFinite(xNext) || Math.abs(xNext) > 1e5) {
      steps.push({
        k,
        xk: currentX,
        fxk,
        dfxk,
        xNext: null,
        absF,
        isFlatTangent: false,
      });
      stoppedReason = 'diverged';
      break;
    }

    steps.push({
      k,
      xk: currentX,
      fxk,
      dfxk,
      xNext,
      absF,
      isFlatTangent: false,
    });
    iterates.push(xNext);
    currentX = xNext;
  }

  let isCyclicTrap = false;
  for (let i = 0; i < iterates.length; i++) {
    for (let j = i + 2; j < iterates.length; j++) {
      if (
        Math.abs(iterates[i] - iterates[j]) < 1e-3 &&
        Math.abs(evalNewtonFunction(presetId, iterates[i])) > 1e-2
      ) {
        isCyclicTrap = true;
        break;
      }
    }
    if (isCyclicTrap) break;
  }

  return {
    steps,
    iterates,
    stoppedReason,
    isCyclicTrap,
  };
}

export function sampleNewtonCurve(
  presetId: NewtonPresetId,
  steps = 200,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const x = NEWTON_BOUNDS.xMin + (i / steps) * (NEWTON_BOUNDS.xMax - NEWTON_BOUNDS.xMin);
    pts.push({ x, y: evalNewtonFunction(presetId, x) });
  }
  return pts;
}
