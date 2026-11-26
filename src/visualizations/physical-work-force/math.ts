import { clamp } from '../shared/plot';

export type WorkMode = 'spring' | 'pump';
export type TankShape = 'cylinder' | 'cone';

export const SPRING_MAX_X = 4.0;
export const SPRING_MIN_K = 2.0;
export const SPRING_MAX_K = 12.0;

export const TANK_HEIGHT = 4.0; // meters
export const TANK_TOP_RADIUS = 1.5; // meters
export const WATER_SPECIFIC_WEIGHT_KN = 9.8; // rho * g in kN / m^3 (1000 * 9.8 / 1000)

export interface SpringSummary {
  k: number;
  x: number;
  force: number; // N
  work: number; // J
  halfStretchWork: number; // J at x/2
}

export interface PumpSliceInfo {
  y: number; // m from bottom
  radius: number; // m
  crossSectionArea: number; // m^2
  liftDistance: number; // m to rim (TANK_HEIGHT - y)
  workDensityKjPerM: number; // dW/dy in kJ/m (kN)
}

export interface PumpSummary {
  shape: TankShape;
  fillHeight: number;
  slice: PumpSliceInfo;
  totalWorkKj: number;
  waterVolumeM3: number;
}

/**
 * Evaluates Hooke's Law force F(x) = k * x and work W = 0.5 * k * x^2.
 */
export function computeSpringSummary(kInput: number, xInput: number): SpringSummary {
  const k = clamp(kInput, SPRING_MIN_K, SPRING_MAX_K);
  const x = clamp(xInput, 0, SPRING_MAX_X);
  const force = k * x;
  const work = 0.5 * k * x * x;
  const halfStretchWork = 0.5 * k * (0.5 * x) * (0.5 * x);
  return { k, x, force, work, halfStretchWork };
}

/**
 * Evaluates tank radius r(y) at height y in [0, TANK_HEIGHT].
 */
export function evaluateTankRadius(shape: TankShape, yInput: number): number {
  const y = clamp(yInput, 0, TANK_HEIGHT);
  if (shape === 'cylinder') return TANK_TOP_RADIUS;
  return (TANK_TOP_RADIUS / TANK_HEIGHT) * y;
}

/**
 * Evaluates slice work density w(y) = rho * g * A(y) * (H_tank - y) in kJ/m.
 */
export function evaluatePumpWorkDensity(shape: TankShape, yInput: number): number {
  const y = clamp(yInput, 0, TANK_HEIGHT);
  const r = evaluateTankRadius(shape, y);
  const area = Math.PI * r * r;
  const lift = TANK_HEIGHT - y;
  return WATER_SPECIFIC_WEIGHT_KN * area * lift;
}

/**
 * Computes exact pumping work (in kJ) and water volume (in m^3) for water filled from 0 to H.
 */
export function computePumpSummary(
  shape: TankShape,
  fillHeightInput: number,
  sliceYInput: number,
): PumpSummary {
  const fillHeight = clamp(fillHeightInput, 0.4, TANK_HEIGHT);
  const sliceY = clamp(sliceYInput, 0.08, fillHeight - 0.08);

  const r = evaluateTankRadius(shape, sliceY);
  const crossSectionArea = Math.PI * r * r;
  const liftDistance = TANK_HEIGHT - sliceY;
  const workDensityKjPerM = WATER_SPECIFIC_WEIGHT_KN * crossSectionArea * liftDistance;

  let totalWorkKj: number;
  let waterVolumeM3: number;

  if (shape === 'cylinder') {
    const area = Math.PI * TANK_TOP_RADIUS * TANK_TOP_RADIUS;
    waterVolumeM3 = area * fillHeight;
    totalWorkKj =
      WATER_SPECIFIC_WEIGHT_KN *
      area *
      (TANK_HEIGHT * fillHeight - 0.5 * fillHeight * fillHeight);
  } else {
    const slope = TANK_TOP_RADIUS / TANK_HEIGHT;
    const factor = Math.PI * slope * slope;
    waterVolumeM3 = (factor / 3) * Math.pow(fillHeight, 3);
    totalWorkKj =
      WATER_SPECIFIC_WEIGHT_KN *
      factor *
      ((TANK_HEIGHT / 3) * Math.pow(fillHeight, 3) - 0.25 * Math.pow(fillHeight, 4));
  }

  return {
    shape,
    fillHeight,
    slice: {
      y: sliceY,
      radius: r,
      crossSectionArea,
      liftDistance,
      workDensityKjPerM,
    },
    totalWorkKj,
    waterVolumeM3,
  };
}
