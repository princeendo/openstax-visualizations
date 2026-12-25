import type { ViewportBounds } from '../shared/plot';

export type GeneralRegionId = 'parabolic-lens' | 'triangle' | 'quarter-disk';
export type IntegrationOrder = 'type-1' | 'type-2';
export type GeneralIntegrandId = 'one' | 'x-plus-y' | 'exp-square';

export interface GeneralRegionMeta {
  id: GeneralRegionId;
  label: string;
  regionDesc: string;
  viewport: ViewportBounds;
  xOuter: [number, number];
  yOuter: [number, number];
  defaultStrip: number;
  note: string;
}

export const GENERAL_REGIONS: GeneralRegionMeta[] = [
  {
    id: 'parabolic-lens',
    label: 'Parabolic Lens',
    regionDesc: 'y = x² to y = √x on [0, 1]',
    viewport: {
      xMin: -0.55,
      xMax: -0.55 + (1.5 * 800) / 550,
      yMin: -0.25,
      yMax: 1.25,
    },
    xOuter: [0, 1],
    yOuter: [0, 1],
    defaultStrip: 0.45,
    note: 'Because y = x² and y = √x are inverses on [0, 1], swapping dy dx ↔ dx dy mirrors the bounds from [x², √x] to [y², √y]!',
  },
  {
    id: 'triangle',
    label: 'Triangle',
    regionDesc: '0 ≤ y ≤ x, 0 ≤ x ≤ 2',
    viewport: {
      xMin: -0.9,
      xMax: -0.9 + (2.9 * 800) / 550,
      yMin: -0.45,
      yMax: 2.45,
    },
    xOuter: [0, 2],
    yOuter: [0, 2],
    defaultStrip: 1.25,
    note: 'A vertical strip enters at y = 0 and exits at y = x; flipping to a horizontal strip enters at x = y and exits at x = 2.',
  },
  {
    id: 'quarter-disk',
    label: 'Quarter Disk',
    regionDesc: 'x² + y² ≤ 4, x ≥ 0, y ≥ 0',
    viewport: {
      xMin: -0.9,
      xMax: -0.9 + (2.9 * 800) / 550,
      yMin: -0.45,
      yMax: 2.45,
    },
    xOuter: [0, 2],
    yOuter: [0, 2],
    defaultStrip: 1.1,
    note: 'Circular symmetry means Type I scans 0 ≤ y ≤ √(4 − x²) while Type II scans 0 ≤ x ≤ √(4 − y²), yielding the exact same integral.',
  },
];

export function getGeneralRegion(id: GeneralRegionId): GeneralRegionMeta {
  return GENERAL_REGIONS.find((r) => r.id === id) ?? GENERAL_REGIONS[0];
}

export function evaluateIntegrand(integrand: GeneralIntegrandId, x: number, y: number): number {
  if (integrand === 'exp-square') return Math.exp(x * x);
  return integrand === 'one' ? 1 : x + y;
}

export function type1BoundsAtX(region: GeneralRegionId, x: number): { yBot: number; yTop: number } {
  const safeX = Math.max(0, x);
  switch (region) {
    case 'parabolic-lens': {
      const clampedX = Math.min(1, safeX);
      return {
        yBot: clampedX * clampedX,
        yTop: Math.sqrt(clampedX),
      };
    }
    case 'triangle': {
      const clampedX = Math.min(2, safeX);
      return {
        yBot: 0,
        yTop: clampedX,
      };
    }
    case 'quarter-disk': {
      const clampedX = Math.min(2, safeX);
      return {
        yBot: 0,
        yTop: Math.sqrt(Math.max(0, 4 - clampedX * clampedX)),
      };
    }
  }
}

export function type2BoundsAtY(
  region: GeneralRegionId,
  y: number,
): { xLeft: number; xRight: number } {
  const safeY = Math.max(0, y);
  switch (region) {
    case 'parabolic-lens': {
      const clampedY = Math.min(1, safeY);
      return {
        xLeft: clampedY * clampedY,
        xRight: Math.sqrt(clampedY),
      };
    }
    case 'triangle': {
      const clampedY = Math.min(2, safeY);
      return {
        xLeft: clampedY,
        xRight: 2,
      };
    }
    case 'quarter-disk': {
      const clampedY = Math.min(2, safeY);
      return {
        xLeft: 0,
        xRight: Math.sqrt(Math.max(0, 4 - clampedY * clampedY)),
      };
    }
  }
}

export function evaluateInnerStripIntegral(
  region: GeneralRegionId,
  order: IntegrationOrder,
  integrand: GeneralIntegrandId,
  coord: number,
): number {
  if (order === 'type-1') {
    const { yBot, yTop } = type1BoundsAtX(region, coord);
    if (integrand === 'exp-square') return (yTop - yBot) * Math.exp(coord * coord);
    if (integrand === 'one') {
      return Math.max(0, yTop - yBot);
    }
    return coord * (yTop - yBot) + 0.5 * (yTop * yTop - yBot * yBot);
  }
  const { xLeft, xRight } = type2BoundsAtY(region, coord);
  if (integrand === 'exp-square') {
    // Integrate exp(x²) term by term on [0, 2]. After term 32 the
    // remaining terms fall by a factor below 4/33 each step.
    function primitive(x: number) {
      let term = x,
        sum = x;
      for (let k = 1; k <= 32; k++) {
        term *= (x * x) / k;
        sum += term / (2 * k + 1);
      }
      return sum;
    }
    return primitive(xRight) - primitive(xLeft);
  }
  if (integrand === 'one') {
    return Math.max(0, xRight - xLeft);
  }
  return 0.5 * (xRight * xRight - xLeft * xLeft) + coord * (xRight - xLeft);
}

export function exactGeneralIntegral(
  region: GeneralRegionId,
  integrand: GeneralIntegrandId,
): number {
  if (integrand === 'exp-square') {
    if (region !== 'triangle') throw new RangeError('The exponential preset uses the triangle.');
    return Math.expm1(4) / 2;
  }
  switch (region) {
    case 'parabolic-lens':
      return integrand === 'one' ? 1 / 3 : 0.3;
    case 'triangle':
      return integrand === 'one' ? 2 : 4;
    case 'quarter-disk':
      return integrand === 'one' ? Math.PI : 16 / 3;
  }
}

export function numericalIteratedIntegral(
  region: GeneralRegionId,
  order: IntegrationOrder,
  integrand: GeneralIntegrandId,
  steps = 400,
): number {
  const meta = getGeneralRegion(region);
  const [a, b] = order === 'type-1' ? meta.xOuter : meta.yOuter;
  const h = (b - a) / steps;
  let sum = 0;

  for (let i = 0; i < steps; i += 1) {
    const tMid = a + (i + 0.5) * h;
    sum += evaluateInnerStripIntegral(region, order, integrand, tMid) * h;
  }
  return sum;
}

export function sampleRegionPolygon(
  region: GeneralRegionId,
  samples = 96,
): Array<{ x: number; y: number }> {
  const meta = getGeneralRegion(region);
  const [xMin, xMax] = meta.xOuter;
  const pts: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= samples; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / samples;
    const { yBot } = type1BoundsAtX(region, x);
    pts.push({ x, y: yBot });
  }
  for (let i = samples; i >= 0; i -= 1) {
    const x = xMin + ((xMax - xMin) * i) / samples;
    const { yTop } = type1BoundsAtX(region, x);
    pts.push({ x, y: yTop });
  }
  return pts;
}

export function sampleBoundaryCurves(
  region: GeneralRegionId,
  order: IntegrationOrder,
  samples = 96,
): {
  primaryCurve: Array<{ x: number; y: number }>;
  secondaryCurve: Array<{ x: number; y: number }>;
  primaryLabel: string;
  secondaryLabel: string;
} {
  const meta = getGeneralRegion(region);

  if (order === 'type-1') {
    const [xMin, xMax] = meta.xOuter;
    const lower: Array<{ x: number; y: number }> = [];
    const upper: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= samples; i += 1) {
      const x = xMin + ((xMax - xMin) * i) / samples;
      const { yBot, yTop } = type1BoundsAtX(region, x);
      lower.push({ x, y: yBot });
      upper.push({ x, y: yTop });
    }
    const labels: Record<GeneralRegionId, { bot: string; top: string }> = {
      'parabolic-lens': { bot: 'y = x^2', top: 'y = sqrt(x)' },
      triangle: { bot: 'y = 0', top: 'y = x' },
      'quarter-disk': { bot: 'y = 0', top: 'y = sqrt(4 - x^2)' },
    };
    return {
      primaryCurve: upper,
      secondaryCurve: lower,
      primaryLabel: labels[region].top,
      secondaryLabel: labels[region].bot,
    };
  }

  const [yMin, yMax] = meta.yOuter;
  const left: Array<{ x: number; y: number }> = [];
  const right: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i += 1) {
    const y = yMin + ((yMax - yMin) * i) / samples;
    const { xLeft, xRight } = type2BoundsAtY(region, y);
    left.push({ x: xLeft, y });
    right.push({ x: xRight, y });
  }
  const labels: Record<GeneralRegionId, { left: string; right: string }> = {
    'parabolic-lens': { left: 'x = y^2', right: 'x = sqrt(y)' },
    triangle: { left: 'x = y', right: 'x = 2' },
    'quarter-disk': { left: 'x = 0', right: 'x = sqrt(4 - y^2)' },
  };
  return {
    primaryCurve: right,
    secondaryCurve: left,
    primaryLabel: labels[region].right,
    secondaryLabel: labels[region].left,
  };
}

export function buildIteratedIntegralTex(
  region: GeneralRegionId,
  order: IntegrationOrder,
  integrand: GeneralIntegrandId,
): string {
  const fTex = integrand === 'exp-square' ? 'e^{x^2}' : integrand === 'one' ? '1' : '(x + y)';
  const exactVal = exactGeneralIntegral(region, integrand);
  const valStr =
    integrand === 'exp-square'
      ? String.raw`\frac{e^4-1}{2}`
      : region === 'parabolic-lens'
        ? integrand === 'one'
          ? String.raw`\frac{1}{3}`
          : String.raw`\frac{3}{10}`
        : region === 'triangle'
          ? integrand === 'one'
            ? '2'
            : '4'
          : integrand === 'one'
            ? String.raw`\pi`
            : String.raw`\frac{16}{3}`;

  if (order === 'type-1') {
    switch (region) {
      case 'parabolic-lens':
        return String.raw`\int_0^1 \int_{x^2}^{\sqrt{x}} ${fTex}\,dy\,dx = ${valStr} \approx ${exactVal.toFixed(4)}`;
      case 'triangle':
        return String.raw`\int_0^2 \int_0^{x} ${fTex}\,dy\,dx = ${valStr}`;
      case 'quarter-disk':
        return String.raw`\int_0^2 \int_0^{\sqrt{4-x^2}} ${fTex}\,dy\,dx = ${valStr} \approx ${exactVal.toFixed(4)}`;
    }
  }

  switch (region) {
    case 'parabolic-lens':
      return String.raw`\int_0^1 \int_{y^2}^{\sqrt{y}} ${fTex}\,dx\,dy = ${valStr} \approx ${exactVal.toFixed(4)}`;
    case 'triangle':
      return String.raw`\int_0^2 \int_{y}^{2} ${fTex}\,dx\,dy = ${valStr}`;
    case 'quarter-disk':
      return String.raw`\int_0^2 \int_0^{\sqrt{4-y^2}} ${fTex}\,dx\,dy = ${valStr} \approx ${exactVal.toFixed(4)}`;
  }
}
