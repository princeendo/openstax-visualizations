export type ShapeId = 'triangle' | 'halfDisk' | 'lobe';
/** x: balance along the width. y: plate turned over, balance along the height. spin: turn it about the y-axis. */
export type View = 'x' | 'y' | 'spin';

export interface Shape {
  label: string;
  tex: string;
  a: number;
  b: number;
  /** Greatest height. */
  top: number;
  strips: number;
  f: (x: number) => number;
  /** How far the fulcrum can travel. Each rail reaches 0, where the moment is the one in the formula. */
  rail: { x: [number, number]; y: [number, number] };
}

export const SHAPES: Record<ShapeId, Shape> = {
  triangle: {
    label: 'Triangle',
    tex: String.raw`f(x) = 2.4 - 0.6x`,
    a: 0,
    b: 4,
    top: 2.4,
    strips: 12,
    f: (x) => Math.max(0, 2.4 - 0.6 * x),
    rail: { x: [0, 2.5], y: [0, 1.6] },
  },
  halfDisk: {
    label: 'Half disk',
    tex: String.raw`f(x) = \sqrt{4 - x^2}`,
    a: -2,
    b: 2,
    top: 2,
    strips: 12,
    f: (x) => Math.sqrt(Math.max(0, 4 - x * x)),
    rail: { x: [-1, 1], y: [0, 1.4] },
  },
  lobe: {
    label: 'Lobe',
    tex: String.raw`f(x) = x^2(2.5 - x)`,
    a: 0,
    b: 2.5,
    top: 125 / 54,
    strips: 10,
    f: (x) => Math.max(0, x * x * (2.5 - x)),
    rail: { x: [0, 2], y: [0, 1.6] },
  },
};

/** Where a strip's weight sits along the beam. A strip that lies along the beam acts at its own middle. */
export const seat = (shape: Shape, view: View, x: number) => (view === 'y' ? shape.f(x) / 2 : x);

/** What the strip at x adds to the moment about p, for each unit of its thickness. */
export const momentRate = (shape: Shape, view: View, p: number, x: number) =>
  (seat(shape, view, x) - p) * shape.f(x);

function integrate(shape: Shape, g: (x: number) => number): number {
  const n = 4000;
  const dx = (shape.b - shape.a) / n;
  let sum = 0;
  for (let i = 0; i < n; i += 1) sum += g(shape.a + (i + 0.5) * dx);
  return sum * dx;
}

export const balancePoint = (shape: Shape, view: View) =>
  integrate(shape, (x) => seat(shape, view, x) * shape.f(x)) / integrate(shape, shape.f);

/** Weight and moment on each side of a fulcrum at p, each strip counted where it acts. Moments are sizes, without a sign. */
export function sides(shape: Shape, view: View, p: number) {
  const left = (x: number) => seat(shape, view, x) < p;
  return {
    leftWeight: integrate(shape, (x) => (left(x) ? shape.f(x) : 0)),
    rightWeight: integrate(shape, (x) => (left(x) ? 0 : shape.f(x))),
    leftMoment: integrate(shape, (x) => Math.max(0, -momentRate(shape, view, p, x))),
    rightMoment: integrate(shape, (x) => Math.max(0, momentRate(shape, view, p, x))),
  };
}

/** Lowest and highest moment rate for any fulcrum on the rail, so the graph's scale never changes. */
export function rateRange(shape: Shape, view: 'x' | 'y'): [number, number] {
  const xs = Array.from({ length: 201 }, (_, i) => shape.a + ((shape.b - shape.a) * i) / 200);
  const [low, high] = shape.rail[view];
  return [
    Math.min(...xs.map((x) => momentRate(shape, view, high, x))),
    Math.max(...xs.map((x) => momentRate(shape, view, low, x))),
  ];
}
