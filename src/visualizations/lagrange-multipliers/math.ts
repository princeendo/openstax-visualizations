import { clamp, type PlotTransform, type ViewportBounds } from '../shared/plot';

export type LagrangePresetId = 'circle-linear' | 'ellipse-product' | 'line-distance';

export interface Point2 {
  x: number;
  y: number;
}

export interface ExtremumSolution {
  kind: 'max' | 'min';
  label: string;
  param: number;
  x: number;
  y: number;
  value: number;
  lambda: number;
}

export interface LagrangePresetMeta {
  id: LagrangePresetId;
  label: string;
  objectiveTex: string;
  constraintTex: string;
  paramLabel: string;
  paramMin: number;
  paramMax: number;
  paramStep: number;
  isClosedLoop: boolean;
  defaultParam: number;
  contourLevels: ReadonlyArray<number>;
  gradFVisScale: number;
  gradGVisScale: number;
  maxTangentForMeter: number;
  extrema: ReadonlyArray<ExtremumSolution>;
}

export interface LagrangeEvaluation {
  x: number;
  y: number;
  fVal: number;
  gVal: number;
  gradF: Point2;
  gradG: Point2;
  unitNormal: Point2;
  unitTangent: Point2;
  tangentComp: number;
  normalComp: number;
  tangentVec: Point2;
  normalVec: Point2;
  lambdaProj: number;
  collinearity: number; // |cos(angle)| in [0, 1]
  isExtremum: boolean;
  nearestKind: 'max' | 'min' | null;
}

// 1:1 isotropic viewport covering [-3.5, 3.5] x [-3.2, 3.2] on 800 x 550 SVG
export const LAGRANGE_VIEWPORT: ViewportBounds = {
  xMin: -4.6545,
  xMax: 4.6545,
  yMin: -3.2,
  yMax: 3.2,
};

export const TANGENCY_THRESHOLD = 0.08;

const SQRT2 = Math.SQRT2;
const SQRT5 = Math.sqrt(5);

export const LAGRANGE_PRESETS: ReadonlyArray<LagrangePresetMeta> = [
  {
    id: 'circle-linear',
    label: 'Linear on Circle',
    objectiveTex: String.raw`f(x,y) = x + 2y`,
    constraintTex: String.raw`x^2 + y^2 = 4`,
    paramLabel: 'Angle θ',
    paramMin: -Math.PI,
    paramMax: Math.PI,
    paramStep: 0.01,
    isClosedLoop: true,
    defaultParam: 0.28,
    contourLevels: [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5],
    gradFVisScale: 0.52,
    gradGVisScale: 0.28,
    maxTangentForMeter: SQRT5,
    extrema: [
      {
        kind: 'max',
        label: 'Max',
        param: Math.atan2(2, 1),
        x: 2 / SQRT5,
        y: 4 / SQRT5,
        value: 2 * SQRT5,
        lambda: SQRT5 / 4,
      },
      {
        kind: 'min',
        label: 'Min',
        param: Math.atan2(-2, -1),
        x: -2 / SQRT5,
        y: -4 / SQRT5,
        value: -2 * SQRT5,
        lambda: -SQRT5 / 4,
      },
    ],
  },
  {
    id: 'ellipse-product',
    label: 'Product on Ellipse',
    objectiveTex: String.raw`f(x,y) = x y`,
    constraintTex: String.raw`\frac{x^2}{4} + \frac{y^2}{2} = 1`,
    paramLabel: 'Angle θ',
    paramMin: -Math.PI,
    paramMax: Math.PI,
    paramStep: 0.01,
    isClosedLoop: true,
    defaultParam: 0.16,
    contourLevels: [-3, -2, -SQRT2, -0.8, -0.35, 0, 0.35, 0.8, SQRT2, 2, 3],
    gradFVisScale: 0.65,
    gradGVisScale: 0.82,
    maxTangentForMeter: 2.0,
    extrema: [
      {
        kind: 'max',
        label: 'Max 1',
        param: Math.PI / 4,
        x: SQRT2,
        y: 1,
        value: SQRT2,
        lambda: SQRT2,
      },
      {
        kind: 'max',
        label: 'Max 2',
        param: (-3 * Math.PI) / 4,
        x: -SQRT2,
        y: -1,
        value: SQRT2,
        lambda: SQRT2,
      },
      {
        kind: 'min',
        label: 'Min 1',
        param: (3 * Math.PI) / 4,
        x: -SQRT2,
        y: 1,
        value: -SQRT2,
        lambda: -SQRT2,
      },
      {
        kind: 'min',
        label: 'Min 2',
        param: -Math.PI / 4,
        x: SQRT2,
        y: -1,
        value: -SQRT2,
        lambda: -SQRT2,
      },
    ],
  },
  {
    id: 'line-distance',
    label: 'Closest Point to Line',
    objectiveTex: String.raw`f(x,y) = x^2 + y^2`,
    constraintTex: String.raw`x + y = 2`,
    paramLabel: 'Slide t',
    paramMin: -2.0,
    paramMax: 2.0,
    paramStep: 0.01,
    isClosedLoop: false,
    defaultParam: 1.05,
    contourLevels: [0.5, 1, 2, 3.5, 5, 7, 9, 12, 16],
    gradFVisScale: 0.25,
    gradGVisScale: 0.72,
    maxTangentForMeter: 5.7,
    extrema: [
      {
        kind: 'min',
        label: 'Global Min',
        param: 0,
        x: 1,
        y: 1,
        value: 2,
        lambda: 2,
      },
    ],
  },
];

export function getLagrangePreset(id: LagrangePresetId): LagrangePresetMeta {
  return LAGRANGE_PRESETS.find((p) => p.id === id) ?? LAGRANGE_PRESETS[0];
}

export function evalObjective(presetId: LagrangePresetId, x: number, y: number): number {
  switch (presetId) {
    case 'circle-linear':
      return x + 2 * y;
    case 'ellipse-product':
      return x * y;
    case 'line-distance':
      return x * x + y * y;
  }
}

export function evalConstraint(presetId: LagrangePresetId, x: number, y: number): number {
  switch (presetId) {
    case 'circle-linear':
      return x * x + y * y;
    case 'ellipse-product':
      return (x * x) / 4 + (y * y) / 2;
    case 'line-distance':
      return x + y;
  }
}

export function evalGradF(presetId: LagrangePresetId, x: number, y: number): Point2 {
  switch (presetId) {
    case 'circle-linear':
      return { x: 1, y: 2 };
    case 'ellipse-product':
      return { x: y, y: x };
    case 'line-distance':
      return { x: 2 * x, y: 2 * y };
  }
}

export function evalGradG(presetId: LagrangePresetId, x: number, y: number): Point2 {
  switch (presetId) {
    case 'circle-linear':
      return { x: 2 * x, y: 2 * y };
    case 'ellipse-product':
      return { x: x / 2, y };
    case 'line-distance':
      return { x: 1, y: 1 };
  }
}

export function pointOnConstraint(presetId: LagrangePresetId, param: number): Point2 {
  switch (presetId) {
    case 'circle-linear':
      return { x: 2 * Math.cos(param), y: 2 * Math.sin(param) };
    case 'ellipse-product':
      return { x: 2 * Math.cos(param), y: SQRT2 * Math.sin(param) };
    case 'line-distance': {
      const t = clamp(param, -2.0, 2.0);
      return { x: 1 + t, y: 1 - t };
    }
  }
}

export function projectWorldToConstraintParam(
  presetId: LagrangePresetId,
  wx: number,
  wy: number,
): number {
  switch (presetId) {
    case 'circle-linear':
      return Math.atan2(wy, wx);
    case 'ellipse-product':
      return Math.atan2(wy / SQRT2, wx / 2);
    case 'line-distance':
      return clamp(0.5 * (wx - wy), -2.0, 2.0);
  }
}

export function sampleConstraintCurve(presetId: LagrangePresetId, steps = 120): Point2[] {
  const meta = getLagrangePreset(presetId);
  const pts: Point2[] = [];
  const safeSteps = Math.max(8, Math.floor(steps));
  for (let i = 0; i <= safeSteps; i += 1) {
    const param = meta.paramMin + ((meta.paramMax - meta.paramMin) * i) / safeSteps;
    pts.push(pointOnConstraint(presetId, param));
  }
  return pts;
}

export function evaluateLagrangeAtParam(
  presetId: LagrangePresetId,
  param: number,
): LagrangeEvaluation {
  const meta = getLagrangePreset(presetId);
  const pt = pointOnConstraint(presetId, param);
  const fVal = evalObjective(presetId, pt.x, pt.y);
  const gVal = evalConstraint(presetId, pt.x, pt.y);
  const gradF = evalGradF(presetId, pt.x, pt.y);
  const gradG = evalGradG(presetId, pt.x, pt.y);

  const normG = Math.hypot(gradG.x, gradG.y);
  const unitNormal: Point2 =
    normG > 1e-12 ? { x: gradG.x / normG, y: gradG.y / normG } : { x: 1, y: 0 };
  const unitTangent: Point2 = { x: -unitNormal.y, y: unitNormal.x };

  const tangentComp = gradF.x * unitTangent.x + gradF.y * unitTangent.y;
  const normalComp = gradF.x * unitNormal.x + gradF.y * unitNormal.y;

  const tangentVec: Point2 = {
    x: tangentComp * unitTangent.x,
    y: tangentComp * unitTangent.y,
  };
  const normalVec: Point2 = {
    x: normalComp * unitNormal.x,
    y: normalComp * unitNormal.y,
  };

  const normG2 = gradG.x * gradG.x + gradG.y * gradG.y;
  const lambdaProj = normG2 > 1e-12 ? (gradF.x * gradG.x + gradF.y * gradG.y) / normG2 : 0;

  const normF = Math.hypot(gradF.x, gradF.y);
  const collinearity = normF > 1e-12 ? clamp(Math.abs(normalComp) / normF, 0, 1) : 1;

  const isExtremum = Math.abs(tangentComp) < TANGENCY_THRESHOLD;

  let nearestKind: 'max' | 'min' | null = null;
  if (isExtremum && meta.extrema.length > 0) {
    let bestDist = Infinity;
    for (const ex of meta.extrema) {
      const d = Math.hypot(pt.x - ex.x, pt.y - ex.y);
      if (d < bestDist) {
        bestDist = d;
        nearestKind = ex.kind;
      }
    }
  }

  return {
    x: pt.x,
    y: pt.y,
    fVal,
    gVal,
    gradF,
    gradG,
    unitNormal,
    unitTangent,
    tangentComp,
    normalComp,
    tangentVec,
    normalVec,
    lambdaProj,
    collinearity,
    isExtremum,
    nearestKind,
  };
}

function interpEdge(p1: Point2, v1: number, p2: Point2, v2: number): Point2 {
  const denom = v2 - v1;
  if (Math.abs(denom) < 1e-12) {
    return { x: 0.5 * (p1.x + p2.x), y: 0.5 * (p1.y + p2.y) };
  }
  const t = clamp(-v1 / denom, 0, 1);
  return {
    x: p1.x + t * (p2.x - p1.x),
    y: p1.y + t * (p2.y - p1.y),
  };
}

export function computeContourSegments(
  fn: (x: number, y: number) => number,
  bounds: ViewportBounds,
  level: number,
  nx = 54,
  ny = 40,
): Array<[Point2, Point2]> {
  const safeNx = Math.max(2, Math.floor(nx));
  const safeNy = Math.max(2, Math.floor(ny));

  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= safeNx; i += 1) {
    xs.push(bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / safeNx);
  }
  for (let j = 0; j <= safeNy; j += 1) {
    ys.push(bounds.yMin + ((bounds.yMax - bounds.yMin) * j) / safeNy);
  }

  const values: number[][] = [];
  for (let i = 0; i <= safeNx; i += 1) {
    const col: number[] = [];
    for (let j = 0; j <= safeNy; j += 1) {
      col.push(fn(xs[i], ys[j]) - level);
    }
    values.push(col);
  }

  const segments: Array<[Point2, Point2]> = [];

  for (let i = 0; i < safeNx; i += 1) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    for (let j = 0; j < safeNy; j += 1) {
      const y0 = ys[j];
      const y1 = ys[j + 1];

      const v0 = values[i][j];
      const v1 = values[i + 1][j];
      const v2 = values[i + 1][j + 1];
      const v3 = values[i][j + 1];

      if (
        !Number.isFinite(v0) ||
        !Number.isFinite(v1) ||
        !Number.isFinite(v2) ||
        !Number.isFinite(v3)
      ) {
        continue;
      }

      const code = (v0 > 0 ? 1 : 0) | (v1 > 0 ? 2 : 0) | (v2 > 0 ? 4 : 0) | (v3 > 0 ? 8 : 0);

      if (code === 0 || code === 15) continue;

      const p0: Point2 = { x: x0, y: y0 };
      const p1: Point2 = { x: x1, y: y0 };
      const p2: Point2 = { x: x1, y: y1 };
      const p3: Point2 = { x: x0, y: y1 };

      const edgePt = (edge: number): Point2 => {
        switch (edge) {
          case 0:
            return interpEdge(p0, v0, p1, v1);
          case 1:
            return interpEdge(p1, v1, p2, v2);
          case 2:
            return interpEdge(p3, v3, p2, v2);
          default:
            return interpEdge(p0, v0, p3, v3);
        }
      };

      const addPair = (eA: number, eB: number) => {
        segments.push([edgePt(eA), edgePt(eB)]);
      };

      switch (code) {
        case 1:
        case 14:
          addPair(3, 0);
          break;
        case 2:
        case 13:
          addPair(0, 1);
          break;
        case 3:
        case 12:
          addPair(3, 1);
          break;
        case 4:
        case 11:
          addPair(1, 2);
          break;
        case 6:
        case 9:
          addPair(0, 2);
          break;
        case 7:
        case 8:
          addPair(3, 2);
          break;
        case 5: {
          const center = fn(0.5 * (x0 + x1), 0.5 * (y0 + y1)) - level;
          if (center > 0) {
            addPair(3, 2);
            addPair(0, 1);
          } else {
            addPair(3, 0);
            addPair(1, 2);
          }
          break;
        }
        case 10: {
          const center = fn(0.5 * (x0 + x1), 0.5 * (y0 + y1)) - level;
          if (center > 0) {
            addPair(3, 0);
            addPair(1, 2);
          } else {
            addPair(3, 2);
            addPair(0, 1);
          }
          break;
        }
      }
    }
  }

  return segments;
}

export function buildContourSvgPath(
  segments: ReadonlyArray<[Point2, Point2]>,
  transform: PlotTransform,
): string {
  if (segments.length === 0) return '';
  const parts: string[] = [];
  for (const [a, b] of segments) {
    const ax = transform.toScreenX(a.x);
    const ay = transform.toScreenY(a.y);
    const bx = transform.toScreenX(b.x);
    const by = transform.toScreenY(b.y);
    parts.push(`M ${ax.toFixed(2)} ${ay.toFixed(2)} L ${bx.toFixed(2)} ${by.toFixed(2)}`);
  }
  return parts.join(' ');
}

// The lower graph uses the constraint parameter, not arc length.
export function traceSlope(id: LagrangePresetId, t: number) {
  const p = pointOnConstraint(id, t);
  const g = evalGradF(id, p.x, p.y);
  if (id === 'line-distance') return g.x - g.y;
  return -2 * Math.sin(t) * g.x + (id === 'ellipse-product' ? Math.SQRT2 : 2) * Math.cos(t) * g.y;
}
