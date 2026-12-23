export type CurveId = 'line' | 'square' | 'bell';

export interface Curve {
  id: CurveId;
  tex: string;
  label: string;
  f: (t: number) => number;
  /** One antiderivative of f. */
  base: (t: number) => number;
  /** The same antiderivative as a formula, when ordinary functions have one. */
  baseTex: string | null;
  /** Where x can go. */
  domain: [number, number];
  /** Where the start a can go, and where it is at first. */
  starts: [number, number];
  start: number;
  /** Heights shown on the graph of A, and on the graph of f. */
  heights: [number, number];
  values: [number, number];
}

const bell = (t: number) => Math.exp(-t * t);

/** Simpson's rule from 0. */
function integrate(f: (t: number) => number, to: number, n = 40): number {
  const h = to / n;
  let sum = f(0) + f(to);
  for (let i = 1; i < n; i += 1) sum += (i % 2 ? 4 : 2) * f(i * h);
  return (sum * h) / 3;
}

export const CURVES: Record<CurveId, Curve> = {
  line: {
    id: 'line',
    tex: 't - 1',
    label: 't − 1',
    f: (t) => t - 1,
    base: (t) => (t * t) / 2 - t,
    baseTex: String.raw`\tfrac{1}{2}x^2 - x`,
    domain: [-1, 3],
    starts: [0, 2],
    start: 0,
    heights: [-1, 4],
    values: [-2.4, 2],
  },
  square: {
    id: 'square',
    tex: String.raw`\tfrac{1}{2}t^2`,
    label: 't²/2',
    f: (t) => (t * t) / 2,
    base: (t) => (t * t * t) / 6,
    baseTex: String.raw`\tfrac{1}{6}x^3`,
    domain: [-2, 1.5],
    starts: [-2, 0],
    start: -2,
    heights: [-2, 3],
    values: [-0.4, 2],
  },
  bell: {
    id: 'bell',
    tex: 'e^{-t^2}',
    label: 'e^(−t²)',
    f: bell,
    base: (t) => integrate(bell, t),
    baseTex: null,
    domain: [-2, 2],
    starts: [-2, 0],
    start: -2,
    heights: [-1, 2.5],
    values: [-0.3, 1],
  },
};

/** A(x): the signed area under f from a to x. */
export const total = ({ base }: Curve, a: number, x: number) => base(x) - base(a);

/**
 * base(t) as it is printed beside a subtraction: to three decimals, which is exact for t − 1 in steps of 0.1.
 * Rounded before C is added, so the printed area is the printed difference and stays when F moves.
 */
export const printed = ({ base }: Curve, t: number) => Math.round(base(t) * 1000) / 1000;

/**
 * The strip from x to x + dx, stretched sideways to `width` with its heights unchanged.
 * Its signed area is also the rise of the step of A, enlarged until its run is `width`.
 */
export function stretch(curve: Curve, x: number, dx: number, share: number) {
  const width = dx + (1 - dx) * share;
  return { width, rise: (total(curve, x, x + dx) * width) / dx };
}

/** How far a curve whose heights run over base(domain) + offset can move and stay in the picture. */
export function liftRange({ base, domain, heights }: Curve, offset: number): [number, number] {
  const samples = Array.from({ length: 41 }, (_, i) => base(domain[0] + ((domain[1] - domain[0]) * i) / 40));
  // Rounded outward to 0.1, so every lift that joins A to F can be reached in steps of 0.1.
  return [
    Math.floor((heights[0] - Math.min(...samples) - offset) * 10 + 1e-6) / 10,
    Math.ceil((heights[1] - Math.max(...samples) - offset) * 10 - 1e-6) / 10,
  ];
}

/** A lift chosen in steps of 0.1 clicks onto `target` from the one step nearest to it. */
export const joins = (lift: number, target: number) => lift - target > -0.05 + 1e-9 && lift - target <= 0.05 + 1e-9;
