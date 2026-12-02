import { clamp } from '../shared/plot';

export type PolarArcPresetId = 'spiral' | 'cardioid' | 'circle-offcenter';

export interface PolarArcPresetMeta {
  id: PolarArcPresetId;
  label: string;
  formulaTex: string;
  thetaMin: number;
  thetaMax: number;
  defaultTheta: number;
  maxRadius: number;
  centerWorldX: number;
  centerWorldY: number;
}

export interface LocalPolarTriangle {
  theta1: number;
  theta2: number;
  dTheta: number;
  r1: number;
  r2: number;
  dr: number;
  angularLeg: number;
  dsApprox: number;
  chordLength: number;
  p1: { x: number; y: number };
  q: { x: number; y: number };
  p2: { x: number; y: number };
}

export const POLAR_ARC_PRESETS: PolarArcPresetMeta[] = [
  {
    id: 'spiral',
    label: 'Spiral',
    formulaTex: String.raw`r(\theta) = 0.35\theta + 0.5`,
    thetaMin: 0,
    thetaMax: 3 * Math.PI,
    defaultTheta: 4.2,
    maxRadius: 3.9,
    centerWorldX: 0,
    centerWorldY: 0,
  },
  {
    id: 'cardioid',
    label: 'Cardioid',
    formulaTex: String.raw`r(\theta) = 1.3(1 + \cos\theta)`,
    thetaMin: 0,
    thetaMax: 2 * Math.PI,
    defaultTheta: 1.05,
    maxRadius: 2.8,
    centerWorldX: 0.55,
    centerWorldY: 0,
  },
  {
    id: 'circle-offcenter',
    label: 'Off-Center Circle',
    formulaTex: String.raw`r(\theta) = 2.6\cos\theta`,
    thetaMin: -Math.PI / 2,
    thetaMax: Math.PI / 2,
    defaultTheta: 0.45,
    maxRadius: 2.8,
    centerWorldX: 1.25,
    centerWorldY: 0,
  },
];

export function getPolarArcPreset(id: PolarArcPresetId): PolarArcPresetMeta {
  return POLAR_ARC_PRESETS.find((item) => item.id === id) ?? POLAR_ARC_PRESETS[0];
}

export function evaluatePolarArcR(id: PolarArcPresetId, theta: number): number {
  switch (id) {
    case 'spiral':
      return 0.35 * theta + 0.5;
    case 'cardioid':
      return 1.3 * (1 + Math.cos(theta));
    case 'circle-offcenter':
      return 2.6 * Math.cos(theta);
  }
}

export function evaluatePolarArcDr(id: PolarArcPresetId, theta: number): number {
  switch (id) {
    case 'spiral':
      return 0.35;
    case 'cardioid':
      return -1.3 * Math.sin(theta);
    case 'circle-offcenter':
      return -2.6 * Math.sin(theta);
  }
}

export function samplePolarArcCurve(
  id: PolarArcPresetId,
  thetaStart: number,
  thetaEnd: number,
  steps = 360,
): Array<{ theta: number; r: number; x: number; y: number }> {
  const safeSteps = Math.max(8, Math.round(steps));
  const pts: Array<{ theta: number; r: number; x: number; y: number }> = [];
  for (let i = 0; i <= safeSteps; i++) {
    const t = thetaStart + ((thetaEnd - thetaStart) * i) / safeSteps;
    const r = evaluatePolarArcR(id, t);
    pts.push({ theta: t, r, x: r * Math.cos(t), y: r * Math.sin(t) });
  }
  return pts;
}

export function computeLocalPolarTriangle(
  id: PolarArcPresetId,
  theta: number,
  dTheta: number,
): LocalPolarTriangle {
  const theta1 = theta;
  const theta2 = theta + dTheta;
  const r1 = evaluatePolarArcR(id, theta1);
  const r2 = evaluatePolarArcR(id, theta2);
  const dr = r2 - r1;
  const angularLeg = Math.abs(r1) * dTheta;
  const dsApprox = Math.hypot(angularLeg, dr);

  const p1 = { x: r1 * Math.cos(theta1), y: r1 * Math.sin(theta1) };
  const q = { x: r1 * Math.cos(theta2), y: r1 * Math.sin(theta2) };
  const p2 = { x: r2 * Math.cos(theta2), y: r2 * Math.sin(theta2) };
  const chordLength = Math.hypot(p2.x - p1.x, p2.y - p1.y);

  return {
    theta1,
    theta2,
    dTheta,
    r1,
    r2,
    dr,
    angularLeg,
    dsApprox,
    chordLength,
    p1,
    q,
    p2,
  };
}

/**
 * Integrates sqrt(r^2 + (dr/dtheta)^2) from a to b using composite Simpson's rule.
 */
export function integratePolarArcLength(
  id: PolarArcPresetId,
  a: number,
  b: number,
  subdivisions = 400,
): number {
  if (b <= a) return 0;
  const n = Math.max(4, subdivisions + (subdivisions % 2));
  const h = (b - a) / n;
  let sum = 0;

  for (let i = 0; i <= n; i++) {
    const t = a + i * h;
    const r = evaluatePolarArcR(id, t);
    const dr = evaluatePolarArcDr(id, t);
    const speed = Math.hypot(r, dr);
    const coeff = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += coeff * speed;
  }

  return (sum * h) / 3;
}

export function unwrapArcThetaNear(
  rawAngle: number,
  referenceTheta: number,
  thetaMin: number,
  thetaMax: number,
): number {
  const twoPi = 2 * Math.PI;
  const k = Math.round((referenceTheta - rawAngle) / twoPi);
  return clamp(rawAngle + k * twoPi, thetaMin, thetaMax);
}
