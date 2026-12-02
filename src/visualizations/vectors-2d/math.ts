import { clamp } from '../shared/plot';

export interface Vec2 {
  x: number;
  y: number;
}

export type Vector2DMode = 'parallelogram' | 'tip-to-tail' | 'difference';

export interface Vectors2DMetrics {
  uScaled: Vec2;
  sum: Vec2;
  diff: Vec2;
  uUnit: Vec2;
  uNorm: number;
  uScaledNorm: number;
  vNorm: number;
  sumNorm: number;
  diffNorm: number;
  angleRad: number | null;
  angleDeg: number | null;
  orthogonal: boolean;
  diagonalDelta: number;
}

export function add2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub2(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale2(v: Vec2, c: number): Vec2 {
  const x = v.x * c;
  const y = v.y * c;
  return {
    x: Object.is(x, -0) ? 0 : x,
    y: Object.is(y, -0) ? 0 : y,
  };
}

export function neg2(v: Vec2): Vec2 {
  return {
    x: v.x === 0 ? 0 : -v.x,
    y: v.y === 0 ? 0 : -v.y,
  };
}

export function dot2(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

export function norm2(v: Vec2): number {
  return Math.hypot(v.x, v.y);
}

export function unit2(v: Vec2): Vec2 {
  const n = norm2(v);
  if (n < 1e-9 || !Number.isFinite(n)) {
    return { x: 0, y: 0 };
  }
  return { x: v.x / n, y: v.y / n };
}

export function angleBetween2(a: Vec2, b: Vec2): number | null {
  const na = norm2(a);
  const nb = norm2(b);
  if (na < 1e-9 || nb < 1e-9) return null;
  const cosTheta = clamp(dot2(a, b) / (na * nb), -1, 1);
  return Math.acos(cosTheta);
}

export function isOrthogonal2(a: Vec2, b: Vec2, cosTol = 0.02): boolean {
  const na = norm2(a);
  const nb = norm2(b);
  if (na < 1e-9 || nb < 1e-9) return false;
  return Math.abs(dot2(a, b)) / (na * nb) <= cosTol;
}

export function clampVec2(
  v: Vec2,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
): Vec2 {
  return {
    x: clamp(v.x, xMin, xMax),
    y: clamp(v.y, yMin, yMax),
  };
}

export function computeVectors2DMetrics(
  u: Vec2,
  v: Vec2,
  c: number,
): Vectors2DMetrics {
  const uScaled = scale2(u, c);
  const sum = add2(uScaled, v);
  const diff = sub2(uScaled, v);
  const uUnit = unit2(u);

  const uNorm = norm2(u);
  const uScaledNorm = norm2(uScaled);
  const vNorm = norm2(v);
  const sumNorm = norm2(sum);
  const diffNorm = norm2(diff);

  const angleRad = angleBetween2(uScaled, v);
  const angleDeg = angleRad === null ? null : (angleRad * 180) / Math.PI;
  const orthogonal = isOrthogonal2(uScaled, v);
  const diagonalDelta = Math.abs(sumNorm - diffNorm);

  return {
    uScaled,
    sum,
    diff,
    uUnit,
    uNorm,
    uScaledNorm,
    vNorm,
    sumNorm,
    diffNorm,
    angleRad,
    angleDeg,
    orthogonal,
    diagonalDelta,
  };
}
