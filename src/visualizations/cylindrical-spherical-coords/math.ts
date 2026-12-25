import { clamp } from '../shared/plot';
import type { Vec3 } from '../shared/projection3d';

export type CoordViewMode = 'cylindrical' | 'spherical' | 'both';

export interface UnifiedPoint3D {
  x: number;
  y: number;
  z: number;
  r: number;
  theta: number;
  rho: number;
  phi: number;
}

export function wrapAngle(theta: number): number {
  const twoPi = Math.PI * 2;
  const mod = theta % twoPi;
  return mod < 0 ? mod + twoPi : mod;
}

export function fromCylindrical(r: number, theta: number, z: number): UnifiedPoint3D {
  const safeR = Math.max(0, r);
  const safeTheta = wrapAngle(theta);
  const x = safeR * Math.cos(safeTheta);
  const y = safeR * Math.sin(safeTheta);
  const rho = Math.hypot(safeR, z);
  const phi = rho > 1e-8 ? Math.acos(clamp(z / rho, -1, 1)) : 0;

  return {
    x,
    y,
    z,
    r: safeR,
    theta: safeTheta,
    rho,
    phi,
  };
}

export function fromSpherical(rho: number, theta: number, phi: number): UnifiedPoint3D {
  const safeRho = Math.max(0, rho);
  const safeTheta = wrapAngle(theta);
  const safePhi = clamp(phi, 0, Math.PI);
  const r = safePhi === Math.PI ? 0 : safeRho * Math.sin(safePhi);
  const z = safePhi === Math.PI / 2 ? 0 : safeRho * Math.cos(safePhi);
  const x = r === 0 ? 0 : r * Math.cos(safeTheta);
  const y = r === 0 ? 0 : r * Math.sin(safeTheta);

  return {
    x,
    y,
    z,
    r,
    theta: safeTheta,
    rho: safeRho,
    phi: safePhi,
  };
}

export function sampleHorizontalCircle(radius: number, z: number, segments = 64): Vec3[] {
  if (radius < 1e-4) return [];
  const pts: Vec3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = (Math.PI * 2 * i) / segments;
    pts.push({
      x: radius * Math.cos(a),
      y: radius * Math.sin(a),
      z,
    });
  }
  return pts;
}

export function sampleAzimuthArc(theta: number, radius = 0.72, segments = 28): Vec3[] {
  const safeTheta = wrapAngle(theta);
  if (safeTheta < 1e-3) return [];
  const pts: Vec3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = (safeTheta * i) / segments;
    pts.push({
      x: radius * Math.cos(a),
      y: radius * Math.sin(a),
      z: 0,
    });
  }
  return pts;
}

export function sampleMeridianArc(rho: number, theta: number, segments = 48): Vec3[] {
  if (rho < 1e-4) return [];
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const pts: Vec3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const phi = (Math.PI * i) / segments;
    const r = rho * Math.sin(phi);
    pts.push({
      x: r * cosT,
      y: r * sinT,
      z: rho * Math.cos(phi),
    });
  }
  return pts;
}

export function sampleZenithArc(phi: number, theta: number, radius = 0.78, segments = 24): Vec3[] {
  const safePhi = clamp(phi, 0, Math.PI);
  if (safePhi < 1e-3) return [];
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const pts: Vec3[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = (safePhi * i) / segments;
    const r = radius * Math.sin(a);
    pts.push({
      x: r * cosT,
      y: r * sinT,
      z: radius * Math.cos(a),
    });
  }
  return pts;
}

export function buildCylinderRibs(r: number, z: number): Array<[Vec3, Vec3]> {
  if (r < 0.05 || Math.abs(z) < 0.05) return [];
  const angles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
  return angles.map((a) => {
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    return [
      { x, y, z: 0 },
      { x, y, z },
    ];
  });
}

export function buildConeGenerators(rho: number, phi: number): Array<[Vec3, Vec3]> {
  if (rho < 0.1 || phi < 0.08 || phi > Math.PI - 0.08) return [];
  const r = rho * Math.sin(phi);
  const z = rho * Math.cos(phi);
  const angles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
  return angles.map((a) => [
    { x: 0, y: 0, z: 0 },
    { x: r * Math.cos(a), y: r * Math.sin(a), z },
  ]);
}

export const degree = Math.PI / 180;
export function dialAngle(x: number, y: number) {
  return Math.round(wrapAngle(Math.atan2(y, x)) / degree) % 360;
}
