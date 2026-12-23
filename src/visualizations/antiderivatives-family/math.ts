export type CurveId = 'line' | 'cosine' | 'quadratic' | 'exponential';

export interface Point {
  x: number;
  y: number;
}

export interface Curve {
  id: CurveId;
  label: string;
  tex: string;
  baseTex: string;
  f: (x: number) => number;
  /** The antiderivative with C = 0. */
  base: (x: number) => number;
  /** Both graphs run from -reach to reach. */
  reach: number;
  /** Visible heights of F and of f. */
  heights: [number, number];
  slopes: [number, number];
  pin: Point;
}

export const CURVES: Record<CurveId, Curve> = {
  line: {
    id: 'line',
    label: 'x',
    tex: 'x',
    baseTex: String.raw`\tfrac12x^2`,
    f: (x) => x,
    base: (x) => x ** 2 / 2,
    reach: 2,
    heights: [-2, 3],
    slopes: [-2, 2],
    pin: { x: -2, y: 1.5 },
  },
  cosine: {
    id: 'cosine',
    label: 'cos x',
    tex: String.raw`\cos x`,
    baseTex: String.raw`\sin x`,
    f: Math.cos,
    base: Math.sin,
    reach: 3,
    heights: [-2, 3],
    slopes: [-1.3, 1.3],
    pin: { x: -3, y: 0.5 },
  },
  quadratic: {
    id: 'quadratic',
    label: '0.75x² − 1',
    tex: '0.75x^2-1',
    baseTex: '0.25x^3-x',
    f: (x) => 0.75 * x ** 2 - 1,
    base: (x) => 0.25 * x ** 3 - x,
    reach: 2,
    heights: [-2, 3],
    slopes: [-1.3, 2],
    pin: { x: 0, y: -1 },
  },
  exponential: {
    id: 'exponential',
    label: '0.7e^(0.5x)',
    tex: '0.7e^{0.5x}',
    baseTex: '1.4e^{0.5x}',
    f: (x) => 0.7 * Math.exp(x / 2),
    base: (x) => 1.4 * Math.exp(x / 2),
    reach: 2,
    heights: [-1, 5],
    slopes: [-0.4, 2],
    pin: { x: 0, y: 1 },
  },
};

/** The one C that sends base + C through the pin. */
export const constantFor = (curve: Curve, pin: Point): number => pin.y - curve.base(pin.x);

/** Heights a point can have, in tenths, if it starts at `from` on the base curve and the lifted curve stays in the picture. */
export function liftRange({ base, reach, heights }: Curve, from: number): [number, number] {
  const values = Array.from({ length: 121 }, (_, i) => base((reach * (i - 60)) / 60));
  const low = from + heights[0] - Math.min(...values);
  const high = from + heights[1] - Math.max(...values);
  return [Math.ceil(low * 10 - 1e-6) / 10, Math.floor(high * 10 + 1e-6) / 10];
}

/** Height at x of the straight path through points. x is inside the path. */
export function heightAt(points: Point[], x: number): number {
  const i = Math.max(1, points.findIndex((p) => p.x >= x));
  const [from, to] = [points[i - 1], points[i]];
  return from.y + ((to.y - from.y) * (x - from.x)) / (to.x - from.x);
}

/**
 * Straight steps of width dx away from the pin, both ways. Each step keeps the slope at its start.
 * A walk ends where the steps would leave the picture. points[zero] is the pin.
 */
export function trail(curve: Curve, pin: Point, dx: number): { points: Point[]; zero: number } {
  const inside = (y: number) => y >= curve.heights[0] && y <= curve.heights[1];
  const walk = (run: number) => {
    const points: Point[] = [];
    let { x, y } = pin;
    for (;;) {
      y += curve.f(x) * run;
      x = pin.x + (points.length + 1) * run;
      if (Math.abs(x) > curve.reach + 1e-9 || !inside(y)) return points;
      points.push({ x, y });
    }
  };
  const left = walk(-dx);
  return { points: [...left.reverse(), pin, ...walk(dx)], zero: left.length };
}
