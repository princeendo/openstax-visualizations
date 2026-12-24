export type IntegrandId = 'sin2' | 'product' | 'sin3';

export interface Integrand {
  id: IntegrandId;
  label: string;
  f: (x: number) => number;
  /** The area under f from 0 to x. */
  area: (x: number) => number;
  /** What is left of f after one factor sin x is taken out, written in u = cos x. */
  left: (u: number) => number;
  /** f = middle − middle · cos(turns · x). An odd power has no such line. */
  wave?: { middle: number; turns: number };
}

export const INTEGRANDS: Record<IntegrandId, Integrand> = {
  sin2: {
    id: 'sin2',
    label: 'sin²x',
    f: (x) => Math.sin(x) ** 2,
    area: (x) => x / 2 - Math.sin(2 * x) / 4,
    left: (u) => Math.sqrt(Math.max(0, 1 - u * u)),
    wave: { middle: 1 / 2, turns: 2 },
  },
  product: {
    id: 'product',
    label: 'sin²x · cos²x',
    f: (x) => (Math.sin(x) * Math.cos(x)) ** 2,
    area: (x) => x / 8 - Math.sin(4 * x) / 32,
    left: (u) => u * u * Math.sqrt(Math.max(0, 1 - u * u)),
    wave: { middle: 1 / 8, turns: 4 },
  },
  sin3: {
    id: 'sin3',
    label: 'sin³x',
    f: (x) => Math.sin(x) ** 3,
    area: (x) => 2 / 3 - Math.cos(x) + Math.cos(x) ** 3 / 3,
    left: (u) => 1 - u * u,
  },
};

export const STRIPS = 12;
export const DX = Math.PI / STRIPS;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The strip that contains x. */
export const stripAt = (x: number) => Math.min(STRIPS - 1, Math.floor(x / DX + 1e-9));

/**
 * Strip k on its way from the x-axis (t = 0) to the u-axis, u = cos x (t = 1).
 * Its new width is the level shadow of its piece of the rim. Its area never changes, so its height is the average of what is left.
 */
export function carryStrip(fn: Integrand, k: number, t: number): { x: number; u: number; w: number; h: number } {
  const [x0, x1] = [k * DX, (k + 1) * DX];
  const w = mix(DX, Math.cos(x0) - Math.cos(x1), t);
  return { x: x0, u: Math.cos(x1), w, h: (fn.area(x1) - fn.area(x0)) / w };
}

export interface Flap {
  /** Where the wave crosses its middle line. The flap turns about this point. */
  pivot: number;
  from: number;
  to: number;
  /** 1: turns clockwise. −1: counterclockwise. */
  way: 1 | -1;
}

/** Half crests of the wave on [0, π]. A half turn about its pivot puts each one into the trough beside it. */
export function flaps({ turns }: { turns: number }): Flap[] {
  const quarter = Math.PI / 2 / turns;
  return Array.from({ length: turns }, (_, j) => {
    const pivot = (2 * j + 1) * quarter;
    return j % 2 ? { pivot, from: pivot - quarter, to: pivot, way: 1 } : { pivot, from: pivot, to: pivot + quarter, way: -1 };
  });
}
