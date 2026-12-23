export const LADDER = 5;
/** The model asks for an unlimited speed at x = 5, so the foot stops before it. */
export const FOOT_MAX = 4.8;

export const TANK_DEPTH = 5;
export const TANK_RADIUS = 2;

/** Height of the ladder's top when its foot is x from the wall. */
export const topAt = (x: number) => Math.sqrt(Math.max(0, LADDER * LADDER - x * x));

/** dy/dt of the top, from x·dx/dt + y·dy/dt = 0. */
export const topRate = (x: number, footRate: number) => (-x / topAt(x)) * footRate;

export const surfaceArea = (depth: number) => Math.PI * ((TANK_RADIUS / TANK_DEPTH) * depth) ** 2;

export const volumeAt = (depth: number) => (surfaceArea(depth) * depth) / 3;

export const depthOf = (volume: number) =>
  Math.cbrt((3 * Math.max(0, volume)) / Math.PI) * Math.cbrt((TANK_DEPTH / TANK_RADIUS) ** 2);

/** dh/dt, from dV/dt = (surface area)·dh/dt. Unlimited at the tip. */
export const depthRate = (depth: number, inflow: number) => inflow / surfaceArea(depth);

/** The area and dh/dt as printed. The rate uses the printed area, so a student's division gives the printed answer. */
export function surfaceReading(depth: number, inflow: number) {
  const area = Number(surfaceArea(depth).toPrecision(4));
  return { area, rate: Number((inflow / area).toPrecision(3)) };
}

/** Heights at equal time steps from 0 up to and including `time`. */
export function marksUpTo(time: number, step: number, heightAt: (t: number) => number): number[] {
  if (!Number.isFinite(time)) return [];
  return Array.from({ length: Math.floor(time / step + 1e-6) + 1 }, (_, i) => heightAt(i * step));
}
