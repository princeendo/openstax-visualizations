import { clamp } from '../shared/plot';

export type PolarPresetId =
  | 'rose-3'
  | 'rose-4'
  | 'limacon'
  | 'cardioid'
  | 'spiral';

export interface PolarPresetMeta {
  id: PolarPresetId;
  label: string;
  formulaTex: string;
  thetaMin: number;
  thetaMax: number;
  defaultTheta: number;
  rMin: number;
  rMax: number;
  maxRadius: number;
  note: string;
}

export interface PolarPoint {
  theta: number;
  r: number;
  x: number;
  y: number;
}

export interface SignedPolarSegment {
  sign: 'pos' | 'neg';
  points: PolarPoint[];
}

export const POLAR_PRESETS: PolarPresetMeta[] = [
  {
    id: 'rose-3',
    label: '3-Petal Rose',
    formulaTex: String.raw`r(\theta) = 2.4\cos(3\theta)`,
    thetaMin: 0,
    thetaMax: 2 * Math.PI,
    defaultTheta: 1.05,
    rMin: -2.8,
    rMax: 2.8,
    maxRadius: 2.8,
    note: 'Finishes 3 petals on [0, π], then retraces them on [π, 2π].',
  },
  {
    id: 'rose-4',
    label: '4-Petal Rose',
    formulaTex: String.raw`r(\theta) = 2.4\sin(2\theta)`,
    thetaMin: 0,
    thetaMax: 2 * Math.PI,
    defaultTheta: 0.95,
    rMin: -2.8,
    rMax: 2.8,
    maxRadius: 2.8,
    note: 'Four positive/negative lobes paint four petals over [0, 2π].',
  },
  {
    id: 'limacon',
    label: 'Limaçon',
    formulaTex: String.raw`r(\theta) = 1 + 2\cos\theta`,
    thetaMin: 0,
    thetaMax: 2 * Math.PI,
    defaultTheta: Math.PI,
    rMin: -1.4,
    rMax: 3.3,
    maxRadius: 3.3,
    note: 'Inner loop appears strictly where r(θ) < 0 on (2π/3, 4π/3).',
  },
  {
    id: 'cardioid',
    label: 'Cardioid',
    formulaTex: String.raw`r(\theta) = 1.4(1 + \cos\theta)`,
    thetaMin: 0,
    thetaMax: 2 * Math.PI,
    defaultTheta: 1.35,
    rMin: -0.5,
    rMax: 3.1,
    maxRadius: 3.1,
    note: 'Touches the origin with r(π) = 0 without ever going negative.',
  },
  {
    id: 'spiral',
    label: 'Spiral',
    formulaTex: String.raw`r(\theta) = 0.25\theta`,
    thetaMin: 0,
    thetaMax: 4 * Math.PI,
    defaultTheta: 2.6 * Math.PI,
    rMin: -0.4,
    rMax: 3.5,
    maxRadius: 3.5,
    note: 'Monotonically growing radius over two full turns [0, 4π].',
  },
];

export function getPolarPreset(id: PolarPresetId): PolarPresetMeta {
  return POLAR_PRESETS.find((item) => item.id === id) ?? POLAR_PRESETS[0];
}

export function evaluatePolarR(id: PolarPresetId, theta: number): number {
  switch (id) {
    case 'rose-3':
      return 2.4 * Math.cos(3 * theta);
    case 'rose-4':
      return 2.4 * Math.sin(2 * theta);
    case 'limacon':
      return 1 + 2 * Math.cos(theta);
    case 'cardioid':
      return 1.4 * (1 + Math.cos(theta));
    case 'spiral':
      return 0.25 * theta;
  }
}

export function polarToCartesian(r: number, theta: number): { x: number; y: number } {
  return {
    x: r * Math.cos(theta),
    y: r * Math.sin(theta),
  };
}

export function samplePolarCurve(
  id: PolarPresetId,
  thetaStart: number,
  thetaEnd: number,
  steps = 360,
): PolarPoint[] {
  const safeSteps = Math.max(4, Math.round(steps));
  const points: PolarPoint[] = [];
  if (thetaEnd <= thetaStart) {
    const r = evaluatePolarR(id, thetaStart);
    const { x, y } = polarToCartesian(r, thetaStart);
    return [{ theta: thetaStart, r, x, y }];
  }

  for (let i = 0; i <= safeSteps; i++) {
    const t = thetaStart + ((thetaEnd - thetaStart) * i) / safeSteps;
    const r = evaluatePolarR(id, t);
    const { x, y } = polarToCartesian(r, t);
    points.push({ theta: t, r, x, y });
  }
  return points;
}

/**
 * Splits a sampled polar curve into contiguous positive (r >= 0) and
 * negative (r < 0) segments, inserting interpolated r = 0 crossings so
 * Cartesian area fills and polar sign colors join cleanly at the pole.
 */
export function splitPolarBySign(
  id: PolarPresetId,
  thetaStart: number,
  thetaEnd: number,
  steps = 360,
): SignedPolarSegment[] {
  const samples = samplePolarCurve(id, thetaStart, thetaEnd, steps);
  if (samples.length === 0) return [];

  const segments: SignedPolarSegment[] = [];
  const signOf = (r: number): 'pos' | 'neg' => (r >= -1e-9 ? 'pos' : 'neg');

  let currentSign = signOf(samples[0].r);
  let currentPoints: PolarPoint[] = [samples[0]];

  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1];
    const curr = samples[i];
    const prevNeg = prev.r < -1e-9;
    const currNeg = curr.r < -1e-9;

    if (prevNeg !== currNeg && Math.abs(curr.r - prev.r) > 1e-12) {
      const frac = clamp(-prev.r / (curr.r - prev.r), 0, 1);
      const zeroTheta = prev.theta + frac * (curr.theta - prev.theta);
      const zeroPoint: PolarPoint = { theta: zeroTheta, r: 0, x: 0, y: 0 };

      currentPoints.push(zeroPoint);
      segments.push({ sign: currentSign, points: currentPoints });

      currentSign = signOf(curr.r);
      currentPoints = [zeroPoint, curr];
    } else {
      currentPoints.push(curr);
    }
  }

  if (currentPoints.length > 0) {
    segments.push({ sign: currentSign, points: currentPoints });
  }

  return segments;
}

/**
 * Maps a raw angle in [-pi, pi] to the branch of rawAngle + 2*pi*k closest
 * to referenceTheta, then clamps within [thetaMin, thetaMax].
 */
export function unwrapThetaNear(
  rawAngle: number,
  referenceTheta: number,
  thetaMin: number,
  thetaMax: number,
): number {
  const twoPi = 2 * Math.PI;
  const k = Math.round((referenceTheta - rawAngle) / twoPi);
  const candidate = rawAngle + k * twoPi;
  return clamp(candidate, thetaMin, thetaMax);
}
