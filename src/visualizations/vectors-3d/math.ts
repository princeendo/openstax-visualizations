import { clamp } from '../shared/plot';
import { norm3, project3D, type Camera3D, type Vec3 } from '../shared/projection3d';

export interface Vector3DMetrics {
  xyNorm: number;
  norm: number;
  cosAlpha: number;
  cosBeta: number;
  cosGamma: number;
  alphaDeg: number | null;
  betaDeg: number | null;
  gammaDeg: number | null;
  cosSumSquares: number;
  octant: string;
}

export function classifyOctant(v: Vec3, eps = 1e-6): string {
  const sx = Math.abs(v.x) <= eps ? 0 : v.x > 0 ? 1 : -1;
  const sy = Math.abs(v.y) <= eps ? 0 : v.y > 0 ? 1 : -1;
  const sz = Math.abs(v.z) <= eps ? 0 : v.z > 0 ? 1 : -1;

  const nonZeroCount = (sx !== 0 ? 1 : 0) + (sy !== 0 ? 1 : 0) + (sz !== 0 ? 1 : 0);
  if (nonZeroCount === 0) return 'Origin (0, 0, 0)';
  if (nonZeroCount === 1) {
    if (sx !== 0) return 'x-axis';
    if (sy !== 0) return 'y-axis';
    return 'z-axis';
  }
  if (nonZeroCount === 2) {
    if (sz === 0) return 'xy-plane';
    if (sy === 0) return 'xz-plane';
    return 'yz-plane';
  }

  if (sz > 0) {
    if (sx > 0 && sy > 0) return 'Octant I (+, +, +)';
    if (sx < 0 && sy > 0) return 'Octant II (−, +, +)';
    if (sx < 0 && sy < 0) return 'Octant III (−, −, +)';
    return 'Octant IV (+, −, +)';
  }
  if (sx > 0 && sy > 0) return 'Octant V (+, +, −)';
  if (sx < 0 && sy > 0) return 'Octant VI (−, +, −)';
  if (sx < 0 && sy < 0) return 'Octant VII (−, −, −)';
  return 'Octant VIII (+, −, −)';
}

export function computeVector3DMetrics(v: Vec3): Vector3DMetrics {
  const xyNorm = Math.hypot(v.x, v.y);
  const norm = norm3(v);

  if (norm < 1e-9 || !Number.isFinite(norm)) {
    return {
      xyNorm: 0,
      norm: 0,
      cosAlpha: 0,
      cosBeta: 0,
      cosGamma: 0,
      alphaDeg: null,
      betaDeg: null,
      gammaDeg: null,
      cosSumSquares: 0,
      octant: classifyOctant(v),
    };
  }

  const cosAlpha = clamp(v.x / norm, -1, 1);
  const cosBeta = clamp(v.y / norm, -1, 1);
  const cosGamma = clamp(v.z / norm, -1, 1);

  return {
    xyNorm,
    norm,
    cosAlpha,
    cosBeta,
    cosGamma,
    alphaDeg: (Math.acos(cosAlpha) * 180) / Math.PI,
    betaDeg: (Math.acos(cosBeta) * 180) / Math.PI,
    gammaDeg: (Math.acos(cosGamma) * 180) / Math.PI,
    cosSumSquares: cosAlpha * cosAlpha + cosBeta * cosBeta + cosGamma * cosGamma,
    octant: classifyOctant(v),
  };
}

export function buildCoordinateBoxEdges(v: Vec3): Array<[Vec3, Vec3]> {
  const o: Vec3 = { x: 0, y: 0, z: 0 };
  const px: Vec3 = { x: v.x, y: 0, z: 0 };
  const py: Vec3 = { x: 0, y: v.y, z: 0 };
  const pz: Vec3 = { x: 0, y: 0, z: v.z };
  const pxy: Vec3 = { x: v.x, y: v.y, z: 0 };
  const pxz: Vec3 = { x: v.x, y: 0, z: v.z };
  const pyz: Vec3 = { x: 0, y: v.y, z: v.z };
  const pxyz: Vec3 = { x: v.x, y: v.y, z: v.z };

  return [
    // Bottom face (z = 0)
    [o, px],
    [px, pxy],
    [pxy, py],
    [py, o],
    // Top face (z = v.z)
    [pz, pxz],
    [pxz, pxyz],
    [pxyz, pyz],
    [pyz, pz],
    // Vertical pillars
    [o, pz],
    [px, pxz],
    [pxy, pxyz],
    [py, pyz],
  ];
}

export function buildRightAngleCorner3D(v: Vec3, size = 0.3): [Vec3, Vec3, Vec3] | null {
  const xyNorm = Math.hypot(v.x, v.y);
  const absZ = Math.abs(v.z);
  if (xyNorm < 0.25 || absZ < 0.25) return null;

  const s = Math.min(size, xyNorm * 0.4, absZ * 0.4);
  const ux = -v.x / xyNorm;
  const uy = -v.y / xyNorm;
  const sz = v.z > 0 ? 1 : -1;

  const corner: Vec3 = { x: v.x, y: v.y, z: 0 };
  const p1: Vec3 = { x: corner.x + ux * s, y: corner.y + uy * s, z: 0 };
  const p2: Vec3 = { x: corner.x + ux * s, y: corner.y + uy * s, z: sz * s };
  const p3: Vec3 = { x: corner.x, y: corner.y, z: sz * s };
  return [p1, p2, p3];
}

export function sampleGreatCircle3D(radius: number, plane: 'xy' | 'xz' | 'yz', steps = 72): Vec3[] {
  if (radius <= 1e-6) return [];
  const safeSteps = Math.max(12, Math.floor(steps));
  const pts: Vec3[] = [];
  for (let i = 0; i <= safeSteps; i += 1) {
    const t = (2 * Math.PI * i) / safeSteps;
    const c = radius * Math.cos(t);
    const s = radius * Math.sin(t);
    if (plane === 'xy') {
      pts.push({ x: c, y: s, z: 0 });
    } else if (plane === 'xz') {
      pts.push({ x: c, y: 0, z: s });
    } else {
      pts.push({ x: 0, y: c, z: s });
    }
  }
  return pts;
}

export const views = {
  '3D': { yaw: -1.05, pitch: 0.52 },
  Front: { yaw: -Math.PI / 2, pitch: 0 },
  Side: { yaw: 0, pitch: 0 },
  Top: { yaw: -Math.PI / 2, pitch: Math.PI / 2 },
};

/** Orthographic projections hide one coordinate exactly. Center the box unless
 * the opposite endpoint or the full sphere must fit around the origin. */
export function boxCamera(v: Vec3, yaw: number, pitch: number, centerOrigin: boolean): Camera3D {
  const unit = { yaw, pitch, cx: 0, cy: 0, scale: 1, distance: Infinity };
  const spans = buildCoordinateBoxEdges(v)
    .flat()
    .map((p) => project3D(p, unit));
  const extent = (axis: 'x' | 'y') => {
    const values = spans.map((p) => p[axis]);
    return Math.max(...values) - Math.min(...values);
  };
  const scale = centerOrigin
    ? 103 / Math.max(norm3(v), Math.sqrt(3) * 3.5)
    : Math.min(55, 278 / extent('x'), 206 / extent('y'));
  const midpoint = project3D(v, unit);
  return {
    ...unit,
    scale,
    cx: 160 - (centerOrigin ? 0 : (midpoint.x * scale) / 2),
    cy: 124 - (centerOrigin ? 0 : (midpoint.y * scale) / 2),
  };
}
