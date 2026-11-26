export type ChainPresetId = 'sin-square' | 'double-linear-pow' | 'exp-trig';

export interface ChainPreset {
  id: ChainPresetId;
  label: string;
  gTex: string;
  fTex: string;
  composedTex: string;
  xDragMin: number;
  xDragMax: number;
  xDomain: [number, number];
  uDomain: [number, number];
  yDomain: [number, number];
  g: (x: number) => number;
  gPrime: (x: number) => number;
  f: (u: number) => number;
  fPrime: (u: number) => number;
}

export interface ChainEvaluation {
  presetId: ChainPresetId;
  x: number;
  dx: number;
  x2: number;
  u1: number;
  u2: number;
  du: number;
  y1: number;
  y2: number;
  dy: number;
  innerDeriv: number;
  outerDeriv: number;
  totalDeriv: number;
  innerSecant: number;
  outerSecant: number | null;
  totalSecant: number;
}

export const CHAIN_PRESETS: ChainPreset[] = [
  {
    id: 'sin-square',
    label: 'sin(x²)',
    gTex: String.raw`u = g(x) = x^2`,
    fTex: String.raw`y = f(u) = \sin(u)`,
    composedTex: String.raw`y = \sin(x^2)`,
    xDragMin: -2.0,
    xDragMax: 2.0,
    xDomain: [-2.4, 2.6],
    uDomain: [-0.5, 6.0],
    yDomain: [-1.3, 1.3],
    g: (x) => x * x,
    gPrime: (x) => 2 * x,
    f: (u) => Math.sin(u),
    fPrime: (u) => Math.cos(u),
  },
  {
    id: 'double-linear-pow',
    label: '(2x − 1)³ / 4',
    gTex: String.raw`u = g(x) = 2x - 1`,
    fTex: String.raw`y = f(u) = \tfrac{1}{4}u^3`,
    composedTex: String.raw`y = \tfrac{1}{4}(2x-1)^3`,
    xDragMin: -0.6,
    xDragMax: 1.5,
    xDomain: [-0.8, 2.0],
    uDomain: [-2.6, 3.2],
    yDomain: [-3.2, 6.0],
    g: (x) => 2 * x - 1,
    gPrime: () => 2,
    f: (u) => 0.25 * u * u * u,
    fPrime: (u) => 0.75 * u * u,
  },
  {
    id: 'exp-trig',
    label: 'e^(cos x)',
    gTex: String.raw`u = g(x) = \cos(x)`,
    fTex: String.raw`y = f(u) = e^u`,
    composedTex: String.raw`y = e^{\cos x}`,
    xDragMin: -2.8,
    xDragMax: 2.8,
    xDomain: [-3.2, 3.4],
    uDomain: [-1.3, 1.3],
    yDomain: [0, 3.1],
    g: (x) => Math.cos(x),
    gPrime: (x) => -Math.sin(x),
    f: (u) => Math.exp(u),
    fPrime: (u) => Math.exp(u),
  },
];

export function getChainPreset(id: ChainPresetId): ChainPreset {
  return CHAIN_PRESETS.find((p) => p.id === id) ?? CHAIN_PRESETS[0];
}

export function evaluateChain(
  presetId: ChainPresetId,
  x: number,
  dx: number,
): ChainEvaluation {
  const preset = getChainPreset(presetId);
  const safeDx = Math.max(1e-6, dx);
  const x2 = x + safeDx;

  const u1 = preset.g(x);
  const u2 = preset.g(x2);
  const du = u2 - u1;

  const y1 = preset.f(u1);
  const y2 = preset.f(u2);
  const dy = y2 - y1;

  const innerDeriv = preset.gPrime(x);
  const outerDeriv = preset.fPrime(u1);
  const totalDeriv = outerDeriv * innerDeriv;

  const innerSecant = du / safeDx;
  const outerSecant = Math.abs(du) > 1e-10 ? dy / du : null;
  const totalSecant = dy / safeDx;

  return {
    presetId,
    x,
    dx: safeDx,
    x2,
    u1,
    u2,
    du,
    y1,
    y2,
    dy,
    innerDeriv,
    outerDeriv,
    totalDeriv,
    innerSecant,
    outerSecant,
    totalSecant,
  };
}

export function sampleComposedCurve(
  presetId: ChainPresetId,
  xMin: number,
  xMax: number,
  steps = 160,
): Array<{ x: number; y: number }> {
  const preset = getChainPreset(presetId);
  const count = Math.max(16, steps);
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= count; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / count;
    points.push({ x, y: preset.f(preset.g(x)) });
  }
  return points;
}

export function mapToLine(
  value: number,
  domain: [number, number],
  lineLeft: number,
  lineRight: number,
): number {
  const span = Math.max(1e-9, domain[1] - domain[0]);
  const frac = (value - domain[0]) / span;
  return lineLeft + frac * (lineRight - lineLeft);
}

export function lineToDomain(
  screenX: number,
  domain: [number, number],
  lineLeft: number,
  lineRight: number,
): number {
  const width = Math.max(1e-9, lineRight - lineLeft);
  const frac = (screenX - lineLeft) / width;
  return domain[0] + frac * (domain[1] - domain[0]);
}
