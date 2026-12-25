import { clamp, type ViewportBounds } from '../shared/plot';

export type TransformPreset = 'linear' | 'polar' | 'parabolic';

export interface Vec2 {
  x: number;
  y: number;
}

export interface TransformParams {
  preset: TransformPreset;
  a: number;
  b: number;
}

export interface JacobianMatrix {
  xu: number;
  xv: number;
  yu: number;
  yv: number;
  det: number;
  absDet: number;
}

export interface ProbeCellEvaluation {
  u0: number;
  v0: number;
  du: number;
  dv: number;
  origin: Vec2;
  tuVec: Vec2; // T_u * du
  tvVec: Vec2; // T_v * dv
  jacobian: JacobianMatrix;
  domainArea: number;
  parallelogramArea: number;
  warpedArea: number;
  sourceCorners: Vec2[];
  imageCorners: Vec2[];
  parallelogramCorners: [Vec2, Vec2, Vec2, Vec2];
  warpedBoundary: Vec2[];
}

export interface DomainConfig {
  uvBounds: ViewportBounds;
  xyBounds: ViewportBounds;
  uRange: [number, number];
  vRange: [number, number];
  uLines: number[];
  vLines: number[];
}

export function getDomainConfig(preset: TransformPreset): DomainConfig {
  // Pane size is 370 x 420 -> height/width = 1.135135
  const aspect = 420 / 370;

  if (preset === 'polar') {
    const uSpan = 2.8;
    const vSpan = uSpan * aspect;
    return {
      uvBounds: { xMin: 0.0, xMax: 2.8, yMin: -0.2, yMax: -0.2 + vSpan },
      xyBounds: { xMin: -2.8, xMax: 2.8, yMin: -1.2, yMax: -1.2 + 5.6 * aspect },
      uRange: [0.4, 2.6],
      vRange: [0.2, 2.5],
      uLines: [0.4, 0.95, 1.5, 2.05, 2.6],
      vLines: [0.2, 0.775, 1.35, 1.925, 2.5],
    };
  }

  if (preset === 'parabolic') {
    const uSpan = 3.2;
    const vSpan = uSpan * aspect;
    const xSpan = 4.6;
    const ySpan = xSpan * aspect;
    return {
      uvBounds: { xMin: -1.0, xMax: 2.2, yMin: -1.4, yMax: -1.4 + vSpan },
      xyBounds: { xMin: -2.0, xMax: 2.6, yMin: -2.4, yMax: -2.4 + ySpan },
      uRange: [0, 1.8],
      vRange: [0, 1.6],
      uLines: [0, 0.45, 0.9, 1.35, 1.8],
      vLines: [0, 0.4, 0.8, 1.2, 1.6],
    };
  }

  // linear
  const uSpan = 3.4;
  const vSpan = uSpan * aspect;
  const xSpan = 5.4;
  const ySpan = xSpan * aspect;
  return {
    uvBounds: { xMin: -1.2, xMax: 2.2, yMin: -1.4, yMax: -1.4 + vSpan },
    xyBounds: { xMin: -2.4, xMax: 3.0, yMin: -2.6, yMax: -2.6 + ySpan },
    uRange: [-0.8, 1.8],
    vRange: [-0.8, 1.8],
    uLines: [-0.8, -0.15, 0.5, 1.15, 1.8],
    vLines: [-0.8, -0.15, 0.5, 1.15, 1.8],
  };
}

export function evaluateTransform(u: number, v: number, params: TransformParams): Vec2 {
  switch (params.preset) {
    case 'linear':
      return {
        x: params.a * u + 0.6 * v,
        y: 0.3 * u + params.b * v,
      };
    case 'polar':
      return {
        x: u * Math.cos(v),
        y: u * Math.sin(v),
      };
    case 'parabolic':
      return {
        x: 0.35 * (u * u - v * v),
        y: 0.7 * u * v,
      };
  }
}

export function evaluateJacobian(u: number, v: number, params: TransformParams): JacobianMatrix {
  let xu = 0;
  let xv = 0;
  let yu = 0;
  let yv = 0;

  if (params.preset === 'linear') {
    xu = params.a;
    xv = 0.6;
    yu = 0.3;
    yv = params.b;
  } else if (params.preset === 'polar') {
    xu = Math.cos(v);
    xv = -u * Math.sin(v);
    yu = Math.sin(v);
    yv = u * Math.cos(v);
  } else {
    xu = 0.7 * u;
    xv = -0.7 * v;
    yu = 0.7 * v;
    yv = 0.7 * u;
  }

  const det = xu * yv - xv * yu;
  return {
    xu,
    xv,
    yu,
    yv,
    det,
    absDet: Math.abs(det),
  };
}

export function polygonArea(pts: ReadonlyArray<Vec2>): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

export function evaluateProbeCell(
  u0Raw: number,
  v0Raw: number,
  duRaw: number,
  dvRaw: number,
  params: TransformParams,
): ProbeCellEvaluation {
  const cfg = getDomainConfig(params.preset);
  const du = clamp(duRaw, 0.1, 0.7);
  const dv = clamp(dvRaw, 0.1, 0.7);
  const u0 = clamp(u0Raw, cfg.uRange[0], cfg.uRange[1] - du);
  const v0 = clamp(v0Raw, cfg.vRange[0], cfg.vRange[1] - dv);

  const origin = evaluateTransform(u0, v0, params);
  const jac = evaluateJacobian(u0, v0, params);

  const tuVec: Vec2 = { x: jac.xu * du, y: jac.yu * du };
  const tvVec: Vec2 = { x: jac.xv * dv, y: jac.yv * dv };

  const p0 = origin;
  const p1 = { x: origin.x + tuVec.x, y: origin.y + tuVec.y };
  const p2 = { x: origin.x + tuVec.x + tvVec.x, y: origin.y + tuVec.y + tvVec.y };
  const p3 = { x: origin.x + tvVec.x, y: origin.y + tvVec.y };

  const segs = 14;
  const warpedBoundary: Vec2[] = [];
  for (let i = 0; i < segs; i += 1) {
    warpedBoundary.push(evaluateTransform(u0 + (du * i) / segs, v0, params));
  }
  for (let i = 0; i < segs; i += 1) {
    warpedBoundary.push(evaluateTransform(u0 + du, v0 + (dv * i) / segs, params));
  }
  for (let i = 0; i < segs; i += 1) {
    warpedBoundary.push(evaluateTransform(u0 + du - (du * i) / segs, v0 + dv, params));
  }
  for (let i = 0; i < segs; i += 1) {
    warpedBoundary.push(evaluateTransform(u0, v0 + dv - (dv * i) / segs, params));
  }

  const domainArea = du * dv;
  const parallelogramArea = jac.absDet * domainArea;
  const sourceCorners = [
    { x: u0, y: v0 },
    { x: u0 + du, y: v0 },
    { x: u0 + du, y: v0 + dv },
    { x: u0, y: v0 + dv },
  ];
  const imageCorners = sourceCorners.map((p) => evaluateTransform(p.x, p.y, params));
  // Integrate |det J| over the finite rectangle. Restrict the squaring map
  // to one quadrant to avoid counting the images of p and -p twice.
  const warpedArea =
    domainArea *
    (params.preset === 'linear'
      ? jac.absDet
      : params.preset === 'polar'
        ? u0 + du / 2
        : 0.49 * (u0 * u0 + u0 * du + (du * du) / 3 + v0 * v0 + v0 * dv + (dv * dv) / 3));

  return {
    u0,
    v0,
    du,
    dv,
    origin,
    tuVec,
    tvVec,
    jacobian: jac,
    domainArea,
    parallelogramArea,
    warpedArea,
    sourceCorners,
    imageCorners,
    parallelogramCorners: [p0, p1, p2, p3],
    warpedBoundary,
  };
}

export function sampleMappedGridLines(
  params: TransformParams,
  samplesPerLine = 32,
): { uConstCurves: Vec2[][]; vConstCurves: Vec2[][] } {
  const cfg = getDomainConfig(params.preset);
  const [uMin, uMax] = cfg.uRange;
  const [vMin, vMax] = cfg.vRange;

  const uConstCurves = cfg.uLines.map((u) => {
    const pts: Vec2[] = [];
    for (let i = 0; i <= samplesPerLine; i += 1) {
      const v = vMin + ((vMax - vMin) * i) / samplesPerLine;
      pts.push(evaluateTransform(u, v, params));
    }
    return pts;
  });

  const vConstCurves = cfg.vLines.map((v) => {
    const pts: Vec2[] = [];
    for (let i = 0; i <= samplesPerLine; i += 1) {
      const u = uMin + ((uMax - uMin) * i) / samplesPerLine;
      pts.push(evaluateTransform(u, v, params));
    }
    return pts;
  });

  return { uConstCurves, vConstCurves };
}
