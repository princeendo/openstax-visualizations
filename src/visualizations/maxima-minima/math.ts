import { clamp, type ViewportBounds } from '../shared/plot';

export type MaximaPresetId = 'cubic' | 'quartic' | 'corner' | 'cusp';
export type IntervalType = 'closed' | 'open';

export const MAXIMA_VIEWPORT: ViewportBounds = {
  xMin: -3.2,
  xMax: 3.2,
  yMin: -2.5,
  yMax: 3.2,
};

export const DOMAIN_MIN = -3.0;
export const DOMAIN_MAX = 3.0;
export const MIN_INTERVAL_SPAN = 0.35;

export interface CriticalPointDef {
  x: number;
  kind: 'zero' | 'dne';
  reason: string;
}

export interface MaximaPresetMeta {
  id: MaximaPresetId;
  label: string;
  formulaTex: string;
  fn: (x: number) => number;
  dfn: (x: number) => number | null;
  criticalPoints: ReadonlyArray<CriticalPointDef>;
}

const CUBIC_CRIT = Math.sqrt(1.2);
const QUARTIC_CRIT = Math.sqrt(1.8 / 0.64);

export const MAXIMA_PRESETS: ReadonlyArray<MaximaPresetMeta> = [
  {
    id: 'cubic',
    label: 'Smooth Cubic',
    formulaTex: String.raw`f(x) = 0.25x^3 - 0.9x + 0.6`,
    fn: (x) => 0.25 * x * x * x - 0.9 * x + 0.6,
    dfn: (x) => 0.75 * x * x - 0.9,
    criticalPoints: [
      { x: -CUBIC_CRIT, kind: 'zero', reason: "f'(c) = 0" },
      { x: CUBIC_CRIT, kind: 'zero', reason: "f'(c) = 0" },
    ],
  },
  {
    id: 'quartic',
    label: 'Double-Well Quartic',
    formulaTex: String.raw`f(x) = 0.16x^4 - 0.9x^2 + 1.2`,
    fn: (x) => 0.16 * x * x * x * x - 0.9 * x * x + 1.2,
    dfn: (x) => 0.64 * x * x * x - 1.8 * x,
    criticalPoints: [
      { x: -QUARTIC_CRIT, kind: 'zero', reason: "f'(c) = 0" },
      { x: 0, kind: 'zero', reason: "f'(c) = 0" },
      { x: QUARTIC_CRIT, kind: 'zero', reason: "f'(c) = 0" },
    ],
  },
  {
    id: 'corner',
    label: 'Sharp Corner',
    formulaTex: String.raw`f(x) = |x - 0.5| - 0.4x`,
    fn: (x) => Math.abs(x - 0.5) - 0.4 * x,
    dfn: (x) => {
      if (Math.abs(x - 0.5) < 1e-8) return null;
      return x > 0.5 ? 0.6 : -1.4;
    },
    criticalPoints: [{ x: 0.5, kind: 'dne', reason: "f'(0.5) DNE (corner)" }],
  },
  {
    id: 'cusp',
    label: 'Vertical Cusp',
    formulaTex: String.raw`f(x) = 1.4 - (x^2)^{1/3}`,
    fn: (x) => 1.4 - Math.pow(x * x, 1 / 3),
    dfn: (x) => {
      if (Math.abs(x) < 1e-8) return null;
      return -(2 / 3) * Math.sign(x) * Math.pow(Math.abs(x), -1 / 3);
    },
    criticalPoints: [{ x: 0, kind: 'dne', reason: "f'(0) DNE (cusp)" }],
  },
];

export function getMaximaPreset(id: MaximaPresetId): MaximaPresetMeta {
  return MAXIMA_PRESETS.find((p) => p.id === id) ?? MAXIMA_PRESETS[0];
}

export interface EvaluatedCriticalPoint extends CriticalPointDef {
  y: number;
  inInterval: boolean;
}

export interface ExtremaLocation {
  x: number;
  y: number;
  source: 'critical' | 'left-endpoint' | 'right-endpoint';
}

export interface ExtremaAnalysis {
  a: number;
  b: number;
  intervalType: IntervalType;
  fa: number;
  fb: number;
  allCriticals: EvaluatedCriticalPoint[];
  interiorCriticals: EvaluatedCriticalPoint[];
  supValue: number;
  infValue: number;
  absMaxAttained: boolean;
  absMinAttained: boolean;
  evtBroken: boolean;
  maxLocations: ExtremaLocation[];
  minLocations: ExtremaLocation[];
  missingMaxAt: Array<'left' | 'right'>;
  missingMinAt: Array<'left' | 'right'>;
}

export function normalizeInterval(aInput: number, bInput: number): { a: number; b: number } {
  let a = clamp(aInput, DOMAIN_MIN, DOMAIN_MAX - MIN_INTERVAL_SPAN);
  let b = clamp(bInput, DOMAIN_MIN + MIN_INTERVAL_SPAN, DOMAIN_MAX);
  if (b - a < MIN_INTERVAL_SPAN) {
    if (a + MIN_INTERVAL_SPAN <= DOMAIN_MAX) {
      b = a + MIN_INTERVAL_SPAN;
    } else {
      a = b - MIN_INTERVAL_SPAN;
    }
  }
  return { a, b };
}

export function analyzeExtrema(
  presetId: MaximaPresetId,
  aInput: number,
  bInput: number,
  intervalType: IntervalType,
): ExtremaAnalysis {
  const meta = getMaximaPreset(presetId);
  const { a, b } = normalizeInterval(aInput, bInput);
  const fa = meta.fn(a);
  const fb = meta.fn(b);

  const EPS = 1e-6;

  const allCriticals: EvaluatedCriticalPoint[] = meta.criticalPoints.map((cp) => ({
    ...cp,
    y: meta.fn(cp.x),
    inInterval: cp.x > a + EPS && cp.x < b - EPS,
  }));

  const interiorCriticals = allCriticals.filter((cp) => cp.inInterval);

  const closedCandidates: ExtremaLocation[] = [
    { x: a, y: fa, source: 'left-endpoint' },
    ...interiorCriticals.map((cp) => ({ x: cp.x, y: cp.y, source: 'critical' as const })),
    { x: b, y: fb, source: 'right-endpoint' },
  ];

  let supValue = -Infinity;
  let infValue = Infinity;
  for (const cand of closedCandidates) {
    if (cand.y > supValue) supValue = cand.y;
    if (cand.y < infValue) infValue = cand.y;
  }

  const activeCandidates =
    intervalType === 'closed'
      ? closedCandidates
      : interiorCriticals.map((cp) => ({ x: cp.x, y: cp.y, source: 'critical' as const }));

  const maxLocations = activeCandidates.filter((c) => Math.abs(c.y - supValue) <= EPS);
  const minLocations = activeCandidates.filter((c) => Math.abs(c.y - infValue) <= EPS);

  const absMaxAttained = maxLocations.length > 0;
  const absMinAttained = minLocations.length > 0;
  const evtBroken = !absMaxAttained || !absMinAttained;

  const missingMaxAt: Array<'left' | 'right'> = [];
  if (!absMaxAttained) {
    if (Math.abs(fa - supValue) <= EPS) missingMaxAt.push('left');
    if (Math.abs(fb - supValue) <= EPS) missingMaxAt.push('right');
  }

  const missingMinAt: Array<'left' | 'right'> = [];
  if (!absMinAttained) {
    if (Math.abs(fa - infValue) <= EPS) missingMinAt.push('left');
    if (Math.abs(fb - infValue) <= EPS) missingMinAt.push('right');
  }

  return {
    a,
    b,
    intervalType,
    fa,
    fb,
    allCriticals,
    interiorCriticals,
    supValue,
    infValue,
    absMaxAttained,
    absMinAttained,
    evtBroken,
    maxLocations,
    minLocations,
    missingMaxAt,
    missingMinAt,
  };
}

export function sampleMaximaCurve(
  presetId: MaximaPresetId,
  xMin = MAXIMA_VIEWPORT.xMin,
  xMax = MAXIMA_VIEWPORT.xMax,
  steps = 260,
): Array<{ x: number; y: number }> {
  const meta = getMaximaPreset(presetId);
  const xs: number[] = [];
  for (let i = 0; i <= steps; i++) {
    xs.push(xMin + (i / steps) * (xMax - xMin));
  }
  // Include exact critical x-values so corners/cusps render razor sharp
  for (const cp of meta.criticalPoints) {
    if (cp.x >= xMin && cp.x <= xMax) {
      xs.push(cp.x);
    }
  }
  xs.sort((u, v) => u - v);

  const deduped: number[] = [];
  for (const x of xs) {
    if (deduped.length === 0 || x - deduped[deduped.length - 1] > 1e-6) {
      deduped.push(x);
    }
  }

  return deduped.map((x) => ({ x, y: meta.fn(x) }));
}
