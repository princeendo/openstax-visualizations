import {
  cross3,
  dot3,
  normalize3,
  project3D,
  sub3,
  type Camera3D,
  type SurfaceQuad,
  type Vec3,
} from '../shared/projection3d';
import { clamp } from '../shared/plot';

export type VoxelMode = 'cylindrical' | 'spherical';

export interface CylindricalParams {
  r: number;
  theta: number;
  z: number;
  delta: number;
}

export interface SphericalParams {
  rho: number;
  theta: number;
  phi: number;
  delta: number;
}

export interface VoxelMetrics {
  jacobian: number;
  approxVolume: number;
  exactVolume: number;
  arcTheta: number;
  arcPhiOrZ: number;
  radialThickness: number;
  dr: number;
  dtheta: number;
  dThird: number;
}

const LIGHT_DIR = normalize3({ x: 0.45, y: 0.35, z: 0.82 });

export function cylindricalToCartesian(r: number, theta: number, z: number): Vec3 {
  return {
    x: r * Math.cos(theta),
    y: r * Math.sin(theta),
    z,
  };
}

export function sphericalToCartesian(rho: number, theta: number, phi: number): Vec3 {
  const sinPhi = Math.sin(phi);
  return {
    x: rho * sinPhi * Math.cos(theta),
    y: rho * sinPhi * Math.sin(theta),
    z: rho * Math.cos(phi),
  };
}

export function getCylindricalMetrics(p: CylindricalParams): VoxelMetrics {
  const r = clamp(p.r, 0.2, 3.2);
  const delta = clamp(p.delta, 0.15, 0.75);
  const dr = delta;
  const dtheta = delta * 0.65;
  const dz = delta;

  const rMid = r + 0.5 * dr;
  const jacobian = r;
  const approxVolume = r * dr * dtheta * dz;
  const exactVolume = 0.5 * ((r + dr) ** 2 - r ** 2) * dtheta * dz;

  return {
    jacobian,
    approxVolume,
    exactVolume,
    arcTheta: rMid * dtheta,
    arcPhiOrZ: dz,
    radialThickness: dr,
    dr,
    dtheta,
    dThird: dz,
  };
}

export function getSphericalIntervals(p: SphericalParams) {
  const rho = clamp(p.rho, 0.3, 3.2);
  const phi = clamp(p.phi, 0.08, Math.PI - 0.08);
  const delta = clamp(p.delta, 0.15, 0.75);
  const drho = delta;
  const dtheta = delta * 0.65;
  const targetDPhi = delta * 0.52;

  const phi0 = clamp(phi - 0.5 * targetDPhi, 0.02, Math.PI - 0.06);
  const phi1 = clamp(phi + 0.5 * targetDPhi, phi0 + 0.03, Math.PI - 0.02);
  const dphi = phi1 - phi0;
  const phiMid = 0.5 * (phi0 + phi1);

  return {
    rho0: rho,
    rho1: rho + drho,
    theta0: p.theta,
    theta1: p.theta + dtheta,
    phi0,
    phi1,
    phiMid,
    drho,
    dtheta,
    dphi,
  };
}

export function getSphericalMetrics(p: SphericalParams): VoxelMetrics {
  const iv = getSphericalIntervals(p);
  const sinPhi = Math.sin(iv.phiMid);
  const jacobian = iv.rho0 * iv.rho0 * sinPhi;
  const approxVolume = jacobian * iv.drho * iv.dphi * iv.dtheta;
  const exactVolume =
    ((iv.rho1 ** 3 - iv.rho0 ** 3) / 3) *
    (Math.cos(iv.phi0) - Math.cos(iv.phi1)) *
    iv.dtheta;

  return {
    jacobian,
    approxVolume,
    exactVolume,
    arcTheta: iv.rho0 * sinPhi * iv.dtheta,
    arcPhiOrZ: iv.rho0 * iv.dphi,
    radialThickness: iv.drho,
    dr: iv.drho,
    dtheta: iv.dtheta,
    dThird: iv.dphi,
  };
}

function makeQuad(
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  camera: Camera3D,
  u: number,
  v: number,
): SurfaceQuad {
  const pa = project3D(a, camera);
  const pb = project3D(b, camera);
  const pc = project3D(c, camera);
  const pd = project3D(d, camera);

  const diag1 = sub3(c, a);
  const diag2 = sub3(d, b);
  const normal = normalize3(cross3(diag1, diag2));
  const lambert = Math.abs(dot3(normal, LIGHT_DIR));
  const shade = 0.2 + lambert * 0.72;

  return {
    points: [a, b, c, d],
    screenPoints: [
      { x: pa.x, y: pa.y },
      { x: pb.x, y: pb.y },
      { x: pc.x, y: pc.y },
      { x: pd.x, y: pd.y },
    ],
    svgPoints: `${pa.x.toFixed(1)},${pa.y.toFixed(1)} ${pb.x.toFixed(1)},${pb.y.toFixed(1)} ${pc.x.toFixed(1)},${pc.y.toFixed(1)} ${pd.x.toFixed(1)},${pd.y.toFixed(1)}`,
    depth: (pa.depth + pb.depth + pc.depth + pd.depth) * 0.25,
    zMid: (a.z + b.z + c.z + d.z) * 0.25,
    shade,
    u,
    v,
  };
}

function samplePatch(
  fn: (u: number, v: number) => Vec3,
  uSteps: number,
  vSteps: number,
  camera: Camera3D,
): SurfaceQuad[] {
  const quads: SurfaceQuad[] = [];
  for (let i = 0; i < uSteps; i += 1) {
    const u0 = i / uSteps;
    const u1 = (i + 1) / uSteps;
    for (let j = 0; j < vSteps; j += 1) {
      const v0 = j / vSteps;
      const v1 = (j + 1) / vSteps;
      quads.push(
        makeQuad(fn(u0, v0), fn(u1, v0), fn(u1, v1), fn(u0, v1), camera, u0, v0),
      );
    }
  }
  return quads;
}

export function buildCylindricalVoxelQuads(
  p: CylindricalParams,
  camera: Camera3D,
): SurfaceQuad[] {
  const { dr, dtheta, dThird: dz } = getCylindricalMetrics(p);
  const r0 = clamp(p.r, 0.2, 3.2);
  const r1 = r0 + dr;
  const t0 = p.theta;
  const t1 = p.theta + dtheta;
  const z0 = p.z;
  const z1 = p.z + dz;

  const lerp = (a: number, b: number, s: number) => a + (b - a) * s;

  return [
    // Inner and outer curved walls
    ...samplePatch(
      (u, v) => cylindricalToCartesian(r0, lerp(t0, t1, u), lerp(z0, z1, v)),
      8,
      2,
      camera,
    ),
    ...samplePatch(
      (u, v) => cylindricalToCartesian(r1, lerp(t0, t1, u), lerp(z0, z1, v)),
      8,
      2,
      camera,
    ),
    // Bottom and top annular caps
    ...samplePatch(
      (u, v) => cylindricalToCartesian(lerp(r0, r1, u), lerp(t0, t1, v), z0),
      2,
      8,
      camera,
    ),
    ...samplePatch(
      (u, v) => cylindricalToCartesian(lerp(r0, r1, u), lerp(t0, t1, v), z1),
      2,
      8,
      camera,
    ),
    // Two radial flat walls
    ...samplePatch(
      (u, v) => cylindricalToCartesian(lerp(r0, r1, u), t0, lerp(z0, z1, v)),
      2,
      2,
      camera,
    ),
    ...samplePatch(
      (u, v) => cylindricalToCartesian(lerp(r0, r1, u), t1, lerp(z0, z1, v)),
      2,
      2,
      camera,
    ),
  ];
}

export function buildSphericalVoxelQuads(
  p: SphericalParams,
  camera: Camera3D,
): SurfaceQuad[] {
  const iv = getSphericalIntervals(p);
  const lerp = (a: number, b: number, s: number) => a + (b - a) * s;

  return [
    // Inner and outer spherical caps
    ...samplePatch(
      (u, v) =>
        sphericalToCartesian(iv.rho0, lerp(iv.theta0, iv.theta1, u), lerp(iv.phi0, iv.phi1, v)),
      6,
      6,
      camera,
    ),
    ...samplePatch(
      (u, v) =>
        sphericalToCartesian(iv.rho1, lerp(iv.theta0, iv.theta1, u), lerp(iv.phi0, iv.phi1, v)),
      6,
      6,
      camera,
    ),
    // Upper and lower conical walls
    ...samplePatch(
      (u, v) =>
        sphericalToCartesian(lerp(iv.rho0, iv.rho1, u), lerp(iv.theta0, iv.theta1, v), iv.phi0),
      3,
      6,
      camera,
    ),
    ...samplePatch(
      (u, v) =>
        sphericalToCartesian(lerp(iv.rho0, iv.rho1, u), lerp(iv.theta0, iv.theta1, v), iv.phi1),
      3,
      6,
      camera,
    ),
    // Two meridian walls
    ...samplePatch(
      (u, v) =>
        sphericalToCartesian(lerp(iv.rho0, iv.rho1, u), iv.theta0, lerp(iv.phi0, iv.phi1, v)),
      3,
      5,
      camera,
    ),
    ...samplePatch(
      (u, v) =>
        sphericalToCartesian(lerp(iv.rho0, iv.rho1, u), iv.theta1, lerp(iv.phi0, iv.phi1, v)),
      3,
      5,
      camera,
    ),
  ];
}

export function sampleCircleXY(radius: number, z: number, steps = 64): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const th = (Math.PI * 2 * i) / steps;
    pts.push({ x: radius * Math.cos(th), y: radius * Math.sin(th), z });
  }
  return pts;
}

export function sampleMeridianArc(rho: number, theta: number, steps = 48): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const phi = (Math.PI * i) / steps;
    pts.push(sphericalToCartesian(rho, theta, phi));
  }
  return pts;
}

export function sampleArcPoints(
  fn: (t: number) => Vec3,
  steps = 14,
): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    pts.push(fn(i / steps));
  }
  return pts;
}
