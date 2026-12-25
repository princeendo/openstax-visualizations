import { clamp } from '../shared/plot';
import {
  add3,
  cross3,
  dot3,
  norm3,
  normalize3,
  sampleParametricSurface,
  scale3,
  type Camera3D,
  type SurfaceQuad,
  type Vec3,
} from '../shared/projection3d';

export type CrossOrder = 'uv' | 'vu';
export type CrossPresetId = 'ortho-ij' | 'coplanar-xy' | 'tilted-skew' | 'parallel';

export interface CrossPreset {
  id: CrossPresetId;
  label: string;
  u: Vec3;
  v: Vec3;
}

export const CROSS_PRESETS: CrossPreset[] = [
  {
    id: 'tilted-skew',
    label: 'Tilted Skew',
    u: { x: 2.4, y: 0.4, z: 0.4 },
    v: { x: 0.6, y: 2.2, z: 0.8 },
  },
  {
    id: 'ortho-ij',
    label: 'Orthogonal i × j',
    u: { x: 1.0, y: 0.0, z: 0.0 },
    v: { x: 0.0, y: 1.0, z: 0.0 },
  },
  {
    id: 'coplanar-xy',
    label: 'Coplanar xy',
    u: { x: 2.2, y: 0.4, z: 0.0 },
    v: { x: 0.5, y: 2.0, z: 0.0 },
  },
  {
    id: 'parallel',
    label: 'Parallel Collinear',
    u: { x: 2.0, y: 1.0, z: 0.6 },
    v: { x: 1.0, y: 0.5, z: 0.3 },
  },
];

export interface CrossProductEvaluation {
  u: Vec3;
  v: Vec3;
  order: CrossOrder;
  w: Vec3;
  wDisplay: Vec3;
  displayScale: number;
  magU: number;
  magV: number;
  magW: number;
  theta: number;
  sinTheta: number;
  areaFromTrig: number;
  dotUW: number;
  dotVW: number;
  isCollinear: boolean;
  parallelogramCorners: [Vec3, Vec3, Vec3, Vec3];
}

export function getCrossPreset(id: CrossPresetId): CrossPreset {
  return CROSS_PRESETS.find((p) => p.id === id) ?? CROSS_PRESETS[0];
}

export function evaluateCrossProduct(
  u: Vec3,
  v: Vec3,
  order: CrossOrder,
  maxDisplayLength = 3.6,
): CrossProductEvaluation {
  const first = order === 'uv' ? u : v;
  const second = order === 'uv' ? v : u;
  const w = cross3(first, second);

  const magU = norm3(u);
  const magV = norm3(v);
  const magW = norm3(w);

  const dotUV = dot3(u, v);
  const cosTheta = magU > 1e-9 && magV > 1e-9 ? clamp(dotUV / (magU * magV), -1, 1) : 1;
  const theta = Math.acos(cosTheta);
  const sinTheta = Math.sin(theta);
  const areaFromTrig = magU * magV * sinTheta;

  const displayScale = magW > maxDisplayLength && magW > 1e-9 ? maxDisplayLength / magW : 1;
  const wDisplay = scale3(w, displayScale);

  return {
    u,
    v,
    order,
    w,
    wDisplay,
    displayScale,
    magU,
    magV,
    magW,
    theta,
    sinTheta,
    areaFromTrig,
    dotUW: dot3(u, w),
    dotVW: dot3(v, w),
    isCollinear: magW < 1e-4,
    parallelogramCorners: [{ x: 0, y: 0, z: 0 }, u, add3(u, v), v],
  };
}

export function buildParallelogramQuads(
  u: Vec3,
  v: Vec3,
  camera: Camera3D,
  steps = 6,
): SurfaceQuad[] {
  return sampleParametricSurface(
    (s, t) => add3(scale3(u, s), scale3(v, t)),
    [0, 1],
    [0, 1],
    steps,
    steps,
    camera,
  );
}

export function buildAngleArc3D(u: Vec3, v: Vec3, radius = 0.72, segments = 24): Vec3[] {
  const magU = norm3(u);
  const magV = norm3(v);
  if (magU < 1e-4 || magV < 1e-4) return [];

  const uHat = normalize3(u);
  const vHat = normalize3(v);
  const cosTheta = clamp(dot3(uHat, vHat), -1, 1);
  const theta = Math.acos(cosTheta);
  if (theta < 1e-3) return [];

  // Orthonormalize vHat against uHat inside span(u, v)
  const vPerpRaw = {
    x: vHat.x - cosTheta * uHat.x,
    y: vHat.y - cosTheta * uHat.y,
    z: vHat.z - cosTheta * uHat.z,
  };
  const vPerpNorm = norm3(vPerpRaw);
  if (vPerpNorm < 1e-5) return [];
  const e2 = scale3(vPerpRaw, 1 / vPerpNorm);

  const effectiveRadius = Math.min(radius, magU * 0.65, magV * 0.65);
  const pts: Vec3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = (theta * i) / segments;
    pts.push(
      add3(scale3(uHat, effectiveRadius * Math.cos(a)), scale3(e2, effectiveRadius * Math.sin(a))),
    );
  }
  return pts;
}

export function buildRightAngleSquare3D(
  dirA: Vec3,
  dirB: Vec3,
  size = 0.34,
): [Vec3, Vec3, Vec3] | null {
  const nA = norm3(dirA);
  const nB = norm3(dirB);
  if (nA < 1e-4 || nB < 1e-4) return null;

  const uA = normalize3(dirA);
  const uB = normalize3(dirB);
  const eff = Math.min(size, nA * 0.45, nB * 0.45);

  const p1 = scale3(uA, eff);
  const p3 = scale3(uB, eff);
  const p2 = add3(p1, p3);
  return [p1, p2, p3];
}

export function isVectorFacingCamera(v: Vec3, camera: Camera3D): boolean {
  const cosYaw = Math.cos(camera.yaw);
  const sinYaw = Math.sin(camera.yaw);
  const cosPitch = Math.cos(camera.pitch);
  const sinPitch = Math.sin(camera.pitch);

  const eye: Vec3 = {
    x: cosPitch * cosYaw,
    y: cosPitch * sinYaw,
    z: sinPitch,
  };
  return dot3(eye, v) >= 0;
}

export function altitudeFoot(u: Vec3, v: Vec3) {
  const direction = normalize3(u);
  return scale3(direction, dot3(v, direction));
}
