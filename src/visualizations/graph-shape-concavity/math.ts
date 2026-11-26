import type { ViewportBounds } from '../shared/plot';

export type ShapePresetId = 'cubic' | 'quartic' | 'sine' | 'bell';
export type ShapeColorMode = 'slope' | 'concavity';

export interface ShapePresetMeta {
  id: ShapePresetId;
  label: string;
  tex: string;
  firstDerivTex: string;
  secondDerivTex: string;
}

export const SHAPE_VIEWPORT: ViewportBounds = {
  xMin: -3.4,
  xMax: 3.4,
  yMin: -2.6,
  yMax: 3.0,
};

export const SHAPE_PRESETS: ShapePresetMeta[] = [
  {
    id: 'cubic',
    label: 'Cubic',
    tex: String.raw`f(x) = 0.25x^3 - 0.9x + 0.4`,
    firstDerivTex: String.raw`f'(x) = 0.75x^2 - 0.9`,
    secondDerivTex: String.raw`f''(x) = 1.5x`,
  },
  {
    id: 'quartic',
    label: 'Quartic W',
    tex: String.raw`f(x) = 0.14x^4 - 0.85x^2 + 0.8`,
    firstDerivTex: String.raw`f'(x) = 0.56x^3 - 1.7x`,
    secondDerivTex: String.raw`f''(x) = 1.68x^2 - 1.7`,
  },
  {
    id: 'sine',
    label: 'Sine Wave',
    tex: String.raw`f(x) = 1.4\sin(x)`,
    firstDerivTex: String.raw`f'(x) = 1.4\cos(x)`,
    secondDerivTex: String.raw`f''(x) = -1.4\sin(x)`,
  },
  {
    id: 'bell',
    label: 'Bell Curve',
    tex: String.raw`f(x) = 2.2e^{-0.6x^2}`,
    firstDerivTex: String.raw`f'(x) = -2.64xe^{-0.6x^2}`,
    secondDerivTex: String.raw`f''(x) = 2.2(1.44x^2 - 1.2)e^{-0.6x^2}`,
  },
];

export function getShapePreset(id: ShapePresetId): ShapePresetMeta {
  return SHAPE_PRESETS.find((item) => item.id === id) ?? SHAPE_PRESETS[0];
}

export interface ShapeEvaluation {
  x: number;
  f: number;
  df: number;
  ddf: number;
}

export function evaluateShape(preset: ShapePresetId, x: number): ShapeEvaluation {
  switch (preset) {
    case 'cubic':
      return {
        x,
        f: 0.25 * x * x * x - 0.9 * x + 0.4,
        df: 0.75 * x * x - 0.9,
        ddf: 1.5 * x,
      };
    case 'quartic':
      return {
        x,
        f: 0.14 * x * x * x * x - 0.85 * x * x + 0.8,
        df: 0.56 * x * x * x - 1.7 * x,
        ddf: 1.68 * x * x - 1.7,
      };
    case 'sine':
      return {
        x,
        f: 1.4 * Math.sin(x),
        df: 1.4 * Math.cos(x),
        ddf: -1.4 * Math.sin(x),
      };
    case 'bell': {
      const e = Math.exp(-0.6 * x * x);
      return {
        x,
        f: 2.2 * e,
        df: -2.64 * x * e,
        ddf: 2.2 * (1.44 * x * x - 1.2) * e,
      };
    }
  }
}

export interface ShapePoint {
  x: number;
  y: number;
  kind: 'max' | 'min' | 'inflection';
}

export function findExtremaPoints(
  preset: ShapePresetId,
  viewport: ViewportBounds = SHAPE_VIEWPORT,
): ShapePoint[] {
  let xs: number[] = [];
  switch (preset) {
    case 'cubic': {
      const r = Math.sqrt(1.2);
      xs = [-r, r];
      break;
    }
    case 'quartic': {
      const r = Math.sqrt(1.7 / 0.56);
      xs = [-r, 0, r];
      break;
    }
    case 'sine':
      xs = [-Math.PI / 2, Math.PI / 2];
      break;
    case 'bell':
      xs = [0];
      break;
  }

  return xs
    .filter((x) => x > viewport.xMin + 1e-4 && x < viewport.xMax - 1e-4)
    .map((x) => {
      const ev = evaluateShape(preset, x);
      return {
        x,
        y: ev.f,
        kind: ev.ddf < 0 ? ('max' as const) : ('min' as const),
      };
    });
}

export function findInflectionPoints(
  preset: ShapePresetId,
  viewport: ViewportBounds = SHAPE_VIEWPORT,
): ShapePoint[] {
  let xs: number[] = [];
  switch (preset) {
    case 'cubic':
      xs = [0];
      break;
    case 'quartic': {
      const r = Math.sqrt(1.7 / 1.68);
      xs = [-r, r];
      break;
    }
    case 'sine':
      xs = [-Math.PI, 0, Math.PI];
      break;
    case 'bell': {
      const r = Math.sqrt(1.2 / 1.44);
      xs = [-r, r];
      break;
    }
  }

  return xs
    .filter((x) => x > viewport.xMin + 1e-4 && x < viewport.xMax - 1e-4)
    .map((x) => ({
      x,
      y: evaluateShape(preset, x).f,
      kind: 'inflection' as const,
    }));
}

export interface ColoredCurveSegment {
  xStart: number;
  xEnd: number;
  sign: 'pos' | 'neg';
  points: Array<{ x: number; y: number }>;
}

export function buildColoredSegments(
  preset: ShapePresetId,
  mode: ShapeColorMode,
  viewport: ViewportBounds = SHAPE_VIEWPORT,
  totalSteps = 280,
): ColoredCurveSegment[] {
  const splitPoints =
    mode === 'slope'
      ? findExtremaPoints(preset, viewport).map((p) => p.x)
      : findInflectionPoints(preset, viewport).map((p) => p.x);

  const boundaries = [viewport.xMin, ...splitPoints, viewport.xMax].sort((a, b) => a - b);
  const fullSpan = Math.max(1e-6, viewport.xMax - viewport.xMin);
  const segments: ColoredCurveSegment[] = [];

  for (let i = 0; i < boundaries.length - 1; i += 1) {
    const xStart = boundaries[i];
    const xEnd = boundaries[i + 1];
    if (xEnd - xStart < 1e-5) continue;

    const mid = 0.5 * (xStart + xEnd);
    const midEval = evaluateShape(preset, mid);
    const val = mode === 'slope' ? midEval.df : midEval.ddf;
    const sign: 'pos' | 'neg' = val >= 0 ? 'pos' : 'neg';

    const subSteps = Math.max(12, Math.round(((xEnd - xStart) / fullSpan) * totalSteps));
    const points: Array<{ x: number; y: number }> = [];
    for (let s = 0; s <= subSteps; s += 1) {
      const x = xStart + (s / subSteps) * (xEnd - xStart);
      points.push({ x, y: evaluateShape(preset, x).f });
    }
    segments.push({ xStart, xEnd, sign, points });
  }

  return segments;
}

export function sampleOsculatingArc(
  preset: ShapePresetId,
  x0: number,
  halfSpan = 0.72,
  steps = 32,
): {
  tangentPoints: Array<{ x: number; y: number }>;
  parabolaPoints: Array<{ x: number; y: number }>;
} {
  const ev = evaluateShape(preset, x0);
  const tangentPoints: Array<{ x: number; y: number }> = [];
  const parabolaPoints: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= steps; i += 1) {
    const dx = -halfSpan + (i / steps) * (2 * halfSpan);
    const x = x0 + dx;
    const t1 = ev.f + ev.df * dx;
    const t2 = t1 + 0.5 * ev.ddf * dx * dx;
    tangentPoints.push({ x, y: t1 });
    parabolaPoints.push({ x, y: t2 });
  }

  return { tangentPoints, parabolaPoints };
}
