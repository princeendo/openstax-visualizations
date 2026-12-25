import type { PlotTransform } from '../shared/plot';
import type { Vec3 } from '../shared/projection3d';

export type ExtremaPresetId = 'quadratic' | 'two-point' | 'monkey-saddle' | 'quartic';

export type ClassificationId = 'local-min' | 'local-max' | 'saddle' | 'inconclusive';

export interface QuadraticParams {
  a: number;
  b: number;
  c: number;
}

export interface ExtremaPresetMeta {
  id: ExtremaPresetId;
  label: string;
  formulaTex: string;
  summary: string;
}

export interface HessianInfo {
  fx: number;
  fy: number;
  fxx: number;
  fyy: number;
  fxy: number;
  D: number;
}

export interface PrincipalDirections {
  k1: number;
  k2: number;
  dir1: [number, number];
  dir2: [number, number];
  angle: number;
}

export interface CriticalPointInfo {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  fxx: number;
  fyy: number;
  fxy: number;
  D: number;
  classification: ClassificationId;
  classificationLabel: string;
  k1: number;
  k2: number;
  dir1: [number, number];
  dir2: [number, number];
}

export interface Point2 {
  x: number;
  y: number;
}

export const SURFACE_DOMAIN_X: [number, number] = [-1.85, 1.85];
export const SURFACE_DOMAIN_Y: [number, number] = [-1.85, 1.85];
export const SURFACE_Z_CLAMP: [number, number] = [-2.55, 2.55];

export const CONTOUR_DOMAIN = {
  xMin: -2,
  xMax: 2,
  yMin: -2,
  yMax: 2,
} as const;

export const DEFAULT_QUADRATIC_PARAMS: QuadraticParams = {
  a: 1.2,
  b: 0,
  c: 0.9,
};

export const EXTREMA_PRESETS: ReadonlyArray<ExtremaPresetMeta> = [
  {
    id: 'quadratic',
    label: 'Quadratic Probe',
    formulaTex: String.raw`f(x,y) = \tfrac{1}{2}(a x^2 + 2 b x y + c y^2)`,
    summary: 'Tune pure curvatures a = f_xx, c = f_yy and cross-twist b = f_xy.',
  },
  {
    id: 'two-point',
    label: 'Two-Point Landscape',
    formulaTex: String.raw`f(x,y) = 0.28 x^3 - 0.85 x + 0.5 y^2 - 0.5 y`,
    summary: 'A saddle point and a local minimum coexist side-by-side.',
  },
  {
    id: 'quartic',
    label: 'Quartic bowl',
    formulaTex: 'f(x,y)=x^4+y^4',
    summary: 'Both fourth powers are nonnegative. Only the origin makes both zero.',
  },
  {
    id: 'monkey-saddle',
    label: 'Monkey saddle',
    formulaTex: String.raw`f(x,y) = 0.25(x^3 - 3 x y^2)`,
    summary: 'All second partials vanish at (0, 0), so D = 0 is inconclusive.',
  },
];

export function getExtremaPreset(id: ExtremaPresetId): ExtremaPresetMeta {
  return EXTREMA_PRESETS.find((p) => p.id === id) ?? EXTREMA_PRESETS[0];
}

export function evalSurface(
  presetId: ExtremaPresetId,
  x: number,
  y: number,
  quad: QuadraticParams = DEFAULT_QUADRATIC_PARAMS,
): number {
  switch (presetId) {
    case 'quadratic':
      return 0.5 * (quad.a * x * x + 2 * quad.b * x * y + quad.c * y * y);
    case 'two-point':
      return 0.28 * x * x * x - 0.85 * x + 0.5 * y * y - 0.5 * y;
    case 'quartic':
      return x ** 4 + y ** 4;
    case 'monkey-saddle':
      return 0.25 * (x * x * x - 3 * x * y * y);
  }
}

export function evalPartialsAndHessian(
  presetId: ExtremaPresetId,
  x: number,
  y: number,
  quad: QuadraticParams = DEFAULT_QUADRATIC_PARAMS,
): HessianInfo {
  let fx = 0;
  let fy = 0;
  let fxx = 0;
  let fyy = 0;
  let fxy = 0;

  switch (presetId) {
    case 'quadratic':
      fx = quad.a * x + quad.b * y;
      fy = quad.b * x + quad.c * y;
      fxx = quad.a;
      fyy = quad.c;
      fxy = quad.b;
      break;
    case 'two-point':
      fx = 0.84 * x * x - 0.85;
      fy = y - 0.5;
      fxx = 1.68 * x;
      fyy = 1;
      fxy = 0;
      break;
    case 'quartic':
      fx = 4 * x ** 3;
      fy = 4 * y ** 3;
      fxx = 12 * x * x;
      fyy = 12 * y * y;
      break;
    case 'monkey-saddle':
      fx = 0.75 * (x * x - y * y);
      fy = -1.5 * x * y;
      fxx = 1.5 * x;
      fyy = -1.5 * x;
      fxy = -1.5 * y;
      break;
  }

  const nz = (v: number) => (Math.abs(v) < 1e-15 || Object.is(v, -0) ? 0 : v);
  const D = fxx * fyy - fxy * fxy;

  return {
    fx: nz(fx),
    fy: nz(fy),
    fxx: nz(fxx),
    fyy: nz(fyy),
    fxy: nz(fxy),
    D: nz(D),
  };
}

export function classifyHessian(
  fxx: number,
  fyy: number,
  fxy: number,
  eps = 1e-4,
): {
  D: number;
  classification: ClassificationId;
  classificationLabel: string;
} {
  const D = fxx * fyy - fxy * fxy;
  if (Math.abs(D) <= eps) {
    return {
      D: Math.abs(D) < 1e-9 ? 0 : D,
      classification: 'inconclusive',
      classificationLabel: 'Inconclusive: D = 0',
    };
  }
  if (D < 0) {
    return {
      D,
      classification: 'saddle',
      classificationLabel: 'Saddle: D < 0',
    };
  }
  if (fxx > 0) {
    return {
      D,
      classification: 'local-min',
      classificationLabel: 'Local Min: D > 0, f_xx > 0',
    };
  }
  return {
    D,
    classification: 'local-max',
    classificationLabel: 'Local Max: D > 0, f_xx < 0',
  };
}

export function computePrincipalDirections(
  fxx: number,
  fyy: number,
  fxy: number,
): PrincipalDirections {
  const trace = fxx + fyy;
  const diff = fxx - fyy;
  const disc = Math.hypot(diff, 2 * fxy);
  const k1 = 0.5 * (trace + disc);
  const k2 = 0.5 * (trace - disc);

  const angle =
    Math.abs(fxy) < 1e-10 && Math.abs(diff) < 1e-10 ? 0 : 0.5 * Math.atan2(2 * fxy, diff);

  const c = Math.cos(angle);
  const s = Math.sin(angle);

  return {
    k1: Math.abs(k1) < 1e-10 ? 0 : k1,
    k2: Math.abs(k2) < 1e-10 ? 0 : k2,
    dir1: [c, s],
    dir2: [-s, c],
    angle,
  };
}

function buildCriticalPoint(
  id: string,
  label: string,
  presetId: ExtremaPresetId,
  x: number,
  y: number,
  quad: QuadraticParams,
): CriticalPointInfo {
  const z = evalSurface(presetId, x, y, quad);
  const hess = evalPartialsAndHessian(presetId, x, y, quad);
  const cls = classifyHessian(hess.fxx, hess.fyy, hess.fxy);
  const principal = computePrincipalDirections(hess.fxx, hess.fyy, hess.fxy);

  return {
    id,
    label,
    x,
    y,
    z,
    fxx: hess.fxx,
    fyy: hess.fyy,
    fxy: hess.fxy,
    D: cls.D,
    classification: cls.classification,
    classificationLabel: cls.classificationLabel,
    k1: principal.k1,
    k2: principal.k2,
    dir1: principal.dir1,
    dir2: principal.dir2,
  };
}

export function getCriticalPoints(
  presetId: ExtremaPresetId,
  quad: QuadraticParams = DEFAULT_QUADRATIC_PARAMS,
): CriticalPointInfo[] {
  switch (presetId) {
    case 'quadratic':
      return [buildCriticalPoint('origin', 'Origin (0, 0)', presetId, 0, 0, quad)];
    case 'two-point': {
      const xCrit = Math.sqrt(0.85 / 0.84);
      return [
        buildCriticalPoint('saddle', 'Saddle P1', presetId, -xCrit, 0.5, quad),
        buildCriticalPoint('min', 'Local Min P2', presetId, xCrit, 0.5, quad),
      ];
    }
    case 'quartic':
      return [buildCriticalPoint('quartic', 'Origin (0, 0)', presetId, 0, 0, quad)];
    case 'monkey-saddle':
      return [buildCriticalPoint('monkey', 'Monkey Saddle (0, 0)', presetId, 0, 0, quad)];
  }
}

export function samplePrincipalRib(
  presetId: ExtremaPresetId,
  cp: CriticalPointInfo,
  dir: [number, number],
  quad: QuadraticParams,
  halfSpan = 1.35,
  steps = 36,
  zLift = 0.03,
): Vec3[] {
  const pts: Vec3[] = [];
  const [ux, uy] = dir;
  const safeSteps = Math.max(4, Math.floor(steps));

  for (let i = 0; i <= safeSteps; i += 1) {
    const t = -halfSpan + (2 * halfSpan * i) / safeSteps;
    const x = cp.x + t * ux;
    const y = cp.y + t * uy;
    if (
      x < SURFACE_DOMAIN_X[0] ||
      x > SURFACE_DOMAIN_X[1] ||
      y < SURFACE_DOMAIN_Y[0] ||
      y > SURFACE_DOMAIN_Y[1]
    ) {
      pts.push({ x: Number.NaN, y: Number.NaN, z: Number.NaN });
      continue;
    }
    const z = evalSurface(presetId, x, y, quad);
    if (z < SURFACE_Z_CLAMP[0] || z > SURFACE_Z_CLAMP[1]) {
      pts.push({ x: Number.NaN, y: Number.NaN, z: Number.NaN });
      continue;
    }
    pts.push({ x, y, z: z + zLift });
  }
  return pts;
}

function interpEdge(p1: Point2, v1: number, p2: Point2, v2: number): Point2 {
  const denom = v2 - v1;
  if (Math.abs(denom) < 1e-12) {
    return { x: 0.5 * (p1.x + p2.x), y: 0.5 * (p1.y + p2.y) };
  }
  const t = Math.min(1, Math.max(0, -v1 / denom));
  return {
    x: p1.x + t * (p2.x - p1.x),
    y: p1.y + t * (p2.y - p1.y),
  };
}

/**
 * Marching-squares level contour segment extractor with center disambiguation
 * for saddle cells (cases 5 and 10).
 */
export function computeContourSegments(
  fn: (x: number, y: number) => number,
  xRange: [number, number],
  yRange: [number, number],
  level: number,
  nx = 40,
  ny = 40,
): Array<[Point2, Point2]> {
  const [xMin, xMax] = xRange;
  const [yMin, yMax] = yRange;
  const safeNx = Math.max(2, Math.floor(nx));
  const safeNy = Math.max(2, Math.floor(ny));

  const values: number[][] = [];
  const xs: number[] = [];
  const ys: number[] = [];

  for (let i = 0; i <= safeNx; i += 1) {
    xs.push(xMin + ((xMax - xMin) * i) / safeNx);
  }
  for (let j = 0; j <= safeNy; j += 1) {
    ys.push(yMin + ((yMax - yMin) * j) / safeNy);
  }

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

      const v0 = values[i][j]; // bottom-left
      const v1 = values[i + 1][j]; // bottom-right
      const v2 = values[i + 1][j + 1]; // top-right
      const v3 = values[i][j + 1]; // top-left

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

      // Edges: 0 = bottom (p0-p1), 1 = right (p1-p2), 2 = top (p3-p2), 3 = left (p0-p3)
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
  offsetX = 0,
  offsetY = 0,
): string {
  if (segments.length === 0) return '';
  const parts: string[] = [];
  for (const [a, b] of segments) {
    const ax = offsetX + transform.toScreenX(a.x);
    const ay = offsetY + transform.toScreenY(a.y);
    const bx = offsetX + transform.toScreenX(b.x);
    const by = offsetY + transform.toScreenY(b.y);
    parts.push(`M ${ax.toFixed(2)} ${ay.toFixed(2)} L ${bx.toFixed(2)} ${by.toFixed(2)}`);
  }
  return parts.join(' ');
}

export const CONTOUR_LEVELS: ReadonlyArray<number> = [
  -2.0, -1.4, -0.9, -0.5, -0.2, 0, 0.2, 0.5, 0.9, 1.4, 2.0,
];
