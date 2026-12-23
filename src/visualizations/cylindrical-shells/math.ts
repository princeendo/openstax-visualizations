export type ExampleId = 'dome' | 'arch' | 'moved';

export interface Example {
  id: ExampleId;
  label: string;
  f: (x: number) => number;
  /** Where the level line at height y enters and leaves the region. */
  edges: (y: number) => [number, number];
  xMax: number;
  yMax: number;
  strips: number;
  slabs: number;
  /** The widest solid reaches from center - reach to center + reach. */
  center: number;
  reach: number;
  /** Heights of the two area graphs, with a little room. */
  sheetMax: number;
  slabMax: number;
}

const dome: Example = {
  id: 'dome',
  label: 'y = 4 − x²',
  f: (x) => 4 - x * x,
  edges: (y) => [0, Math.sqrt(4 - y)],
  xMax: 2,
  yMax: 4,
  strips: 10,
  slabs: 10,
  center: 0,
  reach: 2,
  sheetMax: 21,
  slabMax: 4 * Math.PI,
};

export const EXAMPLES: Record<ExampleId, Example> = {
  dome,
  arch: {
    id: 'arch',
    label: 'y = x(3 − x)',
    f: (x) => x * (3 - x),
    edges: (y) => [(3 - Math.sqrt(9 - 4 * y)) / 2, (3 + Math.sqrt(9 - 4 * y)) / 2],
    xMax: 3,
    yMax: 2.25,
    strips: 10,
    slabs: 9,
    center: 0,
    reach: 3,
    sheetMax: 27,
    slabMax: 9 * Math.PI,
  },
  moved: { ...dome, id: 'moved', label: 'Move the axis', center: -1, reach: 3, sheetMax: 41, slabMax: 8 * Math.PI },
};

/** The middle of strip k. */
export const stripX = (ex: Example, k: number) => ((k + 0.5) * ex.xMax) / ex.strips;
export const slabY = (ex: Example, j: number) => ((j + 0.5) * ex.yMax) / ex.slabs;

/** Area of the unrolled wall at x, when the region turns about the line x = axis. */
export const sheetArea = (ex: Example, x: number, axis: number) => 2 * Math.PI * (x - axis) * ex.f(x);

/** Area of the level cut at height y: a disk, or a ring with a hole. */
export function slabArea(ex: Example, y: number, axis: number): number {
  const [inner, outer] = ex.edges(y);
  return Math.PI * ((outer - axis) ** 2 - (inner - axis) ** 2);
}

/** Exact volume divided by π. */
export const volumeOverPi = (ex: Example, axis: number) => (ex.id === 'arch' ? 13.5 : 8 - (32 / 3) * axis);

export interface WallPoint {
  x: number;
  z: number;
  /** Unit vector across the wall. */
  nx: number;
  nz: number;
}

/**
 * The wall seen from above, as `segments + 1` points along the trip of the strip.
 * open = 0: a circle that starts and ends at the strip, at (radius, 0). open = 1: a straight sheet from left to right.
 * The length is 2π·radius for every value of open.
 */
export function wall(radius: number, open: number, segments = 72): WallPoint[] {
  const length = 2 * Math.PI * radius;
  const bend = 2 * Math.PI * (1 - open);
  const turn = ((1 - open) * Math.PI) / 2;
  const points = Array.from({ length: segments + 1 }, (_, i) => {
    const s = i / segments - 0.5;
    const angle = s * bend;
    const bent = bend > 1e-4;
    const x = bent ? (length / bend) * Math.sin(angle) : s * length;
    const z = bent ? (length / bend) * (1 - Math.cos(angle)) : 0;
    return {
      x: x * Math.cos(turn) + z * Math.sin(turn),
      z: z * Math.cos(turn) - x * Math.sin(turn),
      nx: Math.sin(angle - turn),
      nz: -Math.cos(angle - turn),
    };
  });
  const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
  const mx = middle(points.map((p) => p.x));
  const mz = middle(points.map((p) => p.z));
  return points.map((p) => ({ ...p, x: p.x - mx, z: p.z - mz }));
}
