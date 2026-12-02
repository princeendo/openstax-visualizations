import { clamp, type PlotTransform, type ViewportBounds } from '../shared/plot';
import {
  sampleHeightSurface,
  sampleParametricSurface,
  sortByDepth,
  type Camera3D,
  type SurfaceQuad,
  type Vec3,
} from '../shared/projection3d';

export type DirDerivPresetId =
  | 'gaussian-hill'
  | 'tilted-bowl'
  | 'saddle-pass'
  | 'twin-peaks';

export interface DirDerivPreset {
  id: DirDerivPresetId;
  label: string;
  tex: string;
  fn: (x: number, y: number) => number;
  fx: (x: number, y: number) => number;
  fy: (x: number, y: number) => number;
  contourLevels: number[];
  zRange: [number, number];
  defaultX0: number;
  defaultY0: number;
  defaultTheta: number;
}

export interface DirDerivEvaluation {
  preset: DirDerivPreset;
  x0: number;
  y0: number;
  z0: number;
  theta: number;
  ux: number;
  uy: number;
  fx: number;
  fy: number;
  gradNorm: number;
  gradAngle: number;
  directionalDeriv: number;
  angleDiff: number;
  cosDiff: number;
}

export interface TaggedDirQuad extends SurfaceQuad {
  kind: 'surface' | 'slice';
}

export interface ContourPathItem {
  level: number;
  path: string;
}

export const BASE_X_MIN = -1.4;
export const BASE_X_MAX = 1.4;
export const BASE_Y_MIN = -1.4;
export const BASE_Y_MAX = 1.4;
export const DOMAIN_HALF = 2.2;

export const DIR_DERIV_PRESETS: DirDerivPreset[] = [
  {
    id: 'gaussian-hill',
    label: 'Gaussian Hill',
    tex: String.raw`f(x,y) = 2.4\,e^{-0.45(x^2+y^2)}`,
    fn: (x, y) => 2.4 * Math.exp(-0.45 * (x * x + y * y)),
    fx: (x, y) => -2.16 * x * Math.exp(-0.45 * (x * x + y * y)),
    fy: (x, y) => -2.16 * y * Math.exp(-0.45 * (x * x + y * y)),
    contourLevels: [0.3, 0.6, 1.0, 1.4, 1.8, 2.2],
    zRange: [-0.2, 2.6],
    defaultX0: 0.85,
    defaultY0: 0.55,
    defaultTheta: 0.55,
  },
  {
    id: 'tilted-bowl',
    label: 'Tilted Bowl',
    tex: String.raw`f(x,y) = 0.32(x^2+y^2) + 0.45x - 0.30y + 0.6`,
    fn: (x, y) => 0.32 * (x * x + y * y) + 0.45 * x - 0.3 * y + 0.6,
    fx: (x) => 0.64 * x + 0.45,
    fy: (_x, y) => 0.64 * y - 0.3,
    contourLevels: [0.4, 0.8, 1.2, 1.7, 2.3, 3.0],
    zRange: [-0.2, 3.0],
    defaultX0: 0.6,
    defaultY0: -0.5,
    defaultTheta: 0.45,
  },
  {
    id: 'saddle-pass',
    label: 'Saddle Pass',
    tex: String.raw`f(x,y) = 0.42(x^2 - y^2) + 1.1`,
    fn: (x, y) => 0.42 * (x * x - y * y) + 1.1,
    fx: (x) => 0.84 * x,
    fy: (_x, y) => -0.84 * y,
    contourLevels: [-0.2, 0.3, 0.7, 1.1, 1.5, 1.9, 2.4],
    zRange: [-0.4, 2.6],
    defaultX0: 0.8,
    defaultY0: 0.6,
    defaultTheta: 0.2,
  },
  {
    id: 'twin-peaks',
    label: 'Twin Peaks',
    tex: String.raw`f(x,y) = 2.1e^{-0.7((x-0.9)^2+y^2)} + 1.7e^{-0.7((x+0.9)^2+(y-0.3)^2)}`,
    fn: (x, y) => {
      const a = 2.1 * Math.exp(-0.7 * ((x - 0.9) ** 2 + y * y));
      const b = 1.7 * Math.exp(-0.7 * ((x + 0.9) ** 2 + (y - 0.3) ** 2));
      return a + b;
    },
    fx: (x, y) => {
      const a = 2.1 * Math.exp(-0.7 * ((x - 0.9) ** 2 + y * y));
      const b = 1.7 * Math.exp(-0.7 * ((x + 0.9) ** 2 + (y - 0.3) ** 2));
      return -1.4 * (x - 0.9) * a - 1.4 * (x + 0.9) * b;
    },
    fy: (x, y) => {
      const a = 2.1 * Math.exp(-0.7 * ((x - 0.9) ** 2 + y * y));
      const b = 1.7 * Math.exp(-0.7 * ((x + 0.9) ** 2 + (y - 0.3) ** 2));
      return -1.4 * y * a - 1.4 * (y - 0.3) * b;
    },
    contourLevels: [0.3, 0.6, 1.0, 1.4, 1.8, 2.1],
    zRange: [-0.2, 2.4],
    defaultX0: 0.2,
    defaultY0: 0.5,
    defaultTheta: 0.4,
  },
];

export function getDirDerivPreset(id: DirDerivPresetId): DirDerivPreset {
  return DIR_DERIV_PRESETS.find((p) => p.id === id) ?? DIR_DERIV_PRESETS[0];
}

export function normalizeAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  let a = angle % twoPi;
  if (a < 0) a += twoPi;
  return a;
}

export function evaluateDirectionalDerivative(
  presetId: DirDerivPresetId,
  x0: number,
  y0: number,
  theta: number,
): DirDerivEvaluation {
  const preset = getDirDerivPreset(presetId);
  const cx = clamp(x0, BASE_X_MIN, BASE_X_MAX);
  const cy = clamp(y0, BASE_Y_MIN, BASE_Y_MAX);
  const normTheta = normalizeAngle(theta);
  const ux = Math.cos(normTheta);
  const uy = Math.sin(normTheta);

  const z0 = preset.fn(cx, cy);
  const fx = preset.fx(cx, cy);
  const fy = preset.fy(cx, cy);
  const gradNorm = Math.hypot(fx, fy);
  const gradAngle = gradNorm > 1e-8 ? normalizeAngle(Math.atan2(fy, fx)) : 0;

  const directionalDeriv = fx * ux + fy * uy;
  const rawDiff = Math.abs(normTheta - gradAngle);
  const angleDiff = rawDiff > Math.PI ? Math.PI * 2 - rawDiff : rawDiff;
  const cosDiff = gradNorm > 1e-8 ? clamp(directionalDeriv / gradNorm, -1, 1) : 0;

  return {
    preset,
    x0: cx,
    y0: cy,
    z0,
    theta: normTheta,
    ux,
    uy,
    fx,
    fy,
    gradNorm,
    gradAngle,
    directionalDeriv,
    angleDiff,
    cosDiff,
  };
}

export function clipLineToDomain(
  x0: number,
  y0: number,
  ux: number,
  uy: number,
  halfBox = DOMAIN_HALF,
): [number, number] {
  let sMin = -halfBox * 2;
  let sMax = halfBox * 2;

  if (Math.abs(ux) > 1e-8) {
    const t1 = (-halfBox - x0) / ux;
    const t2 = (halfBox - x0) / ux;
    sMin = Math.max(sMin, Math.min(t1, t2));
    sMax = Math.min(sMax, Math.max(t1, t2));
  }

  if (Math.abs(uy) > 1e-8) {
    const t1 = (-halfBox - y0) / uy;
    const t2 = (halfBox - y0) / uy;
    sMin = Math.max(sMin, Math.min(t1, t2));
    sMax = Math.min(sMax, Math.max(t1, t2));
  }

  if (sMin > sMax) {
    return [-0.5, 0.5];
  }
  return [sMin, sMax];
}

export function sampleSliceCurve3D(
  presetId: DirDerivPresetId,
  x0: number,
  y0: number,
  theta: number,
  steps = 48,
): Vec3[] {
  const preset = getDirDerivPreset(presetId);
  const ux = Math.cos(theta);
  const uy = Math.sin(theta);
  const [sMin, sMax] = clipLineToDomain(x0, y0, ux, uy, DOMAIN_HALF);

  const pts: Vec3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const s = sMin + ((sMax - sMin) * i) / steps;
    const x = x0 + s * ux;
    const y = y0 + s * uy;
    const z = preset.fn(x, y);
    pts.push({ x, y, z });
  }
  return pts;
}

export function buildSurfaceAndSliceQuads(
  presetId: DirDerivPresetId,
  x0: number,
  y0: number,
  theta: number,
  camera: Camera3D,
): TaggedDirQuad[] {
  const preset = getDirDerivPreset(presetId);
  const ux = Math.cos(theta);
  const uy = Math.sin(theta);
  const [sMin, sMax] = clipLineToDomain(x0, y0, ux, uy, DOMAIN_HALF);

  const surfaceQuads: TaggedDirQuad[] = sampleHeightSurface(
    preset.fn,
    [-DOMAIN_HALF, DOMAIN_HALF],
    [-DOMAIN_HALF, DOMAIN_HALF],
    16,
    16,
    camera,
    [-1.5, 3.2],
  ).map((q) => ({ ...q, kind: 'surface' }));

  const sliceQuads: TaggedDirQuad[] = sampleParametricSurface(
    (s, z) => ({
      x: x0 + s * ux,
      y: y0 + s * uy,
      z,
    }),
    [sMin, sMax],
    preset.zRange,
    12,
    6,
    camera,
  ).map((q) => ({ ...q, kind: 'slice' }));

  return sortByDepth([...surfaceQuads, ...sliceQuads]);
}

function interpEdge(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  va: number,
  vb: number,
  level: number,
): { x: number; y: number } {
  const denom = vb - va;
  const alpha = Math.abs(denom) < 1e-12 ? 0.5 : clamp((level - va) / denom, 0, 1);
  return {
    x: ax + alpha * (bx - ax),
    y: ay + alpha * (by - ay),
  };
}

export function buildLocalContours(
  fn: (x: number, y: number) => number,
  levels: ReadonlyArray<number>,
  bounds: ViewportBounds,
  transform: PlotTransform,
  gridSteps = 42,
): ContourPathItem[] {
  const nx = gridSteps;
  const ny = gridSteps;
  const dx = (bounds.xMax - bounds.xMin) / nx;
  const dy = (bounds.yMax - bounds.yMin) / ny;

  const values: number[][] = [];
  for (let i = 0; i <= nx; i += 1) {
    const x = bounds.xMin + i * dx;
    const col: number[] = [];
    for (let j = 0; j <= ny; j += 1) {
      const y = bounds.yMin + j * dy;
      col.push(fn(x, y));
    }
    values.push(col);
  }

  return levels.map((level) => {
    const segs: string[] = [];
    for (let i = 0; i < nx; i += 1) {
      const x0 = bounds.xMin + i * dx;
      const x1 = x0 + dx;
      for (let j = 0; j < ny; j += 1) {
        const y0 = bounds.yMin + j * dy;
        const y1 = y0 + dy;

        const v00 = values[i][j];
        const v10 = values[i + 1][j];
        const v11 = values[i + 1][j + 1];
        const v01 = values[i][j + 1];

        const code =
          (v00 >= level ? 1 : 0) |
          (v10 >= level ? 2 : 0) |
          (v11 >= level ? 4 : 0) |
          (v01 >= level ? 8 : 0);

        if (code === 0 || code === 15) continue;

        const e0 = () => interpEdge(x0, y0, x1, y0, v00, v10, level);
        const e1 = () => interpEdge(x1, y0, x1, y1, v10, v11, level);
        const e2 = () => interpEdge(x0, y1, x1, y1, v01, v11, level);
        const e3 = () => interpEdge(x0, y0, x0, y1, v00, v01, level);

        const pushSeg = (
          p1: { x: number; y: number },
          p2: { x: number; y: number },
        ) => {
          const sx1 = transform.toScreenX(p1.x).toFixed(1);
          const sy1 = transform.toScreenY(p1.y).toFixed(1);
          const sx2 = transform.toScreenX(p2.x).toFixed(1);
          const sy2 = transform.toScreenY(p2.y).toFixed(1);
          segs.push(`M ${sx1} ${sy1} L ${sx2} ${sy2}`);
        };

        switch (code) {
          case 1:
          case 14:
            pushSeg(e3(), e0());
            break;
          case 2:
          case 13:
            pushSeg(e0(), e1());
            break;
          case 3:
          case 12:
            pushSeg(e3(), e1());
            break;
          case 4:
          case 11:
            pushSeg(e1(), e2());
            break;
          case 5: {
            const vMid = (v00 + v10 + v11 + v01) / 4;
            if (vMid >= level) {
              pushSeg(e3(), e2());
              pushSeg(e0(), e1());
            } else {
              pushSeg(e3(), e0());
              pushSeg(e2(), e1());
            }
            break;
          }
          case 6:
          case 9:
            pushSeg(e0(), e2());
            break;
          case 7:
          case 8:
            pushSeg(e3(), e2());
            break;
          case 10: {
            const vMid = (v00 + v10 + v11 + v01) / 4;
            if (vMid >= level) {
              pushSeg(e3(), e0());
              pushSeg(e1(), e2());
            } else {
              pushSeg(e3(), e2());
              pushSeg(e0(), e1());
            }
            break;
          }
        }
      }
    }
    return { level, path: segs.join(' ') };
  });
}
