import { clamp, type ViewportBounds } from '../shared/plot';

export type StrategyGroupId = 'rational-trio' | 'exponential-pair';

export type IntegrandId =
  | 'arctan'
  | 'usub-rat'
  | 'pfd-rat'
  | 'usub-exp'
  | 'parts-exp';

export interface StrategyIntegrand {
  id: IntegrandId;
  group: StrategyGroupId;
  label: string;
  formulaTex: string;
  strategyName: string;
  clueTitle: string;
  clueDetail: string;
  antiderivativeTex: string;
  lowerBound: number;
  bMin: number;
  bMax: number;
  defaultB: number;
  poles: number[];
  evaluate: (x: number) => number | null;
  antiderivative: (x: number) => number | null;
}

export const IS_VIEWPORT: ViewportBounds = {
  xMin: -3.2,
  xMax: 3.2,
  yMin: -2.5,
  yMax: 2.5,
};

export const STRATEGY_GROUPS: Array<{ id: StrategyGroupId; label: string }> = [
  { id: 'rational-trio', label: 'Rational Trio' },
  { id: 'exponential-pair', label: 'Exponential Pair' },
];

export const STRATEGY_INTEGRANDS: StrategyIntegrand[] = [
  {
    id: 'arctan',
    group: 'rational-trio',
    label: '1 / (x² + 1)',
    formulaTex: String.raw`\frac{1}{x^2 + 1}`,
    strategyName: 'Inverse Trig (arctan)',
    clueTitle: 'No x in numerator + irreducible x² + 1',
    clueDetail:
      'Without an x factor in the numerator, u = x² + 1 leaves du = 2x dx unmatched—so recognize the derivative of arctan(x).',
    antiderivativeTex: String.raw`\arctan(x) + C`,
    lowerBound: 0,
    bMin: -2.8,
    bMax: 3.0,
    defaultB: 2.0,
    poles: [],
    evaluate: (x: number) => 1 / (x * x + 1),
    antiderivative: (x: number) => Math.atan(x),
  },
  {
    id: 'usub-rat',
    group: 'rational-trio',
    label: 'x / (x² + 1)',
    formulaTex: String.raw`\frac{x}{x^2 + 1}`,
    strategyName: 'u-Substitution',
    clueTitle: 'Numerator x matches d/dx(x² + 1) = 2x',
    clueDetail:
      'One extra factor of x turns an arctan integral into a clean u-substitution u = x² + 1, du = 2x dx, yielding ½ ln(x² + 1).',
    antiderivativeTex: String.raw`\tfrac{1}{2}\ln(x^2 + 1) + C`,
    lowerBound: 0,
    bMin: -2.8,
    bMax: 3.0,
    defaultB: 2.0,
    poles: [],
    evaluate: (x: number) => x / (x * x + 1),
    antiderivative: (x: number) => 0.5 * Math.log(x * x + 1),
  },
  {
    id: 'pfd-rat',
    group: 'rational-trio',
    label: '1 / (x² − 1)',
    formulaTex: String.raw`\frac{1}{x^2 - 1}`,
    strategyName: 'Partial Fractions',
    clueTitle: 'Minus sign factors into (x − 1)(x + 1)',
    clueDetail:
      'Flipping +1 to −1 creates real poles at x = ±1, splitting the integrand into ½/(x − 1) − ½/(x + 1).',
    antiderivativeTex: String.raw`\tfrac{1}{2}\ln\left|\frac{x - 1}{x + 1}\right| + C`,
    lowerBound: 1.3,
    bMin: 1.15,
    bMax: 3.0,
    defaultB: 2.4,
    poles: [-1, 1],
    evaluate: (x: number) => {
      const d = x * x - 1;
      if (Math.abs(d) < 1e-6) return null;
      return 1 / d;
    },
    antiderivative: (x: number) => {
      if (Math.abs(x - 1) < 1e-6 || Math.abs(x + 1) < 1e-6) return null;
      return 0.5 * Math.log(Math.abs((x - 1) / (x + 1)));
    },
  },
  {
    id: 'usub-exp',
    group: 'exponential-pair',
    label: 'x e^(−x²)',
    formulaTex: String.raw`x e^{-x^2}`,
    strategyName: 'u-Substitution',
    clueTitle: 'Outside x matches d/dx(−x²) = −2x',
    clueDetail:
      'Because the exponent is −x², its derivative −2x absorbs the outside x factor. The Gaussian tail e^(−x²) collapses rapidly!',
    antiderivativeTex: String.raw`-\tfrac{1}{2}e^{-x^2} + C`,
    lowerBound: 0,
    bMin: -2.8,
    bMax: 3.0,
    defaultB: 2.2,
    poles: [],
    evaluate: (x: number) => x * Math.exp(-x * x),
    antiderivative: (x: number) => -0.5 * Math.exp(-x * x),
  },
  {
    id: 'parts-exp',
    group: 'exponential-pair',
    label: 'x e^(−x)',
    formulaTex: String.raw`x e^{-x}`,
    strategyName: 'Integration by Parts',
    clueTitle: 'Linear exponent −x has constant derivative −1',
    clueDetail:
      'Without x² in the exponent, u-sub cannot absorb the front x—so differentiate u = x away via Parts: −(x + 1)e^(−x).',
    antiderivativeTex: String.raw`-(x + 1)e^{-x} + C`,
    lowerBound: 0,
    bMin: -2.8,
    bMax: 3.0,
    defaultB: 2.2,
    poles: [],
    evaluate: (x: number) => x * Math.exp(-x),
    antiderivative: (x: number) => -(x + 1) * Math.exp(-x),
  },
];

export function getIntegrand(id: IntegrandId): StrategyIntegrand {
  return STRATEGY_INTEGRANDS.find((item) => item.id === id) ?? STRATEGY_INTEGRANDS[0];
}

export function getIntegrandsByGroup(group: StrategyGroupId): StrategyIntegrand[] {
  return STRATEGY_INTEGRANDS.filter((item) => item.group === group);
}

export function clampBoundForIntegrand(id: IntegrandId, b: number): number {
  const meta = getIntegrand(id);
  return clamp(b, meta.bMin, meta.bMax);
}

export function computeExactStrategyIntegral(id: IntegrandId, b: number): number | null {
  const meta = getIntegrand(id);
  const bClamped = clampBoundForIntegrand(id, b);
  const fa = meta.antiderivative(meta.lowerBound);
  const fb = meta.antiderivative(bClamped);
  if (fa === null || fb === null) return null;
  return fb - fa;
}

export function sampleStrategyCurve(
  id: IntegrandId,
  xMin = IS_VIEWPORT.xMin,
  xMax = IS_VIEWPORT.xMax,
  steps = 260,
  yClamp = 8,
): Array<{ x: number; y: number }> {
  const meta = getIntegrand(id);
  const pts: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + (i / steps) * (xMax - xMin);
    const nearPole = meta.poles.some((p) => Math.abs(x - p) < 0.025);
    if (nearPole) {
      pts.push({ x: Number.NaN, y: Number.NaN });
      continue;
    }
    const y = meta.evaluate(x);
    if (y === null || !Number.isFinite(y) || Math.abs(y) > yClamp) {
      pts.push({ x: Number.NaN, y: Number.NaN });
    } else {
      pts.push({ x, y });
    }
  }

  return pts;
}
