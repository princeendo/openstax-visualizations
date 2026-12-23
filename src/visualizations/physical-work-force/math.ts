export type Job = 'spring' | 'cylinder' | 'coneDown' | 'coneUp' | 'gateDown' | 'gateUp';

/** The stretch of the spring, and the depth of the tank and the gate, in meters. */
export const REACH = 4;
export const RADIUS = 1.5;
export const GATE_WIDTH = 3;
/** Weight of water in kN per cubic meter. This is also its pressure in kPa per meter of depth. */
export const WATER = 9.8;
export const SPRING_K = 6;

const FULL_WEIGHT = WATER * Math.PI * RADIUS ** 2;
const FULL_WIDTH = WATER * GATE_WIDTH;

/**
 * Every job has the same form: a slice at distance s adds size(s) · s for each meter of its thickness.
 * For the spring, s is the stretch and the size is k. For water, s is the depth, which is also the lift,
 * and the size is the weight of one meter of water (tank) or 9.8 times the width (gate).
 * Each size is a polynomial in s, given by its coefficients.
 */
const SIZE: Record<Job, number[]> = {
  spring: [SPRING_K],
  cylinder: [FULL_WEIGHT],
  coneDown: [FULL_WEIGHT, (-2 * FULL_WEIGHT) / REACH, FULL_WEIGHT / REACH ** 2],
  coneUp: [0, 0, FULL_WEIGHT / REACH ** 2],
  gateDown: [FULL_WIDTH, -FULL_WIDTH / REACH],
  gateUp: [0, FULL_WIDTH / REACH],
};

const integrate = (job: Job, from: number, to: number, extra: number) =>
  SIZE[job].reduce((sum, c, i) => sum + (c * (to ** (i + 1 + extra) - from ** (i + 1 + extra))) / (i + 1 + extra), 0);

export const sizeAt = (job: Job, s: number) => SIZE[job].reduce((sum, c, i) => sum + c * s ** i, 0);
export const rateAt = (job: Job, s: number) => sizeAt(job, s) * s;
/** k · distance, the weight of the water, or 9.8 · area. */
export const amount = (job: Job, from: number, to: number) => integrate(job, from, to, 0);
/** The true work or force of a piece. */
export const total = (job: Job, from: number, to: number) => integrate(job, from, to, 1);
/** The same piece, if all of it had the pull, the lift or the depth of its far end. */
export const asOne = (job: Job, from: number, to: number) => amount(job, from, to) * to;

/** Half of the width of the tank or the gate at a depth. */
export function halfWidth(job: Job, s: number): number {
  if (job === 'coneDown' || job === 'gateDown') return RADIUS * (1 - s / REACH);
  if (job === 'coneUp' || job === 'gateUp') return (RADIUS * s) / REACH;
  return RADIUS;
}

/** Pieces of equal thickness from 0 to s. The last one can be thinner. */
export function cut(s: number, thickness: number): Array<{ from: number; to: number }> {
  return Array.from({ length: Math.ceil(s / thickness - 1e-9) }, (_, i) => ({
    from: i * thickness,
    to: Math.min(s, (i + 1) * thickness),
  }));
}
