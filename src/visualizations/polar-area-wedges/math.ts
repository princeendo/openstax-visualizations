import { clamp } from '../shared/plot';

export type PolarAreaPresetId = 'cardioid' | 'rose-petal' | 'limacon-loop';

export interface PolarAreaPresetMeta {
  id: PolarAreaPresetId;
  label: string;
  formulaTex: string;
  domainMin: number;
  domainMax: number;
  defaultAlpha: number;
  defaultBeta: number;
  maxRadius: number;
}

export interface PolarWedge {
  index: number;
  thetaStart: number;
  thetaEnd: number;
  thetaMid: number;
  rMid: number;
  absR: number;
  area: number;
  reflected: boolean;
}

export interface PolarAreaSummary {
  wedges: PolarWedge[];
  wedgeSum: number;
  exactIntegral: number;
  error: number;
  dTheta: number;
}

export const POLAR_AREA_PRESETS: PolarAreaPresetMeta[] = [
  {
    id: 'cardioid',
    label: 'Cardioid',
    formulaTex: String.raw`r(\theta) = 1.4(1 + \cos\theta)`,
    domainMin: 0,
    domainMax: 2 * Math.PI,
    defaultAlpha: 0,
    defaultBeta: 2 * Math.PI,
    maxRadius: 2.9,
  },
  {
    id: 'rose-petal',
    label: 'Rose Petal',
    formulaTex: String.raw`r(\theta) = 2.4\cos(2\theta)`,
    domainMin: -Math.PI,
    domainMax: Math.PI,
    defaultAlpha: -Math.PI / 4,
    defaultBeta: Math.PI / 4,
    maxRadius: 2.6,
  },
  {
    id: 'limacon-loop',
    label: 'Limaçon Inner Loop',
    formulaTex: String.raw`r(\theta) = 1 + 2\cos\theta`,
    domainMin: 0,
    domainMax: 2 * Math.PI,
    defaultAlpha: (2 * Math.PI) / 3,
    defaultBeta: (4 * Math.PI) / 3,
    maxRadius: 3.1,
  },
];

export function getPolarAreaPreset(id: PolarAreaPresetId): PolarAreaPresetMeta {
  return POLAR_AREA_PRESETS.find((item) => item.id === id) ?? POLAR_AREA_PRESETS[0];
}

export function evaluatePolarAreaR(id: PolarAreaPresetId, theta: number): number {
  switch (id) {
    case 'cardioid':
      return 1.4 * (1 + Math.cos(theta));
    case 'rose-petal':
      return 2.4 * Math.cos(2 * theta);
    case 'limacon-loop':
      return 1 + 2 * Math.cos(theta);
  }
}

export function samplePolarAreaCurve(
  id: PolarAreaPresetId,
  thetaStart: number,
  thetaEnd: number,
  steps = 360,
): Array<{ theta: number; r: number; x: number; y: number }> {
  const safeSteps = Math.max(8, Math.round(steps));
  const pts: Array<{ theta: number; r: number; x: number; y: number }> = [];
  for (let i = 0; i <= safeSteps; i++) {
    const t = thetaStart + ((thetaEnd - thetaStart) * i) / safeSteps;
    const r = evaluatePolarAreaR(id, t);
    pts.push({ theta: t, r, x: r * Math.cos(t), y: r * Math.sin(t) });
  }
  return pts;
}

/**
 * Computes exact polar area (1/2) * integral_alpha^beta r(theta)^2 dtheta
 * using composite Simpson's rule.
 */
export function computeExactPolarArea(
  id: PolarAreaPresetId,
  alpha: number,
  beta: number,
  subdivisions = 400,
): number {
  if (beta <= alpha) return 0;
  const n = Math.max(4, subdivisions + (subdivisions % 2));
  const h = (beta - alpha) / n;
  let sum = 0;

  for (let i = 0; i <= n; i++) {
    const t = alpha + i * h;
    const r = evaluatePolarAreaR(id, t);
    const val = 0.5 * r * r;
    const coeff = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += coeff * val;
  }

  return (sum * h) / 3;
}

export function computePolarAreaSummary(
  id: PolarAreaPresetId,
  alpha: number,
  beta: number,
  n: number,
): PolarAreaSummary {
  const safeN = clamp(Math.round(n), 1, 120);
  const safeBeta = Math.max(alpha, beta);
  const dTheta = (safeBeta - alpha) / safeN;
  const wedges: PolarWedge[] = [];
  let wedgeSum = 0;

  for (let i = 0; i < safeN; i++) {
    const thetaStart = alpha + i * dTheta;
    const thetaEnd = thetaStart + dTheta;
    const thetaMid = 0.5 * (thetaStart + thetaEnd);
    const rMid = evaluatePolarAreaR(id, thetaMid);
    const area = 0.5 * rMid * rMid * dTheta;
    wedgeSum += area;

    wedges.push({
      index: i + 1,
      thetaStart,
      thetaEnd,
      thetaMid,
      rMid,
      absR: Math.abs(rMid),
      area,
      reflected: rMid < -1e-9,
    });
  }

  const exactIntegral = computeExactPolarArea(id, alpha, safeBeta);
  return {
    wedges,
    wedgeSum,
    exactIntegral,
    error: Math.abs(wedgeSum - exactIntegral),
    dTheta,
  };
}

export function unwrapAngleInDomain(
  rawAngle: number,
  referenceAngle: number,
  domainMin: number,
  domainMax: number,
): number {
  const twoPi = 2 * Math.PI;
  const k = Math.round((referenceAngle - rawAngle) / twoPi);
  return clamp(rawAngle + k * twoPi, domainMin, domainMax);
}
