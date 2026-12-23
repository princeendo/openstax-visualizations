export type ChainId = 'sin-double' | 'sin-square' | 'cubic';

export interface Chain {
  id: ChainId;
  label: string;
  g: (x: number) => number;
  gPrime: (x: number) => number;
  f: (u: number) => number;
  fPrime: (u: number) => number;
  gText: string;
  fText: string;
  gPrimeTex: string;
  fPrimeTex: string;
  /** Where x can go. The whole step, its images and the tangent then stay inside the window. */
  xMin: number;
  xMax: number;
  /** The value at the bottom of the three rulers when they are not enlarged. */
  low: number;
}

/** Height of the window, in units. The same for all three rulers. */
export const SPAN = 7.2;
export const DX_MIN = 0.01;
export const DX_MAX = 0.25;

export const CHAINS: Record<ChainId, Chain> = {
  'sin-double': {
    id: 'sin-double',
    label: 'sin(2x)',
    g: (x) => 2 * x,
    gPrime: () => 2,
    f: Math.sin,
    fPrime: Math.cos,
    gText: '2x',
    fText: 'sin u',
    gPrimeTex: '2',
    fPrimeTex: String.raw`\cos u`,
    xMin: -1.5,
    xMax: 1.5,
    low: -3.6,
  },
  'sin-square': {
    id: 'sin-square',
    label: 'sin(x²)',
    g: (x) => x * x,
    gPrime: (x) => 2 * x,
    f: Math.sin,
    fPrime: Math.cos,
    gText: 'x²',
    fText: 'sin u',
    gPrimeTex: '2x',
    fPrimeTex: String.raw`\cos u`,
    xMin: -1.65,
    xMax: 1.65,
    low: -2.8,
  },
  cubic: {
    id: 'cubic',
    label: '(2x − 1)³/4',
    g: (x) => 2 * x - 1,
    gPrime: () => 2,
    f: (u) => (u * u * u) / 4,
    fPrime: (u) => (3 * u * u) / 4,
    gText: '2x − 1',
    fText: 'u³/4',
    gPrimeTex: '2',
    fPrimeTex: String.raw`\tfrac34u^2`,
    xMin: -0.2,
    xMax: 1.1,
    low: -3.6,
  },
};

export interface Step {
  u: number;
  y: number;
  du: number;
  dy: number;
  /** Exact stretches at the point. */
  inner: number;
  outer: number;
  slope: number;
  /** Stretches of this finite step. The outer one is NaN when the step in u is 0. */
  innerRatio: number;
  outerRatio: number;
  ratio: number;
}

export function takeStep(chain: Chain, x: number, dx: number): Step {
  const u = chain.g(x);
  const y = chain.f(u);
  const uEnd = chain.g(x + dx);
  const du = uEnd - u;
  const dy = chain.f(uEnd) - y;
  const inner = chain.gPrime(x);
  const outer = chain.fPrime(u);
  return {
    u, y, du, dy, inner, outer,
    slope: outer * inner,
    innerRatio: du / dx,
    outerRatio: Math.abs(du) < 1e-9 ? NaN : dy / du,
    ratio: dy / dx,
  };
}

/**
 * The most that the u and y rulers can be enlarged while a step du placed at x on the u ruler, and its image, stay in view.
 * Steps of 0.05 between 0 (true size) and 1 (Δx looks 1 unit long).
 */
export function maxLens(chain: Chain, x: number, dx: number): number {
  const { u, y, du } = takeStep(chain, x, dx);
  const inView = (value: number, center: number, lens: number) => {
    const height = (center - chain.low) * (1 - lens) + (SPAN / 2) * lens + (value - center) * Math.pow(1 / dx, lens);
    return height >= 0.1 && height <= SPAN - 0.1;
  };
  let n = 0;
  while (n < 20 && [x, x + du].every((v) => inView(v, u, (n + 1) / 20) && inView(chain.f(v), y, (n + 1) / 20))) n++;
  return n / 20;
}
