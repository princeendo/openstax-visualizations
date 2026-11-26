export type RelatedRatesSceneId = 'ladder' | 'cone';

export const LADDER_LENGTH = 5;
export const LADDER_X_MIN = 0.4;
export const LADDER_X_MAX = 4.9;
export const DX_DT_MIN = 0.2;
export const DX_DT_MAX = 2.0;

export const CONE_RADIUS = 2;
export const CONE_HEIGHT = 5;
export const CONE_H_MIN = 0.3;
export const CONE_H_MAX = 4.9;
export const DV_DT_MIN = 0.5;
export const DV_DT_MAX = 4.0;

export interface LadderEvaluation {
  x: number;
  y: number;
  dxDt: number;
  dyDt: number;
  angleRad: number;
  angleDeg: number;
  dThetaDt: number;
  speedRatio: number;
}

export interface LadderCurvePoint {
  x: number;
  absDyDt: number;
}

export interface ConeEvaluation {
  h: number;
  r: number;
  dVdt: number;
  dhDt: number;
  drDt: number;
  surfaceArea: number;
  volume: number;
  capacity: number;
  fillFraction: number;
}

export interface ConeCurvePoint {
  h: number;
  dhDt: number;
}

function clampVal(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function evaluateLadder(xInput: number, dxDtInput: number): LadderEvaluation {
  const x = clampVal(xInput, LADDER_X_MIN, LADDER_X_MAX);
  const dxDt = clampVal(dxDtInput, DX_DT_MIN, DX_DT_MAX);
  const y = Math.sqrt(Math.max(1e-9, LADDER_LENGTH * LADDER_LENGTH - x * x));
  const dyDt = -(x / y) * dxDt;
  const angleRad = Math.atan2(y, x);
  const angleDeg = (angleRad * 180) / Math.PI;
  const dThetaDt = -dxDt / y;
  const speedRatio = Math.abs(dyDt) / dxDt;

  return {
    x,
    y,
    dxDt,
    dyDt,
    angleRad,
    angleDeg,
    dThetaDt,
    speedRatio,
  };
}

export function ladderXFromY(yInput: number): number {
  const yMax = Math.sqrt(LADDER_LENGTH * LADDER_LENGTH - LADDER_X_MIN * LADDER_X_MIN);
  const yMin = Math.sqrt(LADDER_LENGTH * LADDER_LENGTH - LADDER_X_MAX * LADDER_X_MAX);
  const y = clampVal(yInput, yMin, yMax);
  return clampVal(
    Math.sqrt(Math.max(0, LADDER_LENGTH * LADDER_LENGTH - y * y)),
    LADDER_X_MIN,
    LADDER_X_MAX,
  );
}

export function sampleLadderSpeedCurve(dxDt: number, steps = 120): LadderCurvePoint[] {
  const points: LadderCurvePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = LADDER_X_MIN + (i / steps) * (LADDER_X_MAX - LADDER_X_MIN);
    const ev = evaluateLadder(x, dxDt);
    points.push({ x, absDyDt: Math.abs(ev.dyDt) });
  }
  return points;
}

export function stepLadderAnimation(
  x: number,
  dxDt: number,
  dtSec: number,
): { nextX: number; hitEnd: boolean } {
  const clampedDt = Math.max(0, dtSec);
  const raw = clampVal(x, LADDER_X_MIN, LADDER_X_MAX) + dxDt * clampedDt;
  if (raw >= LADDER_X_MAX) {
    return { nextX: LADDER_X_MAX, hitEnd: true };
  }
  return { nextX: raw, hitEnd: false };
}

export function coneRadiusAtHeight(h: number): number {
  return (CONE_RADIUS / CONE_HEIGHT) * h;
}

export function coneVolumeAtHeight(h: number): number {
  const r = coneRadiusAtHeight(h);
  return (Math.PI / 3) * r * r * h;
}

export function coneHeightFromVolume(volume: number): number {
  const ratio = CONE_RADIUS / CONE_HEIGHT;
  const safeVol = Math.max(0, volume);
  return Math.cbrt((3 * safeVol) / (Math.PI * ratio * ratio));
}

export function evaluateCone(hInput: number, dVdtInput: number): ConeEvaluation {
  const h = clampVal(hInput, CONE_H_MIN, CONE_H_MAX);
  const dVdt = clampVal(dVdtInput, DV_DT_MIN, DV_DT_MAX);
  const r = coneRadiusAtHeight(h);
  const surfaceArea = Math.PI * r * r;
  const volume = coneVolumeAtHeight(h);
  const capacity = coneVolumeAtHeight(CONE_HEIGHT);
  const dhDt = dVdt / surfaceArea;
  const drDt = (CONE_RADIUS / CONE_HEIGHT) * dhDt;

  return {
    h,
    r,
    dVdt,
    dhDt,
    drDt,
    surfaceArea,
    volume,
    capacity,
    fillFraction: volume / capacity,
  };
}

export function sampleConeRateCurve(dVdt: number, steps = 120): ConeCurvePoint[] {
  const points: ConeCurvePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const h = CONE_H_MIN + (i / steps) * (CONE_H_MAX - CONE_H_MIN);
    const ev = evaluateCone(h, dVdt);
    points.push({ h, dhDt: ev.dhDt });
  }
  return points;
}

export function stepConeAnimation(
  h: number,
  dVdt: number,
  dtSec: number,
): { nextH: number; hitTop: boolean } {
  const clampedDt = Math.max(0, dtSec);
  const currentV = coneVolumeAtHeight(clampVal(h, CONE_H_MIN, CONE_H_MAX));
  const nextV = currentV + dVdt * clampedDt;
  const maxV = coneVolumeAtHeight(CONE_H_MAX);
  if (nextV >= maxV) {
    return { nextH: CONE_H_MAX, hitTop: true };
  }
  return {
    nextH: clampVal(coneHeightFromVolume(nextV), CONE_H_MIN, CONE_H_MAX),
    hitTop: false,
  };
}
