import { formatNum, type ViewportBounds } from '../shared/plot';

export type FamiliesMode = 'roots' | 'growth';

export type GrowthFamilyId =
  | 'cubic'
  | 'quadratic'
  | 'linear'
  | 'radical'
  | 'rational';

export interface RootCluster {
  x: number;
  multiplicity: 1 | 2 | 3;
  indices: number[];
  behavior: 'cross' | 'bounce' | 'inflect-cross';
}

export interface GrowthFamilyMeta {
  id: GrowthFamilyId;
  label: string;
  formulaTex: string;
  strokeVar: string;
  dashed?: boolean;
}

export interface GrowthProbeRow {
  id: GrowthFamilyId;
  label: string;
  y: number;
  absY: number;
}

export const FAMILIES_BOUNDS: ViewportBounds = {
  xMin: -3.8,
  xMax: 3.8,
  yMin: -3.4,
  yMax: 3.4,
};

export const GROWTH_FAMILIES: GrowthFamilyMeta[] = [
  {
    id: 'cubic',
    label: 'x³',
    formulaTex: String.raw`y = x^3`,
    strokeVar: 'var(--math-curve)',
  },
  {
    id: 'quadratic',
    label: 'x²',
    formulaTex: String.raw`y = x^2`,
    strokeVar: 'var(--math-secant)',
  },
  {
    id: 'linear',
    label: 'x',
    formulaTex: String.raw`y = x`,
    strokeVar: 'var(--text-secondary)',
    dashed: true,
  },
  {
    id: 'radical',
    label: '√|x|',
    formulaTex: String.raw`y = \sqrt{|x|}`,
    strokeVar: 'var(--math-area)',
  },
  {
    id: 'rational',
    label: '1/(1 + x²)',
    formulaTex: String.raw`y = \frac{1}{1 + x^2}`,
    strokeVar: 'var(--math-tangent)',
  },
];

/** Evaluate p(x) = c * (x - r1) * (x - r2) * (x - r3). */
export function evaluateCubicRoots(
  roots: readonly [number, number, number],
  c: number,
  x: number,
): number {
  return c * (x - roots[0]) * (x - roots[1]) * (x - roots[2]);
}

/** Sample polynomial p(x) across bounds, inserting exact root points. */
export function sampleCubicPolynomial(
  roots: readonly [number, number, number],
  c: number,
  bounds: ViewportBounds = FAMILIES_BOUNDS,
  steps = 180,
): Array<{ x: number; y: number }> {
  const xs: number[] = [];
  for (let i = 0; i <= steps; i++) {
    xs.push(bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / steps);
  }
  for (const r of roots) {
    if (r >= bounds.xMin && r <= bounds.xMax) {
      xs.push(r);
    }
  }
  xs.sort((a, b) => a - b);

  return xs.map((x) => ({
    x,
    y: evaluateCubicRoots(roots, c, x),
  }));
}

/** Group coinciding roots to classify cross (mult 1), bounce (mult 2), or inflect-cross (mult 3). */
export function clusterRoots(
  roots: readonly [number, number, number],
  tolerance = 0.04,
): RootCluster[] {
  const entries = roots
    .map((x, idx) => ({ x, idx }))
    .sort((a, b) => a.x - b.x);

  const groups: Array<Array<{ x: number; idx: number }>> = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(entry.x - last[0].x) <= tolerance) {
      last.push(entry);
    } else {
      groups.push([entry]);
    }
  }

  return groups.map((group) => {
    const mult = Math.min(3, group.length) as 1 | 2 | 3;
    const avgX = group.reduce((sum, item) => sum + item.x, 0) / group.length;
    const behavior =
      mult === 2 ? 'bounce' : mult === 3 ? 'inflect-cross' : 'cross';
    return {
      x: avgX,
      multiplicity: mult,
      indices: group.map((g) => g.idx),
      behavior,
    };
  });
}

function formatLinearFactor(root: number, power: number): string {
  const isZero = Math.abs(root) < 0.005;
  const base = isZero
    ? 'x'
    : root > 0
      ? `(x - ${formatNum(root, 2)})`
      : `(x + ${formatNum(Math.abs(root), 2)})`;
  return power > 1 ? `${base}^${power}` : base;
}

/** Build factored KaTeX equation p(x) = c(x - r1)(x - r2)(x - r3) grouping repeated roots. */
export function buildFactoredCubicTex(
  roots: readonly [number, number, number],
  c: number,
): string {
  if (Math.abs(c) < 0.005) {
    return 'p(x) = 0';
  }
  const clusters = clusterRoots(roots);
  const cStr =
    Math.abs(c - 1) < 0.005
      ? ''
      : Math.abs(c + 1) < 0.005
        ? '-'
        : `${formatNum(c, 2)}`;
  const factors = clusters
    .map((cl) => formatLinearFactor(cl.x, cl.multiplicity))
    .join('');
  return `p(x) = ${cStr}${factors}`;
}

/** Evaluate one of the 5 reference function families at x. */
export function evaluateGrowthFamily(id: GrowthFamilyId, x: number): number {
  switch (id) {
    case 'cubic':
      return x * x * x;
    case 'quadratic':
      return x * x;
    case 'linear':
      return x;
    case 'radical':
      return Math.sqrt(Math.abs(x));
    case 'rational':
      return 1 / (1 + x * x);
  }
}

/** Sample points for one function family across the viewport. */
export function sampleGrowthFamily(
  id: GrowthFamilyId,
  bounds: ViewportBounds = FAMILIES_BOUNDS,
  steps = 180,
): Array<{ x: number; y: number }> {
  const xs: number[] = [];
  for (let i = 0; i <= steps; i++) {
    xs.push(bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / steps);
  }
  if (id === 'radical' && bounds.xMin <= 0 && bounds.xMax >= 0) {
    xs.push(0);
    xs.sort((a, b) => a - b);
  }
  return xs.map((x) => ({
    x,
    y: evaluateGrowthFamily(id, x),
  }));
}

/** Rank all 5 families at xProbe from largest to smallest |y| (or signed y). */
export function evaluateGrowthRace(xProbe: number): GrowthProbeRow[] {
  return GROWTH_FAMILIES.map((fam) => {
    const y = evaluateGrowthFamily(fam.id, xProbe);
    return {
      id: fam.id,
      label: fam.label,
      y,
      absY: Math.abs(y),
    };
  }).sort((a, b) => b.absY - a.absY);
}
