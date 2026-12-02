import {
  add3,
  cross3,
  dot3,
  norm3,
  normalize3,
  sampleParametricSurface,
  scale3,
  sub3,
  type Camera3D,
  type SurfaceQuad,
  type Vec3,
} from '../shared/projection3d';

export type LinesPlanesMode = 'plane-normal' | 'line-plane' | 'point-distance';

export interface PlaneBasis {
  nSafe: Vec3;
  nHat: Vec3;
  e1: Vec3;
  e2: Vec3;
  p0: Vec3;
}

export interface LinePlaneEvaluation {
  pointAtT: Vec3;
  nDotV: number;
  isParallel: boolean;
  liesInPlane: boolean;
  tInt: number | null;
  intersection: Vec3 | null;
  tMin: number;
  tMax: number;
  lineStart: Vec3;
  lineEnd: Vec3;
}

export interface PointPlaneEvaluation {
  p0: Vec3;
  q: Vec3;
  foot: Vec3;
  distance: number;
  signedDistance: number;
}

export function getSafeNormal(normal: Vec3): Vec3 {
  if (norm3(normal) < 1e-4) {
    return { x: 0, y: 0, z: 1 };
  }
  return normal;
}

export function computePlaneAnchor(normal: Vec3, d: number): Vec3 {
  const nSafe = getSafeNormal(normal);
  const nSq = dot3(nSafe, nSafe);
  return scale3(nSafe, d / nSq);
}

export function computePlaneBasis(normal: Vec3, d: number): PlaneBasis {
  const nSafe = getSafeNormal(normal);
  const nHat = normalize3(nSafe);
  const helper: Vec3 =
    Math.abs(nHat.z) < 0.88 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
  const e1 = normalize3(cross3(helper, nHat));
  const e2 = normalize3(cross3(nHat, e1));
  const p0 = computePlaneAnchor(nSafe, d);
  return { nSafe, nHat, e1, e2, p0 };
}

export function buildPlaneQuads(
  normal: Vec3,
  d: number,
  camera: Camera3D,
  halfExtent = 2.75,
  steps = 8,
): SurfaceQuad[] {
  const { p0, e1, e2 } = computePlaneBasis(normal, d);
  return sampleParametricSurface(
    (u, v) => add3(p0, add3(scale3(e1, u), scale3(e2, v))),
    [-halfExtent, halfExtent],
    [-halfExtent, halfExtent],
    steps,
    steps,
    camera,
  );
}

export function evaluateLinePlaneIntersection(
  normal: Vec3,
  d: number,
  r0: Vec3,
  v: Vec3,
  t: number,
): LinePlaneEvaluation {
  const nSafe = getSafeNormal(normal);
  const nDotV = dot3(nSafe, v);
  const isParallel = Math.abs(nDotV) < 1e-4;
  const offset0 = d - dot3(nSafe, r0);
  const liesInPlane = isParallel && Math.abs(offset0) < 1e-3;

  const tInt = isParallel ? null : offset0 / nDotV;
  const intersection = tInt !== null ? add3(r0, scale3(v, tInt)) : null;

  const tMin = Math.min(-2.8, t - 0.3, tInt !== null && Math.abs(tInt) < 5 ? tInt - 0.8 : -2.8);
  const tMax = Math.max(2.8, t + 0.3, tInt !== null && Math.abs(tInt) < 5 ? tInt + 0.8 : 2.8);

  return {
    pointAtT: add3(r0, scale3(v, t)),
    nDotV,
    isParallel,
    liesInPlane,
    tInt,
    intersection,
    tMin,
    tMax,
    lineStart: add3(r0, scale3(v, tMin)),
    lineEnd: add3(r0, scale3(v, tMax)),
  };
}

export function evaluatePointToPlane(
  normal: Vec3,
  d: number,
  q: Vec3,
): PointPlaneEvaluation {
  const nSafe = getSafeNormal(normal);
  const p0 = computePlaneAnchor(nSafe, d);
  const nLen = norm3(nSafe);
  const diff = sub3(q, p0);
  const numerator = dot3(nSafe, diff);
  const foot = sub3(q, scale3(nSafe, numerator / (nLen * nLen)));
  const signedDistance = numerator / nLen;
  return {
    p0,
    q,
    foot,
    distance: Math.abs(signedDistance),
    signedDistance,
  };
}

export function getCameraEye(camera: Camera3D): Vec3 {
  const cosYaw = Math.cos(camera.yaw);
  const sinYaw = Math.sin(camera.yaw);
  const cosPitch = Math.cos(camera.pitch);
  const sinPitch = Math.sin(camera.pitch);
  return {
    x: cosPitch * cosYaw,
    y: cosPitch * sinYaw,
    z: sinPitch,
  };
}

export function isPointInFrontOfPlane(
  point: Vec3,
  normal: Vec3,
  d: number,
  camera: Camera3D,
): boolean {
  const { nHat, p0 } = computePlaneBasis(normal, d);
  const eye = getCameraEye(camera);
  const eyeSide = dot3(eye, nHat);
  const pointSide = dot3(nHat, sub3(point, p0));
  if (Math.abs(pointSide) < 1e-6) return true;
  return eyeSide * pointSide >= 0;
}

export function buildRightAngleAtPoint(
  vertex: Vec3,
  dirA: Vec3,
  dirB: Vec3,
  size = 0.34,
): [Vec3, Vec3, Vec3] | null {
  if (norm3(dirA) < 1e-4 || norm3(dirB) < 1e-4) return null;
  const uA = scale3(normalize3(dirA), size);
  const uB = scale3(normalize3(dirB), size);
  const p1 = add3(vertex, uA);
  const p2 = add3(p1, uB);
  const p3 = add3(vertex, uB);
  return [p1, p2, p3];
}
