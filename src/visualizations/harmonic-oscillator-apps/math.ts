import { clamp, type ViewportBounds } from '../shared/plot';

export const MASS_MIN = 0.5;
export const MASS_MAX = 3.0;
export const SPRING_K_MIN = 1.0;
export const SPRING_K_MAX = 8.0;
export const DAMPER_C_MIN = 0.0;
export const DAMPER_C_MAX = 3.0;
export const X0_MIN = -1.8;
export const X0_MAX = 1.8;
export const T_TIME_MAX = 12.0;
export const T_PHASE_MAX = 18.0;

export interface OscillatorParams {
  m: number;
  k: number;
  c: number;
  x0: number;
}

export interface OscillatorState {
  t: number;
  x: number;
  v: number;
  accel: number;
  potentialEnergy: number;
  kineticEnergy: number;
  totalEnergy: number;
}

export interface OscillatorSummary {
  omega0: number;
  zeta: number;
  criticalC: number;
  period: number;
  regime: 'undamped' | 'underdamped' | 'critical' | 'overdamped';
}

export function clampOscillatorParams(params: OscillatorParams): OscillatorParams {
  return {
    m: clamp(Number.isFinite(params.m) ? params.m : 1.0, MASS_MIN, MASS_MAX),
    k: clamp(Number.isFinite(params.k) ? params.k : 4.0, SPRING_K_MIN, SPRING_K_MAX),
    c: clamp(Number.isFinite(params.c) ? params.c : 0.25, DAMPER_C_MIN, DAMPER_C_MAX),
    x0: clamp(Number.isFinite(params.x0) ? params.x0 : 1.4, X0_MIN, X0_MAX),
  };
}

export function summarizeOscillator(params: OscillatorParams): OscillatorSummary {
  const { m, k, c } = clampOscillatorParams(params);
  const omega0 = Math.sqrt(k / m);
  const criticalC = 2 * Math.sqrt(m * k);
  const zeta = c / criticalC;
  const period = (2 * Math.PI) / omega0;

  let regime: OscillatorSummary['regime'] = 'underdamped';
  if (c === 0) regime = 'undamped';
  else if (Math.abs(c - criticalC) <= 1e-10) regime = 'critical';
  else if (c > criticalC) regime = 'overdamped';

  return { omega0, zeta, criticalC, period, regime };
}

export function evaluateOscillatorState(
  t: number,
  params: OscillatorParams,
  v0 = 0,
): OscillatorState {
  const { m, k, c, x0 } = clampOscillatorParams(params);
  const b = c / m;
  const w0Sq = k / m;
  const alpha = -b / 2;
  const disc = b * b - 4 * w0Sq;
  const decay = Math.exp(alpha * t);
  const coeff = v0 - alpha * x0;

  let x = 0;
  let v = 0;

  if (disc < -1e-10) {
    const omegaD = Math.sqrt(-disc) / 2;
    const sinRatio = omegaD * t < 1e-5 ? t : Math.sin(omegaD * t) / omegaD;
    const cosTerm = Math.cos(omegaD * t);
    x = decay * (x0 * cosTerm + coeff * sinRatio);
    v =
      decay *
      (alpha * (x0 * cosTerm + coeff * sinRatio) +
        (-x0 * omegaD * Math.sin(omegaD * t) + coeff * cosTerm));
  } else if (disc > 1e-10) {
    const s = Math.sqrt(disc) / 2;
    const sinhRatio = s * t < 1e-5 ? t : Math.sinh(s * t) / s;
    const coshTerm = Math.cosh(s * t);
    x = decay * (x0 * coshTerm + coeff * sinhRatio);
    v =
      decay *
      (alpha * (x0 * coshTerm + coeff * sinhRatio) +
        (x0 * s * Math.sinh(s * t) + coeff * coshTerm));
  } else {
    x = decay * (x0 + coeff * t);
    v = decay * (alpha * (x0 + coeff * t) + coeff);
  }

  const accel = (-c * v - k * x) / m;
  const potentialEnergy = 0.5 * k * x * x;
  const kineticEnergy = 0.5 * m * v * v;
  const totalEnergy = potentialEnergy + kineticEnergy;

  return {
    t,
    x,
    v,
    accel,
    potentialEnergy,
    kineticEnergy,
    totalEnergy,
  };
}

export function sampleOscillatorTrajectory(
  params: OscillatorParams,
  tMax = T_TIME_MAX,
  steps = 280,
): OscillatorState[] {
  const result: OscillatorState[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = (i / steps) * tMax;
    result.push(evaluateOscillatorState(t, params));
  }
  return result;
}

export function computeTimeBounds(params: OscillatorParams): ViewportBounds {
  const { m, k, x0 } = clampOscillatorParams(params);
  const vBound = Math.abs(x0) * Math.sqrt(k / m);
  const yLimit = clamp(Math.ceil(Math.max(1.8, Math.abs(x0), vBound) * 1.18 * 2) / 2, 2.0, 7.5);
  return {
    xMin: 0,
    xMax: T_TIME_MAX,
    yMin: -yLimit,
    yMax: yLimit,
  };
}

export function computePhaseBounds(params: OscillatorParams): ViewportBounds {
  const { m, k, x0 } = clampOscillatorParams(params);
  const xHalf = Math.max(1.8, Math.abs(x0) * 1.25);
  const vPeak = Math.max(1.8, Math.abs(x0) * Math.sqrt(k / m) * 1.25);
  return {
    xMin: -xHalf,
    xMax: xHalf,
    yMin: -vPeak,
    yMax: vPeak,
  };
}

export function buildSpringCoilPath(
  xCenter: number,
  yTop: number,
  yBottom: number,
  coils = 10,
  halfWidth = 16,
): string {
  const lead = Math.min(12, (yBottom - yTop) * 0.16);
  const bodyTop = yTop + lead;
  const bodyBottom = yBottom - lead;
  const span = bodyBottom - bodyTop;
  const segments = coils * 2;
  const parts: string[] = [
    `M ${xCenter.toFixed(1)} ${yTop.toFixed(1)}`,
    `L ${xCenter.toFixed(1)} ${bodyTop.toFixed(1)}`,
  ];

  for (let i = 1; i < segments; i += 1) {
    const frac = i / segments;
    const py = bodyTop + frac * span;
    const px = xCenter + (i % 2 === 1 ? halfWidth : -halfWidth);
    parts.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
  }

  parts.push(`L ${xCenter.toFixed(1)} ${bodyBottom.toFixed(1)}`);
  parts.push(`L ${xCenter.toFixed(1)} ${yBottom.toFixed(1)}`);
  return parts.join(' ');
}

export function phaseCaption(params: OscillatorParams) {
  if (params.x0 === 0) return 'At rest at equilibrium';
  switch (summarizeOscillator(params).regime) {
    case 'undamped':
      return 'Undamped · closed orbit';
    case 'underdamped':
      return 'Underdamped · inward spiral';
    case 'critical':
      return 'Critical · return without crossing';
    case 'overdamped':
      return 'Overdamped · return without crossing';
  }
}
