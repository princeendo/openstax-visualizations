import { clamp } from '../shared/plot';
import {
  sampleHeightSurface,
  sortByDepth,
  type Camera3D,
  type SurfaceQuad,
  type Vec3,
} from '../shared/projection3d';

export type TangentPlanePresetId = 'elliptic-hill' | 'saddle-sheet' | 'sine-wave';

export interface TangentPlanePreset {
  id: TangentPlanePresetId;
  label: string;
  tex: string;
  fn: (x: number, y: number) => number;
  fx: (x: number, y: number) => number;
  fy: (x: number, y: number) => number;
  defaultX0: number;
  defaultY0: number;
  defaultDx: number;
  defaultDy: number;
  defaultZoom: number;
}

export interface TangentPlaneEvaluation {
  preset: TangentPlanePreset;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  x1: number;
  y1: number;
  z0: number;
  fx0: number;
  fy0: number;
  zExact: number;
  zLinear: number;
  deltaZ: number;
  dz: number;
  error: number;
  stepLength: number;
  gradNorm: number;
}

export interface TaggedSurfaceQuad extends SurfaceQuad {
  kind: 'surface' | 'plane';
}

export const BASE_COORD_MIN = -1.4;
export const BASE_COORD_MAX = 1.4;
export const STEP_MIN = -0.9;
export const STEP_MAX = 0.9;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 4;

export const TANGENT_PLANE_PRESETS: TangentPlanePreset[] = [
  {
    id: 'elliptic-hill',
    label: 'Elliptic Hill',
    tex: String.raw`f(x,y) = 2.4 - 0.35x^2 - 0.25y^2`,
    fn: (x, y) => 2.4 - 0.35 * x * x - 0.25 * y * y,
    fx: (x) => -0.7 * x,
    fy: (_x, y) => -0.5 * y,
    defaultX0: 0.8,
    defaultY0: 0.6,
    defaultDx: 0.6,
    defaultDy: 0.5,
    defaultZoom: 1,
  },
  {
    id: 'saddle-sheet',
    label: 'Saddle Sheet',
    tex: String.raw`f(x,y) = 0.45(x^2 - y^2)`,
    fn: (x, y) => 0.45 * (x * x - y * y),
    fx: (x) => 0.9 * x,
    fy: (_x, y) => -0.9 * y,
    defaultX0: 0.7,
    defaultY0: -0.5,
    defaultDx: 0.55,
    defaultDy: 0.45,
    defaultZoom: 1,
  },
  {
    id: 'sine-wave',
    label: 'Sine Wave',
    tex: String.raw`f(x,y) = 1.1\sin(0.9x)\cos(0.8y)`,
    fn: (x, y) => 1.1 * Math.sin(0.9 * x) * Math.cos(0.8 * y),
    fx: (x, y) => 0.99 * Math.cos(0.9 * x) * Math.cos(0.8 * y),
    fy: (x, y) => -0.88 * Math.sin(0.9 * x) * Math.sin(0.8 * y),
    defaultX0: 0.4,
    defaultY0: 0.3,
    defaultDx: 0.6,
    defaultDy: 0.5,
    defaultZoom: 1,
  },
];

export function getTangentPlanePreset(id: TangentPlanePresetId): TangentPlanePreset {
  return TANGENT_PLANE_PRESETS.find((preset) => preset.id === id) ?? TANGENT_PLANE_PRESETS[0];
}

export function clampTangentPlaneInputs(
  x0: number,
  y0: number,
  dx: number,
  dy: number,
  zoom: number,
) {
  return {
    x0: clamp(x0, BASE_COORD_MIN, BASE_COORD_MAX),
    y0: clamp(y0, BASE_COORD_MIN, BASE_COORD_MAX),
    dx: clamp(dx, STEP_MIN, STEP_MAX),
    dy: clamp(dy, STEP_MIN, STEP_MAX),
    zoom: clamp(zoom, ZOOM_MIN, ZOOM_MAX),
  };
}

export function evaluateTangentPlane(
  presetId: TangentPlanePresetId,
  x0: number,
  y0: number,
  dx: number,
  dy: number,
): TangentPlaneEvaluation {
  const preset = getTangentPlanePreset(presetId);
  const cx0 = clamp(x0, BASE_COORD_MIN, BASE_COORD_MAX);
  const cy0 = clamp(y0, BASE_COORD_MIN, BASE_COORD_MAX);
  const cdx = clamp(dx, STEP_MIN, STEP_MAX);
  const cdy = clamp(dy, STEP_MIN, STEP_MAX);

  const x1 = cx0 + cdx;
  const y1 = cy0 + cdy;
  const z0 = preset.fn(cx0, cy0);
  const fx0 = preset.fx(cx0, cy0);
  const fy0 = preset.fy(cx0, cy0);

  const dz = fx0 * cdx + fy0 * cdy;
  const zLinear = z0 + dz;
  const zExact = preset.fn(x1, y1);
  const deltaZ = zExact - z0;
  const error = Math.abs(deltaZ - dz);

  return {
    preset,
    x0: cx0,
    y0: cy0,
    dx: cdx,
    dy: cdy,
    x1,
    y1,
    z0,
    fx0,
    fy0,
    zExact,
    zLinear,
    deltaZ,
    dz,
    error,
    stepLength: Math.hypot(cdx, cdy),
    gradNorm: Math.hypot(fx0, fy0),
  };
}

/**
 * Transform a world point (x, y, z) into zoomed local displacement coordinates
 * centered at P(x0, y0, z0), so magnifying zoom keeps tangent slopes invariant
 * while shrinking surface curvature as 1 / zoom.
 */
export function worldToZoomedLocal(point: Vec3, base: Vec3, zoom: number): Vec3 {
  return {
    x: (point.x - base.x) * zoom,
    y: (point.y - base.y) * zoom,
    z: (point.z - base.z) * zoom,
  };
}

export function buildLocalSurfaceAndPlaneQuads(
  presetId: TangentPlanePresetId,
  x0: number,
  y0: number,
  zoom: number,
  camera: Camera3D,
  surfaceHalfExtent = 2.1,
  planeHalfExtent = 1.75,
): TaggedSurfaceQuad[] {
  const preset = getTangentPlanePreset(presetId);
  const z0 = preset.fn(x0, y0);
  const fx0 = preset.fx(x0, y0);
  const fy0 = preset.fy(x0, y0);
  const safeZoom = Math.max(0.5, zoom);

  const surfaceLocalFn = (u: number, v: number): number => {
    const x = x0 + u / safeZoom;
    const y = y0 + v / safeZoom;
    return (preset.fn(x, y) - z0) * safeZoom;
  };

  const planeLocalFn = (u: number, v: number): number => fx0 * u + fy0 * v;

  const surfaceQuads: TaggedSurfaceQuad[] = sampleHeightSurface(
    surfaceLocalFn,
    [-surfaceHalfExtent, surfaceHalfExtent],
    [-surfaceHalfExtent, surfaceHalfExtent],
    18,
    18,
    camera,
    [-2.75, 2.75],
  ).map((q) => ({ ...q, kind: 'surface' }));

  const planeQuads: TaggedSurfaceQuad[] = sampleHeightSurface(
    planeLocalFn,
    [-planeHalfExtent, planeHalfExtent],
    [-planeHalfExtent, planeHalfExtent],
    8,
    8,
    camera,
    [-2.75, 2.75],
  ).map((q) => ({ ...q, kind: 'plane' }));

  return sortByDepth([...surfaceQuads, ...planeQuads]);
}

/** Compare equal-length displacements, one along +x, the other turned through angle degrees. */
export function directionPair(
  id: TangentPlanePresetId,
  x: number,
  y: number,
  r: number,
  angle: number,
) {
  return [0, angle].map((deg) => {
    const radians = (deg * Math.PI) / 180;
    const dx = r * Math.cos(radians);
    const dy = r * Math.sin(radians);
    const full = evaluateTangentPlane(id, x, y, dx, dy);
    const half = evaluateTangentPlane(id, x, y, dx / 2, dy / 2);
    return { full, half };
  });
}
