import { formatNum, type ViewportBounds } from '../shared/plot';

export type ParentFunctionId = 'parabola' | 'abs' | 'sqrt' | 'sine';

export interface TransformParams {
  a: number;
  b: number;
  h: number;
  k: number;
}

export interface ParentFunctionMeta {
  id: ParentFunctionId;
  label: string;
  formulaTex: string;
  defaultSampleX: number;
}

export interface MappedSamplePoint {
  parent: { x: number; y: number };
  mapped: { x: number; y: number };
}

export const TRANSFORM_BOUNDS: ViewportBounds = {
  xMin: -5.5,
  xMax: 5.5,
  yMin: -4.2,
  yMax: 4.2,
};

export const PARENT_FUNCTIONS: ParentFunctionMeta[] = [
  {
    id: 'parabola',
    label: 'x²',
    formulaTex: String.raw`f(x) = x^2`,
    defaultSampleX: 1,
  },
  {
    id: 'abs',
    label: '|x|',
    formulaTex: String.raw`f(x) = |x|`,
    defaultSampleX: 1,
  },
  {
    id: 'sqrt',
    label: '√x',
    formulaTex: String.raw`f(x) = \sqrt{x}`,
    defaultSampleX: 1,
  },
  {
    id: 'sine',
    label: 'sin x',
    formulaTex: String.raw`f(x) = \sin x`,
    defaultSampleX: Math.PI / 2,
  },
];

export function getParentFunctionMeta(id: ParentFunctionId): ParentFunctionMeta {
  return PARENT_FUNCTIONS.find((item) => item.id === id) ?? PARENT_FUNCTIONS[0];
}

/** Skip across zero cleanly when tuning non-zero stretch sliders a and b. */
export function avoidZeroStretch(
  nextValue: number,
  prevValue: number,
  minAbs = 0.2,
): number {
  if (Math.abs(nextValue) >= minAbs) return nextValue;
  if (prevValue > 0 && nextValue < prevValue) return -minAbs;
  if (prevValue < 0 && nextValue > prevValue) return minAbs;
  return prevValue >= 0 ? minAbs : -minAbs;
}

/** Evaluate parent function f(u), returning null outside its real domain. */
export function evaluateParent(id: ParentFunctionId, u: number): number | null {
  switch (id) {
    case 'parabola':
      return u * u;
    case 'abs':
      return Math.abs(u);
    case 'sqrt':
      if (u < -1e-9) return null;
      return Math.sqrt(Math.max(0, u));
    case 'sine':
      return Math.sin(u);
  }
}

/** Evaluate transformed function g(x) = a * f(b * (x - h)) + k. */
export function evaluateTransformed(
  id: ParentFunctionId,
  params: TransformParams,
  x: number,
): number | null {
  if (Math.abs(params.b) < 1e-9) return null;
  const u = params.b * (x - params.h);
  const fy = evaluateParent(id, u);
  if (fy === null) return null;
  return params.a * fy + params.k;
}

/** Map a sample point (xp, f(xp)) on the parent curve to (xp/b + h, a*f(xp) + k) on g. */
export function mapSamplePoint(
  id: ParentFunctionId,
  params: TransformParams,
  xp: number,
): MappedSamplePoint | null {
  if (Math.abs(params.b) < 1e-9) return null;
  const fy = evaluateParent(id, xp);
  if (fy === null) return null;
  return {
    parent: { x: xp, y: fy },
    mapped: {
      x: xp / params.b + params.h,
      y: params.a * fy + params.k,
    },
  };
}

/** Sample parent function f(x) cleanly across the visible viewport. */
export function sampleParentCurve(
  id: ParentFunctionId,
  bounds: ViewportBounds = TRANSFORM_BOUNDS,
  steps = 180,
): Array<{ x: number; y: number }> {
  return sampleTransformedCurve(
    id,
    { a: 1, b: 1, h: 0, k: 0 },
    bounds,
    steps,
  );
}

/** Sample transformed function g(x) with exact vertex/boundary inclusion. */
export function sampleTransformedCurve(
  id: ParentFunctionId,
  params: TransformParams,
  bounds: ViewportBounds = TRANSFORM_BOUNDS,
  steps = 200,
): Array<{ x: number; y: number }> {
  if (Math.abs(params.b) < 1e-9) return [];

  if (id === 'sqrt') {
    const pts: Array<{ x: number; y: number }> = [];
    if (params.b > 0) {
      const start = Math.max(params.h, bounds.xMin);
      const end = bounds.xMax;
      if (end < start) return [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = start + (end - start) * (t * t);
        const y = evaluateTransformed(id, params, x);
        if (y !== null) pts.push({ x, y });
      }
    } else {
      const start = bounds.xMin;
      const end = Math.min(params.h, bounds.xMax);
      if (end < start) return [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        // Cluster points densely near the endpoint x = h
        const x = start + (end - start) * (1 - (1 - t) * (1 - t));
        const y = evaluateTransformed(id, params, x);
        if (y !== null) pts.push({ x, y });
      }
    }
    return pts;
  }

  const xs: number[] = [];
  for (let i = 0; i <= steps; i++) {
    xs.push(bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / steps);
  }
  if (params.h >= bounds.xMin && params.h <= bounds.xMax) {
    xs.push(params.h);
    xs.sort((u, v) => u - v);
  }

  const pts: Array<{ x: number; y: number }> = [];
  for (const x of xs) {
    const y = evaluateTransformed(id, params, x);
    if (y !== null) pts.push({ x, y });
  }
  return pts;
}

function formatInnerInputTex(b: number, h: number): string {
  const hZero = Math.abs(h) < 0.005;
  const bOne = Math.abs(b - 1) < 0.005;
  const bNegOne = Math.abs(b + 1) < 0.005;

  const shiftPart = hZero
    ? 'x'
    : h > 0
      ? `(x - ${formatNum(h, 2)})`
      : `(x + ${formatNum(Math.abs(h), 2)})`;

  if (bOne) return shiftPart;
  if (bNegOne) return `-${shiftPart}`;
  return `${formatNum(b, 2)}${shiftPart}`;
}

/** Build a clean KaTeX equation string for g(x) = a * f(b(x - h)) + k. */
export function buildTransformEquationTex(
  id: ParentFunctionId,
  params: TransformParams,
): string {
  const { a, b, h, k } = params;
  const aOne = Math.abs(a - 1) < 0.005;
  const aNegOne = Math.abs(a + 1) < 0.005;
  const aPrefix = aOne ? '' : aNegOne ? '-' : `${formatNum(a, 2)}`;

  const inner = formatInnerInputTex(b, h);
  const hZero = Math.abs(h) < 0.005;
  const bOne = Math.abs(b - 1) < 0.005;
  const bareShift = hZero ? 'x' : h > 0 ? `x - ${formatNum(h, 2)}` : `x + ${formatNum(Math.abs(h), 2)}`;

  let coreTex: string;
  switch (id) {
    case 'parabola':
      coreTex = bOne && hZero ? 'x^2' : bOne ? `(${bareShift})^2` : `\\left(${inner}\\right)^2`;
      break;
    case 'abs':
      coreTex = bOne ? `|${bareShift}|` : `|${inner}|`;
      break;
    case 'sqrt':
      coreTex = bOne ? `\\sqrt{${bareShift}}` : `\\sqrt{${inner}}`;
      break;
    case 'sine':
      coreTex = bOne && hZero ? '\\sin(x)' : bOne ? `\\sin(${bareShift})` : `\\sin\\left(${inner}\\right)`;
      break;
  }

  const kZero = Math.abs(k) < 0.005;
  const kSuffix = kZero
    ? ''
    : k > 0
      ? ` + ${formatNum(k, 2)}`
      : ` - ${formatNum(Math.abs(k), 2)}`;

  return `g(x) = ${aPrefix}${coreTex}${kSuffix}`;
}
