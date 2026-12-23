export type CurveId = 'cubic' | 'quartic' | 'corner';

export interface Curve {
  id: CurveId;
  label: string;
  tex: string;
  slopeTex: string;
  f: (x: number) => number;
  /** null where the curve has no single slope. */
  slope: (x: number) => number | null;
  /** P travels from -reach to reach. */
  reach: number;
  /** Inputs where the slope is 0 or missing. P snaps to them, because steps of 0.02 miss most of them. */
  stops: number[];
  /** The heights that each graph shows. The top one has room for the slope bar at every lift. */
  heights: [number, number];
  slopes: [number, number];
  /** 'height' markers predict f′ at a fixed x. 'place' markers predict the x where f′ turns around. */
  markerKind: 'height' | 'place';
  markers: Array<{ x: number; start: number; truth: number }>;
}

/** How far the whole curve can be moved down and up. */
export const LIFT: [number, number] = [-0.5, 1];
export const LEVEL = Math.sqrt(1.6);

// Markers start at the usual mistake: the height of f, or a place where f turns around.
// On |x| at x = 1 the height happens to equal the slope.
export const CURVES: Record<CurveId, Curve> = {
  cubic: {
    id: 'cubic',
    label: 'Cubic',
    tex: '0.25x^3 - 1.2x + 0.5',
    slopeTex: '0.75x^2 - 1.2',
    f: (x) => 0.25 * x ** 3 - 1.2 * x + 0.5,
    slope: (x) => 0.75 * x * x - 1.2,
    reach: 2,
    stops: [-LEVEL, LEVEL],
    heights: [-1.75, 3.8],
    slopes: [-1.6, 2.1],
    markerKind: 'height',
    markers: [
      { x: -LEVEL, start: 1.5, truth: 0 },
      { x: 0, start: 0.5, truth: -1.2 },
      { x: 2, start: 0.1, truth: 1.8 },
    ],
  },
  quartic: {
    id: 'quartic',
    label: 'Quartic',
    tex: '0.15x^4 - 0.9x^2 + 1',
    slopeTex: '0.6x^3 - 1.8x',
    f: (x) => 0.15 * x ** 4 - 0.9 * x * x + 1,
    slope: (x) => 0.6 * x ** 3 - 1.8 * x,
    // Short of x = 2, where the slope is 1.2 again, so x = -1 and x = 1 are the steepest points drawn.
    reach: 1.96,
    stops: [-Math.sqrt(3), 0, Math.sqrt(3)],
    heights: [-1.9, 2.85],
    slopes: [-1.75, 1.75],
    markerKind: 'place',
    markers: [
      { x: -1, start: -1.75, truth: -1 },
      { x: 1, start: 1.75, truth: 1 },
    ],
  },
  corner: {
    id: 'corner',
    label: '|x|',
    tex: '|x|',
    slopeTex: String.raw`\begin{cases} -1 & x<0 \\ 1 & x>0 \end{cases}`,
    f: Math.abs,
    slope: (x) => (x === 0 ? null : Math.sign(x)),
    reach: 2,
    stops: [0],
    heights: [-1.6, 4.1],
    slopes: [-1.6, 1.6],
    markerKind: 'height',
    markers: [
      { x: -1, start: 1, truth: -1 },
      { x: 1, start: 1, truth: 1 },
    ],
  },
};

/** The stop within the given distance of x, or else x on the 0.02 grid. */
export const snap = (curve: Curve, x: number, within: number) =>
  curve.stops.find((stop) => Math.abs(x - stop) <= within) ?? Math.round(x * 50) / 50;

export const isHit = (curve: Curve, index: number, guess: number) =>
  Math.abs(guess - curve.markers[index].truth) <= (curve.markerKind === 'height' ? 0.25 : 0.15) + 1e-9;
