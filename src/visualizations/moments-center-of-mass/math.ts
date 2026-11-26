import { clamp, type ViewportBounds } from '../shared/plot';

export type MomentPresetId =
  | 'right-triangle'
  | 'semicircle'
  | 'asymmetric-arch'
  | 'skew-lobe';

export interface MomentPresetMeta {
  id: MomentPresetId;
  label: string;
  formulaTex: string;
  a: number;
  b: number;
  geometricMidpoint: number;
  defaultFulcrum: number;
  viewport: ViewportBounds;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface MomentSummary {
  mass: number; // M = \int f(x) dx
  momentY: number; // M_y = \int x f(x) dx
  momentX: number; // M_x = 0.5 \int f(x)^2 dx
  xBar: number;
  yBar: number;
  fulcrumX: number;
  torque: number; // M_y - fulcrumX * M = M * (xBar - fulcrumX)
  isBalanced: boolean;
  tiltDegrees: number;
  leftMass: number;
  rightMass: number;
}

export const BALANCE_TOLERANCE = 0.04;

export const MOMENT_PRESETS: MomentPresetMeta[] = [
  {
    id: 'right-triangle',
    label: 'Right Triangle',
    formulaTex: String.raw`y = 2.4 - 0.6x,\;[0,4]`,
    a: 0,
    b: 4,
    geometricMidpoint: 2.0,
    defaultFulcrum: 2.0,
    viewport: { xMin: -0.6, xMax: 4.6, yMin: -1.1, yMax: 3.1 },
  },
  {
    id: 'semicircle',
    label: 'Semicircle',
    formulaTex: String.raw`y = \sqrt{4 - x^2},\;[-2,2]`,
    a: -2,
    b: 2,
    geometricMidpoint: 0,
    defaultFulcrum: 0,
    viewport: { xMin: -2.6, xMax: 2.6, yMin: -1.1, yMax: 2.8 },
  },
  {
    id: 'asymmetric-arch',
    label: 'Parabolic Arch',
    formulaTex: String.raw`y = (x+1)(2.5-x),\;[-1,2.5]`,
    a: -1,
    b: 2.5,
    geometricMidpoint: 0.75,
    defaultFulcrum: 1.4,
    viewport: { xMin: -1.6, xMax: 3.1, yMin: -1.2, yMax: 3.7 },
  },
  {
    id: 'skew-lobe',
    label: 'Skewed Lobe',
    formulaTex: String.raw`y = x^2(2.5 - x),\;[0,2.5]`,
    a: 0,
    b: 2.5,
    geometricMidpoint: 1.25,
    defaultFulcrum: 1.25,
    viewport: { xMin: -0.5, xMax: 3.0, yMin: -1.0, yMax: 2.9 },
  },
];

export function getMomentPreset(id: MomentPresetId): MomentPresetMeta {
  return MOMENT_PRESETS.find((p) => p.id === id) ?? MOMENT_PRESETS[0];
}

/**
 * Evaluates lamina height f(x) >= 0 on [a, b].
 */
export function evaluateMomentHeight(preset: MomentPresetId, x: number): number {
  switch (preset) {
    case 'right-triangle':
      return Math.max(0, 2.4 - 0.6 * x);
    case 'semicircle':
      return Math.sqrt(Math.max(0, 4 - x * x));
    case 'asymmetric-arch':
      return Math.max(0, (x + 1) * (2.5 - x));
    case 'skew-lobe':
      return Math.max(0, x * x * (2.5 - x));
  }
}

/**
 * Samples the lamina top boundary across [a, b].
 */
export function sampleMomentLamina(preset: MomentPresetId, samples = 200): Point2D[] {
  const meta = getMomentPreset(preset);
  const pts: Point2D[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const x = meta.a + (i / samples) * (meta.b - meta.a);
    pts.push({ x, y: evaluateMomentHeight(preset, x) });
  }
  return pts;
}

function simpsonIntegral(
  fn: (x: number) => number,
  a: number,
  b: number,
  steps = 300,
): number {
  if (b <= a) return 0;
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (b - a) / n;
  let sum = 0;
  for (let i = 0; i <= n; i += 1) {
    const x = a + i * h;
    const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += weight * fn(x);
  }
  return (h / 3) * sum;
}

/**
 * Computes exact mass, moments M_y and M_x, centroid (xBar, yBar), and balance torque around fulcrumX.
 */
export function computeMomentSummary(
  preset: MomentPresetId,
  fulcrumXInput: number,
): MomentSummary {
  const meta = getMomentPreset(preset);
  const fulcrumX = clamp(fulcrumXInput, meta.a, meta.b);

  let mass: number;
  let momentY: number;
  let momentX: number;

  switch (preset) {
    case 'right-triangle': {
      // y = 2.4 - 0.6x on [0, 4]
      mass = 0.5 * 4 * 2.4;
      momentY = mass * (4 / 3);
      momentX = mass * 0.8;
      break;
    }
    case 'semicircle': {
      // radius R = 2
      mass = 2 * Math.PI;
      momentY = 0;
      momentX = mass * (8 / (3 * Math.PI));
      break;
    }
    case 'asymmetric-arch': {
      // y = (x + 1)(2.5 - x) on [-1, 2.5], span L = 3.5
      const L = 3.5;
      mass = Math.pow(L, 3) / 6;
      momentY = mass * 0.75;
      momentX = mass * ((L * L) / 10);
      break;
    }
    case 'skew-lobe': {
      // y = x^2(2.5 - x) on [0, 2.5]
      const L = 2.5;
      mass = Math.pow(L, 4) / 12;
      momentY = Math.pow(L, 5) / 20;
      momentX = Math.pow(L, 7) / 210;
      break;
    }
  }

  const xBar = momentY / mass;
  const yBar = momentX / mass;
  const torque = momentY - fulcrumX * mass;
  const isBalanced = Math.abs(fulcrumX - xBar) < BALANCE_TOLERANCE;
  const tiltDegrees = isBalanced ? 0 : clamp(torque * 2.4, -14, 14);

  const leftMass = simpsonIntegral((x) => evaluateMomentHeight(preset, x), meta.a, fulcrumX, 160);
  const rightMass = Math.max(0, mass - leftMass);

  return {
    mass,
    momentY,
    momentX,
    xBar,
    yBar,
    fulcrumX,
    torque,
    isBalanced,
    tiltDegrees,
    leftMass,
    rightMass,
  };
}
