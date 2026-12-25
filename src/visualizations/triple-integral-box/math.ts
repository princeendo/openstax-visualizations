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

export type SolidPreset = 'tetrahedron' | 'dome' | 'block';
export type DensityMode = 'volume' | 'mass';

export interface SolidSummary {
  preset: SolidPreset;
  zMax: number;
  xMaxBase: number;
  volume: number;
  mass: number;
  zCentroidVolume: number;
  zCentroidMass: number;
  halfVolumeZ: number;
  massAboveHalfVol: number;
}

export const TETRA_L = 2.4;
export const DOME_H = 2.2;
export const DOME_K = 0.5;
export const BLOCK_S = 2.0;

const LIGHT_DIR = normalize3({ x: 0.45, y: 0.35, z: 0.82 });

export function densityFn(z: number, mode: DensityMode): number {
  if (mode === 'volume') return 1;
  return 1 + 0.5 * Math.max(0, z);
}

export function getSolidZMax(preset: SolidPreset): number {
  switch (preset) {
    case 'tetrahedron':
      return TETRA_L;
    case 'dome':
      return DOME_H;
    case 'block':
      return BLOCK_S;
  }
}

export function getSolidXMaxBase(preset: SolidPreset): number {
  switch (preset) {
    case 'tetrahedron':
      return TETRA_L;
    case 'dome':
      return Math.sqrt(DOME_H / DOME_K);
    case 'block':
      return BLOCK_S;
  }
}

export function getXMaxAtZ(preset: SolidPreset, z: number): number {
  if (z < 0) return 0;
  switch (preset) {
    case 'tetrahedron':
      return Math.max(0, TETRA_L - z);
    case 'dome':
      return z >= DOME_H ? 0 : Math.sqrt((DOME_H - z) / DOME_K);
    case 'block':
      return z <= BLOCK_S ? BLOCK_S : 0;
  }
}

export function getYMaxAt(preset: SolidPreset, x: number, z: number): number {
  if (x < 0 || z < 0) return 0;
  switch (preset) {
    case 'tetrahedron':
      return Math.max(0, TETRA_L - x - z);
    case 'dome': {
      const r2 = (DOME_H - z) / DOME_K - x * x;
      return r2 > 0 ? Math.sqrt(r2) : 0;
    }
    case 'block':
      return x <= BLOCK_S && z <= BLOCK_S ? BLOCK_S : 0;
  }
}

export function getZTopAt(preset: SolidPreset, x: number, y: number): number {
  if (x < 0 || y < 0) return 0;
  switch (preset) {
    case 'tetrahedron':
      return Math.max(0, TETRA_L - x - y);
    case 'dome':
      return Math.max(0, DOME_H - DOME_K * (x * x + y * y));
    case 'block':
      return x <= BLOCK_S && y <= BLOCK_S ? BLOCK_S : 0;
  }
}

export function getSliceArea(preset: SolidPreset, z: number): number {
  if (z < 0) return 0;
  switch (preset) {
    case 'tetrahedron':
      return z <= TETRA_L ? 0.5 * (TETRA_L - z) ** 2 : 0;
    case 'dome':
      return z <= DOME_H ? (Math.PI / 4) * ((DOME_H - z) / DOME_K) : 0;
    case 'block':
      return z <= BLOCK_S ? BLOCK_S * BLOCK_S : 0;
  }
}

export function getSolidSummary(preset: SolidPreset, mode: DensityMode): SolidSummary {
  const zMax = getSolidZMax(preset);
  const xMaxBase = getSolidXMaxBase(preset);

  let volume = 0;
  let intZ = 0;
  let intZ2 = 0;
  let halfVolumeZ = 0;

  if (preset === 'tetrahedron') {
    const L = TETRA_L;
    volume = L ** 3 / 6;
    intZ = L ** 4 / 24;
    intZ2 = L ** 5 / 60;
    halfVolumeZ = L * (1 - Math.cbrt(0.5));
  } else if (preset === 'dome') {
    const H = DOME_H;
    const k = DOME_K;
    volume = (Math.PI * H * H) / (8 * k);
    intZ = (Math.PI * H ** 3) / (24 * k);
    intZ2 = (Math.PI * H ** 4) / (48 * k);
    // V(0..z)/V = 1 - ((H-z)/H)^2 = 0.5 => H - z = H / sqrt(2)
    halfVolumeZ = H * (1 - Math.SQRT1_2);
  } else {
    const S = BLOCK_S;
    volume = S ** 3;
    intZ = (S * S * S * S) / 2;
    intZ2 = (S * S * S * S * S) / 3;
    halfVolumeZ = S / 2;
  }

  const mass = mode === 'volume' ? volume : volume + 0.5 * intZ;
  const momentZ = mode === 'volume' ? intZ : intZ + 0.5 * intZ2;
  const zCentroidVolume = intZ / volume;
  const zCentroidMass = momentZ / mass;

  // Mass strictly above halfVolumeZ (numeric integration over [halfVolumeZ, zMax] is exact for polynomials)
  const steps = 200;
  const dz = (zMax - halfVolumeZ) / steps;
  let massAboveHalfVol = 0;
  for (let i = 0; i < steps; i += 1) {
    const zMid = halfVolumeZ + (i + 0.5) * dz;
    massAboveHalfVol += getSliceArea(preset, zMid) * densityFn(zMid, mode) * dz;
  }

  return {
    preset,
    zMax,
    xMaxBase,
    volume,
    mass,
    zCentroidVolume,
    zCentroidMass,
    halfVolumeZ,
    massAboveHalfVol,
  };
}

export function sampleHorizontalSliceOutline(
  preset: SolidPreset,
  z: number,
  segments = 36,
): Vec3[] {
  const zClamped = clamp(z, 0, getSolidZMax(preset));
  if (preset === 'tetrahedron') {
    const span = Math.max(0, TETRA_L - zClamped);
    return [
      { x: 0, y: 0, z: zClamped },
      { x: span, y: 0, z: zClamped },
      { x: 0, y: span, z: zClamped },
    ];
  }
  if (preset === 'block') {
    return [
      { x: 0, y: 0, z: zClamped },
      { x: BLOCK_S, y: 0, z: zClamped },
      { x: BLOCK_S, y: BLOCK_S, z: zClamped },
      { x: 0, y: BLOCK_S, z: zClamped },
    ];
  }

  // Parabolic dome quarter-disk at height z
  const r = getXMaxAtZ('dome', zClamped);
  const pts: Vec3[] = [{ x: 0, y: 0, z: zClamped }];
  for (let i = 0; i <= segments; i += 1) {
    const theta = ((Math.PI / 2) * i) / segments;
    pts.push({
      x: r * Math.cos(theta),
      y: r * Math.sin(theta),
      z: zClamped,
    });
  }
  return pts;
}

export interface SolidEdge {
  points: Vec3[];
}

export function buildSolidWireframeEdges(preset: SolidPreset): SolidEdge[] {
  if (preset === 'tetrahedron') {
    const L = TETRA_L;
    const o: Vec3 = { x: 0, y: 0, z: 0 };
    const px: Vec3 = { x: L, y: 0, z: 0 };
    const py: Vec3 = { x: 0, y: L, z: 0 };
    const pz: Vec3 = { x: 0, y: 0, z: L };
    return [
      { points: [o, px] },
      { points: [o, py] },
      { points: [o, pz] },
      { points: [px, py] },
      { points: [px, pz] },
      { points: [py, pz] },
    ];
  }

  if (preset === 'block') {
    const S = BLOCK_S;
    const c000: Vec3 = { x: 0, y: 0, z: 0 };
    const c100: Vec3 = { x: S, y: 0, z: 0 };
    const c110: Vec3 = { x: S, y: S, z: 0 };
    const c010: Vec3 = { x: 0, y: S, z: 0 };
    const c001: Vec3 = { x: 0, y: 0, z: S };
    const c101: Vec3 = { x: S, y: 0, z: S };
    const c111: Vec3 = { x: S, y: S, z: S };
    const c011: Vec3 = { x: 0, y: S, z: S };
    return [
      { points: [c000, c100, c110, c010, c000] },
      { points: [c001, c101, c111, c011, c001] },
      { points: [c000, c001] },
      { points: [c100, c101] },
      { points: [c110, c111] },
      { points: [c010, c011] },
    ];
  }

  // Parabolic dome wireframe
  const R = getSolidXMaxBase('dome');
  const baseArc: Vec3[] = [];
  const xParabola: Vec3[] = [];
  const yParabola: Vec3[] = [];
  const midMeridian: Vec3[] = [];
  const steps = 32;

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const th = (Math.PI / 2) * t;
    baseArc.push({ x: R * Math.cos(th), y: R * Math.sin(th), z: 0 });
    const coord = R * t;
    const zParab = Math.max(0, DOME_H - DOME_K * coord * coord);
    xParabola.push({ x: coord, y: 0, z: zParab });
    yParabola.push({ x: 0, y: coord, z: zParab });
    const mr = R * t;
    midMeridian.push({
      x: mr * Math.SQRT1_2,
      y: mr * Math.SQRT1_2,
      z: Math.max(0, DOME_H - DOME_K * mr * mr),
    });
  }

  return [
    {
      points: [
        { x: 0, y: 0, z: 0 },
        { x: R, y: 0, z: 0 },
      ],
    },
    {
      points: [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: R, z: 0 },
      ],
    },
    {
      points: [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: DOME_H },
      ],
    },
    { points: baseArc },
    { points: xParabola },
    { points: yParabola },
    { points: midMeridian },
  ];
}

function makeQuad(
  a: Vec3,
  b: Vec3,
  c: Vec3,
  d: Vec3,
  camera: Camera3D,
  u: number,
  v: number,
): SurfaceQuad | null {
  const pa = project3D(a, camera);
  const pb = project3D(b, camera);
  const pc = project3D(c, camera);
  const pd = project3D(d, camera);

  const diag1 = sub3(c, a);
  const diag2 = sub3(d, b);
  const normal = normalize3(cross3(diag1, diag2));
  const lambert = Math.abs(dot3(normal, LIGHT_DIR));
  const shade = 0.22 + lambert * 0.7;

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

export function buildSolidShellQuads(preset: SolidPreset, camera: Camera3D): SurfaceQuad[] {
  const quads: SurfaceQuad[] = [];

  if (preset === 'tetrahedron') {
    const L = TETRA_L;
    const n = 7;
    // Subdivide triangle x+y+z=L in barycentric strips
    for (let i = 0; i < n; i += 1) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      for (let j = 0; j < n - i; j += 1) {
        const s0 = j / n;
        const s1 = (j + 1) / n;
        const p = (u: number, v: number): Vec3 => ({
          x: L * u,
          y: L * v,
          z: L * Math.max(0, 1 - u - v),
        });
        // Lower-left sub-cell or quad when available
        const a = p(t0, s0);
        const b = p(t1, s0);
        const d = p(t0, s1);
        const c = t1 + s1 <= 1 + 1e-9 ? p(t1, s1) : b;
        const q = makeQuad(a, b, c, d, camera, t0, s0);
        if (q) quads.push(q);
      }
    }
    return quads;
  }

  if (preset === 'block') {
    const S = BLOCK_S;
    const n = 3;
    const pushGridFace = (corner: (u: number, v: number) => Vec3) => {
      for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
          const u0 = (i / n) * S;
          const u1 = ((i + 1) / n) * S;
          const v0 = (j / n) * S;
          const v1 = ((j + 1) / n) * S;
          const q = makeQuad(
            corner(u0, v0),
            corner(u1, v0),
            corner(u1, v1),
            corner(u0, v1),
            camera,
            u0 / S,
            v0 / S,
          );
          if (q) quads.push(q);
        }
      }
    };
    pushGridFace((u, v) => ({ x: u, y: v, z: S }));
    pushGridFace((u, v) => ({ x: S, y: u, z: v }));
    pushGridFace((u, v) => ({ x: u, y: S, z: v }));
    return quads;
  }

  // Parabolic dome shell
  const R = getSolidXMaxBase('dome');
  const nr = 8;
  const nt = 12;
  for (let i = 0; i < nr; i += 1) {
    const r0 = (R * i) / nr;
    const r1 = (R * (i + 1)) / nr;
    const z0 = Math.max(0, DOME_H - DOME_K * r0 * r0);
    const z1 = Math.max(0, DOME_H - DOME_K * r1 * r1);
    for (let j = 0; j < nt; j += 1) {
      const th0 = ((Math.PI / 2) * j) / nt;
      const th1 = ((Math.PI / 2) * (j + 1)) / nt;
      const a: Vec3 = { x: r0 * Math.cos(th0), y: r0 * Math.sin(th0), z: z0 };
      const b: Vec3 = { x: r1 * Math.cos(th0), y: r1 * Math.sin(th0), z: z1 };
      const c: Vec3 = { x: r1 * Math.cos(th1), y: r1 * Math.sin(th1), z: z1 };
      const d: Vec3 = { x: r0 * Math.cos(th1), y: r0 * Math.sin(th1), z: z0 };
      const q = makeQuad(a, b, c, d, camera, i / nr, j / nt);
      if (q) quads.push(q);
    }
  }
  return quads;
}

// The first two bounds are independent of the horizontal comparison slice.
export function verticalStick(id: SolidPreset, u: number, v: number) {
  const x = clamp(u, 0, getSolidXMaxBase(id));
  const yMax = getYMaxAt(id, x, 0);
  const y = clamp(v, 0, yMax);
  const roof = getZTopAt(id, x, y);
  return { x, y, yMax, top: roof < 1e-12 ? 0 : roof };
}
