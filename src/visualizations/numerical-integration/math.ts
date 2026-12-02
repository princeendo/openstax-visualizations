import { clamp, type ViewportBounds } from '../shared/plot';

export type NumericalPresetId = 'sine' | 'quartic' | 'cubic' | 'gauss';
export type NumericalRuleMode = 'midpoint' | 'trapezoid' | 'simpson' | 'all';

export interface NumericalPreset {
  id: NumericalPresetId;
  label: string;
  formulaTex: string;
  defaultA: number;
  defaultB: number;
  evaluate: (x: number) => number;
  exactIntegral: (a: number, b: number) => number;
}

export const NI_VIEWPORT: ViewportBounds = {
  xMin: -2.8,
  xMax: 3.6,
  yMin: -0.8,
  yMax: 6.0,
};

export const NI_RULE_MODES: Array<{ id: NumericalRuleMode; label: string }> = [
  { id: 'midpoint', label: 'Midpoint' },
  { id: 'trapezoid', label: 'Trapezoid' },
  { id: 'simpson', label: 'Simpson' },
  { id: 'all', label: 'All Compare' },
];

// 8-point Gauss-Legendre nodes and weights on [-1, 1] for machine-precision Gaussian integral
const GL8_NODES = [
  -0.9602898564975363,
  -0.7966664774136267,
  -0.525532409916329,
  -0.1834346424956498,
  0.1834346424956498,
  0.525532409916329,
  0.7966664774136267,
  0.9602898564975363,
];

const GL8_WEIGHTS = [
  0.1012285362903763,
  0.2223810344533745,
  0.3137066458778873,
  0.362683783378362,
  0.362683783378362,
  0.3137066458778873,
  0.2223810344533745,
  0.1012285362903763,
];

function compositeGaussLegendre(fn: (x: number) => number, a: number, b: number, panels = 8): number {
  if (Math.abs(b - a) < 1e-14) return 0;
  const h = (b - a) / panels;
  let total = 0;
  for (let p = 0; p < panels; p += 1) {
    const x0 = a + p * h;
    const x1 = x0 + h;
    const mid = 0.5 * (x0 + x1);
    const half = 0.5 * h;
    let panelSum = 0;
    for (let k = 0; k < GL8_NODES.length; k += 1) {
      panelSum += GL8_WEIGHTS[k] * fn(mid + half * GL8_NODES[k]);
    }
    total += half * panelSum;
  }
  return total;
}

export const NI_PRESETS: NumericalPreset[] = [
  {
    id: 'sine',
    label: '1.6sin(x) + 1.8',
    formulaTex: String.raw`1.6\sin(x) + 1.8`,
    defaultA: 0,
    defaultB: 3.2,
    evaluate: (x: number) => 1.6 * Math.sin(x) + 1.8,
    exactIntegral: (a: number, b: number) =>
      (-1.6 * Math.cos(b) + 1.8 * b) - (-1.6 * Math.cos(a) + 1.8 * a),
  },
  {
    id: 'quartic',
    label: '0.2x⁴ − 0.8x² + 2.2',
    formulaTex: String.raw`0.2x^4 - 0.8x^2 + 2.2`,
    defaultA: -2.0,
    defaultB: 2.0,
    evaluate: (x: number) => 0.2 * Math.pow(x, 4) - 0.8 * x * x + 2.2,
    exactIntegral: (a: number, b: number) => {
      const F = (x: number) =>
        0.04 * Math.pow(x, 5) - (0.8 / 3) * Math.pow(x, 3) + 2.2 * x;
      return F(b) - F(a);
    },
  },
  {
    id: 'cubic',
    label: '0.35x³ − 0.8x + 2',
    formulaTex: String.raw`0.35x^3 - 0.8x + 2.0`,
    defaultA: -1.5,
    defaultB: 2.5,
    evaluate: (x: number) => 0.35 * Math.pow(x, 3) - 0.8 * x + 2.0,
    exactIntegral: (a: number, b: number) => {
      const F = (x: number) => 0.0875 * Math.pow(x, 4) - 0.4 * x * x + 2.0 * x;
      return F(b) - F(a);
    },
  },
  {
    id: 'gauss',
    label: '2.4 e^(−0.5x²)',
    formulaTex: String.raw`2.4 e^{-0.5x^2}`,
    defaultA: -2.0,
    defaultB: 2.0,
    evaluate: (x: number) => 2.4 * Math.exp(-0.5 * x * x),
    exactIntegral: (a: number, b: number) =>
      compositeGaussLegendre((x) => 2.4 * Math.exp(-0.5 * x * x), a, b, 10),
  },
];

export function getNumericalPreset(id: NumericalPresetId): NumericalPreset {
  return NI_PRESETS.find((p) => p.id === id) ?? NI_PRESETS[0];
}

export interface MidpointSlice {
  x0: number;
  x1: number;
  midX: number;
  midY: number;
}

export interface TrapezoidSlice {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface SimpsonPanel {
  x0: number;
  x1: number;
  x2: number;
  y0: number;
  y1: number;
  y2: number;
  controlY: number;
}

export interface NumericalSummary {
  n: number;
  dx: number;
  exact: number;
  midpoint: number;
  trapezoid: number;
  simpson: number;
  midpointSignedErr: number;
  trapezoidSignedErr: number;
  simpsonSignedErr: number;
  midpointAbsErr: number;
  trapezoidAbsErr: number;
  simpsonAbsErr: number;
  midpointSlices: MidpointSlice[];
  trapezoidSlices: TrapezoidSlice[];
  simpsonPanels: SimpsonPanel[];
}

export function normalizeEvenN(n: number, min = 2, max = 24): number {
  const rounded = Math.round(n / 2) * 2;
  return clamp(rounded, min, max);
}

export function evaluateQuadraticBezierPanel(
  x0: number,
  x2: number,
  y0: number,
  y1: number,
  y2: number,
  x: number,
): number {
  const u = (x - x0) / (x2 - x0);
  const controlY = 2 * y1 - 0.5 * (y0 + y2);
  return (1 - u) * (1 - u) * y0 + 2 * u * (1 - u) * controlY + u * u * y2;
}

export function computeNumericalSummary(
  presetId: NumericalPresetId,
  rawA: number,
  rawB: number,
  rawN: number,
): NumericalSummary {
  const preset = getNumericalPreset(presetId);
  const a = Math.min(rawA, rawB);
  const b = Math.max(rawA, rawB);
  const n = normalizeEvenN(rawN, 2, 48);
  const dx = (b - a) / n;
  const exact = preset.exactIntegral(a, b);

  const midpointSlices: MidpointSlice[] = [];
  const trapezoidSlices: TrapezoidSlice[] = [];
  const simpsonPanels: SimpsonPanel[] = [];

  let midpointSum = 0;
  let trapezoidSum = 0;

  const nodeY: number[] = [];
  for (let i = 0; i <= n; i += 1) {
    nodeY.push(preset.evaluate(a + i * dx));
  }

  for (let i = 0; i < n; i += 1) {
    const x0 = a + i * dx;
    const x1 = x0 + dx;
    const midX = 0.5 * (x0 + x1);
    const midY = preset.evaluate(midX);
    midpointSlices.push({ x0, x1, midX, midY });
    midpointSum += midY * dx;

    const y0 = nodeY[i];
    const y1 = nodeY[i + 1];
    trapezoidSlices.push({ x0, x1, y0, y1 });
    trapezoidSum += 0.5 * (y0 + y1) * dx;
  }

  let simpsonSum = 0;
  for (let i = 0; i < n; i += 2) {
    const x0 = a + i * dx;
    const x1 = a + (i + 1) * dx;
    const x2 = a + (i + 2) * dx;
    const y0 = nodeY[i];
    const y1 = nodeY[i + 1];
    const y2 = nodeY[i + 2];
    const controlY = 2 * y1 - 0.5 * (y0 + y2);
    simpsonPanels.push({ x0, x1, x2, y0, y1, y2, controlY });
    simpsonSum += (dx / 3) * (y0 + 4 * y1 + y2);
  }

  const midpointSignedErr = midpointSum - exact;
  const trapezoidSignedErr = trapezoidSum - exact;
  const simpsonSignedErr = simpsonSum - exact;

  return {
    n,
    dx,
    exact,
    midpoint: midpointSum,
    trapezoid: trapezoidSum,
    simpson: simpsonSum,
    midpointSignedErr,
    trapezoidSignedErr,
    simpsonSignedErr,
    midpointAbsErr: Math.abs(midpointSignedErr),
    trapezoidAbsErr: Math.abs(trapezoidSignedErr),
    simpsonAbsErr: Math.abs(simpsonSignedErr),
    midpointSlices,
    trapezoidSlices,
    simpsonPanels,
  };
}

export function sampleNumericalCurve(
  presetId: NumericalPresetId,
  xMin = NI_VIEWPORT.xMin,
  xMax = NI_VIEWPORT.xMax,
  steps = 220,
): Array<{ x: number; y: number }> {
  const preset = getNumericalPreset(presetId);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + (i / steps) * (xMax - xMin);
    pts.push({ x, y: preset.evaluate(x) });
  }
  return pts;
}
