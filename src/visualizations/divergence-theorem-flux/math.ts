import {
  add3,
  cross3,
  dot3,
  norm3,
  normalize3,
  project3D,
  scale3,
  sortByDepth,
  sub3,
  type Camera3D,
  type Point2D,
  type Vec3,
} from '../shared/projection3d';

export const SOLID_R_MIN = 0.6;
export const SOLID_R_MAX = 1.9;

export type SolidShape = 'cube' | 'sphere';
export type DivFieldId = 'expansion' | 'stretch' | 'vortex';

export interface DivFieldMeta {
  id: DivFieldId;
  label: string;
  fieldTex: string;
  divTex: string;
  exactDiv: number;
  description: string;
}

export interface CubeFaceBreakdown {
  label: string;
  flux: number;
}

export interface DivergenceEvaluation {
  shape: SolidShape;
  radius: number;
  volume: number;
  divergenceValue: number;
  volumeIntegralDiv: number;
  surfaceFlux: number;
  outwardFluxPart: number;
  inwardFluxPart: number;
  discrepancy: number;
  cubeFaces: CubeFaceBreakdown[];
}

export interface ShellQuad {
  svgPoints: string;
  depth: number;
  shade: number;
  normalFlux: number;
}

export interface ShellArrow {
  base: Vec3;
  tip: Vec3;
  normalFlux: number;
  depth: number;
}

export interface EdgeSegment3D {
  a: Vec3;
  b: Vec3;
  depth: number;
}

export const DIV_FIELDS: DivFieldMeta[] = [
  {
    id: 'expansion',
    label: 'Uniform Expansion',
    fieldTex: String.raw`\vec{F} = \langle x,\, y,\, z \rangle`,
    divTex: String.raw`\operatorname{div}\vec{F} = 1 + 1 + 1 = 3`,
    exactDiv: 3,
    description:
      'Pure outward radial source (div F = 3 everywhere): every unit of volume generates 3 units of outward flux, scaling as R³.',
  },
  {
    id: 'stretch',
    label: 'Axis Stretch',
    fieldTex: String.raw`\vec{F} = \langle 1.4x,\, -0.4y,\, 0.2z \rangle`,
    divTex: String.raw`\operatorname{div}\vec{F} = 1.4 - 0.4 + 0.2 = 1.2`,
    exactDiv: 1.2,
    description:
      'Strong outflow through ±x faces, gentle outflow through ±z, and steady inflow through ±y faces—netting +1.2 per unit volume.',
  },
  {
    id: 'vortex',
    label: 'Incompressible Vortex',
    fieldTex: String.raw`\vec{F} = \langle -y,\, x,\, 0.3 \rangle`,
    divTex: String.raw`\operatorname{div}\vec{F} = 0 + 0 + 0 = 0`,
    exactDiv: 0,
    description:
      'Zero divergence! Flow enters half the shell and exits the other half in exact balance, forcing net outward flux to 0.',
  },
];

const LIGHT_DIR = normalize3({ x: 0.45, y: 0.35, z: 0.82 });

export function getDivFieldMeta(id: DivFieldId): DivFieldMeta {
  return DIV_FIELDS.find((f) => f.id === id) ?? DIV_FIELDS[0];
}

export function evalDivField(fieldId: DivFieldId, p: Vec3): Vec3 {
  switch (fieldId) {
    case 'expansion':
      return { x: p.x, y: p.y, z: p.z };
    case 'stretch':
      return { x: 1.4 * p.x, y: -0.4 * p.y, z: 0.2 * p.z };
    case 'vortex':
      return { x: -p.y, y: p.x, z: 0.3 };
  }
}

export function evalDivergenceScalar(fieldId: DivFieldId, _p?: Vec3): number {
  return getDivFieldMeta(fieldId).exactDiv;
}

export function exactSolidVolume(shape: SolidShape, radius: number): number {
  if (shape === 'cube') {
    const side = 2 * radius;
    return side * side * side;
  }
  return (4 / 3) * Math.PI * radius * radius * radius;
}

function simpsonWeights(nEven: number): number[] {
  const w: number[] = [];
  for (let i = 0; i <= nEven; i += 1) {
    if (i === 0 || i === nEven) w.push(1);
    else if (i % 2 === 1) w.push(4);
    else w.push(2);
  }
  return w;
}

/**
 * Independently computes:
 * - Volume integral: triple integral of (div F) dV over solid E
 * - Surface flux: closed surface integral of (F . n) dS over boundary dE
 */
export function computeDivergenceEvaluation(
  fieldId: DivFieldId,
  shape: SolidShape,
  radius: number,
): DivergenceEvaluation {
  const divergenceValue = evalDivergenceScalar(fieldId);
  const volume = exactSolidVolume(shape, radius);

  if (shape === 'cube') {
    // Volume integral via 10x10x10 midpoint rule over [-R, R]^3
    const nVol = 10;
    const h = (2 * radius) / nVol;
    const dV = h * h * h;
    let volumeIntegralDiv = 0;

    for (let ix = 0; ix < nVol; ix += 1) {
      const x = -radius + (ix + 0.5) * h;
      for (let iy = 0; iy < nVol; iy += 1) {
        const y = -radius + (iy + 0.5) * h;
        for (let iz = 0; iz < nVol; iz += 1) {
          const z = -radius + (iz + 0.5) * h;
          volumeIntegralDiv += evalDivergenceScalar(fieldId, { x, y, z }) * dV;
        }
      }
    }

    // Surface flux over 6 faces via 12x12 midpoint rule per face
    const nFace = 12;
    const step = (2 * radius) / nFace;
    const dA = step * step;

    const faces: Array<{
      label: string;
      normal: Vec3;
      pointAt: (u: number, v: number) => Vec3;
    }> = [
      { label: '+x', normal: { x: 1, y: 0, z: 0 }, pointAt: (u, v) => ({ x: radius, y: u, z: v }) },
      {
        label: '-x',
        normal: { x: -1, y: 0, z: 0 },
        pointAt: (u, v) => ({ x: -radius, y: u, z: v }),
      },
      { label: '+y', normal: { x: 0, y: 1, z: 0 }, pointAt: (u, v) => ({ x: u, y: radius, z: v }) },
      {
        label: '-y',
        normal: { x: 0, y: -1, z: 0 },
        pointAt: (u, v) => ({ x: u, y: -radius, z: v }),
      },
      { label: '+z', normal: { x: 0, y: 0, z: 1 }, pointAt: (u, v) => ({ x: u, y: v, z: radius }) },
      {
        label: '-z',
        normal: { x: 0, y: 0, z: -1 },
        pointAt: (u, v) => ({ x: u, y: v, z: -radius }),
      },
    ];

    let surfaceFlux = 0;
    let outwardFluxPart = 0;
    let inwardFluxPart = 0;
    const cubeFaces: CubeFaceBreakdown[] = [];

    for (const face of faces) {
      let faceFlux = 0;
      for (let iu = 0; iu < nFace; iu += 1) {
        const u = -radius + (iu + 0.5) * step;
        for (let iv = 0; iv < nFace; iv += 1) {
          const v = -radius + (iv + 0.5) * step;
          const p = face.pointAt(u, v);
          const fn = dot3(evalDivField(fieldId, p), face.normal) * dA;
          faceFlux += fn;
          if (fn >= 0) outwardFluxPart += fn;
          else inwardFluxPart += fn;
        }
      }
      surfaceFlux += faceFlux;
      cubeFaces.push({ label: face.label, flux: faceFlux });
    }

    return {
      shape,
      radius,
      volume,
      divergenceValue,
      volumeIntegralDiv,
      surfaceFlux,
      outwardFluxPart,
      inwardFluxPart,
      discrepancy: Math.abs(surfaceFlux - volumeIntegralDiv),
      cubeFaces,
    };
  }

  // Sphere: volume integral via composite Simpson in (r, phi) and midpoint in theta
  const nR = 12;
  const nPhiVol = 24;
  const nThetaVol = 24;
  const dr = radius / nR;
  const dPhiVol = Math.PI / nPhiVol;
  const dThetaVol = (2 * Math.PI) / nThetaVol;
  const wR = simpsonWeights(nR);
  const wPhiVol = simpsonWeights(nPhiVol);

  let volumeIntegralDiv = 0;
  for (let ir = 0; ir <= nR; ir += 1) {
    const r = ir * dr;
    const wr = (dr / 3) * wR[ir];
    for (let ip = 0; ip <= nPhiVol; ip += 1) {
      const phi = ip * dPhiVol;
      const wp = (dPhiVol / 3) * wPhiVol[ip];
      const sinPhi = Math.sin(phi);
      for (let it = 0; it < nThetaVol; it += 1) {
        const theta = (it + 0.5) * dThetaVol;
        const p: Vec3 = {
          x: r * sinPhi * Math.cos(theta),
          y: r * sinPhi * Math.sin(theta),
          z: r * Math.cos(phi),
        };
        const dV = wr * wp * dThetaVol * r * r * sinPhi;
        volumeIntegralDiv += evalDivergenceScalar(fieldId, p) * dV;
      }
    }
  }

  // Sphere surface flux via composite Simpson in phi and midpoint in theta
  const nPhiSurf = 36;
  const nThetaSurf = 48;
  const dPhiSurf = Math.PI / nPhiSurf;
  const dThetaSurf = (2 * Math.PI) / nThetaSurf;
  const wPhiSurf = simpsonWeights(nPhiSurf);

  let surfaceFlux = 0;
  let outwardFluxPart = 0;
  let inwardFluxPart = 0;

  for (let ip = 0; ip <= nPhiSurf; ip += 1) {
    const phi = ip * dPhiSurf;
    const wp = (dPhiSurf / 3) * wPhiSurf[ip];
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    for (let it = 0; it < nThetaSurf; it += 1) {
      const theta = (it + 0.5) * dThetaSurf;
      const normal: Vec3 = {
        x: sinPhi * Math.cos(theta),
        y: sinPhi * Math.sin(theta),
        z: cosPhi,
      };
      const p = scale3(normal, radius);
      const dS = radius * radius * sinPhi * wp * dThetaSurf;
      const fn = dot3(evalDivField(fieldId, p), normal) * dS;
      surfaceFlux += fn;
      if (fn >= 0) outwardFluxPart += fn;
      else inwardFluxPart += fn;
    }
  }

  return {
    shape,
    radius,
    volume,
    divergenceValue,
    volumeIntegralDiv,
    surfaceFlux,
    outwardFluxPart,
    inwardFluxPart,
    discrepancy: Math.abs(surfaceFlux - volumeIntegralDiv),
    cubeFaces: [],
  };
}

export function sampleShellQuads(
  fieldId: DivFieldId,
  shape: SolidShape,
  radius: number,
  camera: Camera3D,
): ShellQuad[] {
  const quads: ShellQuad[] = [];

  if (shape === 'cube') {
    const steps = 4;
    const faces: Array<{
      normal: Vec3;
      pointAt: (u: number, v: number) => Vec3;
    }> = [
      { normal: { x: 1, y: 0, z: 0 }, pointAt: (u, v) => ({ x: radius, y: u, z: v }) },
      { normal: { x: -1, y: 0, z: 0 }, pointAt: (u, v) => ({ x: -radius, y: u, z: v }) },
      { normal: { x: 0, y: 1, z: 0 }, pointAt: (u, v) => ({ x: u, y: radius, z: v }) },
      { normal: { x: 0, y: -1, z: 0 }, pointAt: (u, v) => ({ x: u, y: -radius, z: v }) },
      { normal: { x: 0, y: 0, z: 1 }, pointAt: (u, v) => ({ x: u, y: v, z: radius }) },
      { normal: { x: 0, y: 0, z: -1 }, pointAt: (u, v) => ({ x: u, y: v, z: -radius }) },
    ];

    for (const face of faces) {
      const lambert = Math.abs(dot3(face.normal, LIGHT_DIR));
      const shade = 0.2 + lambert * 0.7;

      for (let i = 0; i < steps; i += 1) {
        const u0 = -radius + (2 * radius * i) / steps;
        const u1 = -radius + (2 * radius * (i + 1)) / steps;
        for (let j = 0; j < steps; j += 1) {
          const v0 = -radius + (2 * radius * j) / steps;
          const v1 = -radius + (2 * radius * (j + 1)) / steps;

          const corners = [
            face.pointAt(u0, v0),
            face.pointAt(u1, v0),
            face.pointAt(u1, v1),
            face.pointAt(u0, v1),
          ];
          const proj = corners.map((c) => project3D(c, camera));
          const depth = (proj[0].depth + proj[1].depth + proj[2].depth + proj[3].depth) / 4;

          const center = face.pointAt((u0 + u1) / 2, (v0 + v1) / 2);
          const normalFlux = dot3(evalDivField(fieldId, center), face.normal);

          const svgPoints = proj.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
          quads.push({ svgPoints, depth, shade, normalFlux });
        }
      }
    }
    return sortByDepth(quads);
  }

  // Sphere surface quads
  const phiSteps = 12;
  const thetaSteps = 24;
  const grid: Array<Array<{ world: Vec3; proj: Point2D; depth: number }>> = [];

  for (let ip = 0; ip <= phiSteps; ip += 1) {
    const phi = (ip / phiSteps) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const row: Array<{ world: Vec3; proj: Point2D; depth: number }> = [];
    for (let it = 0; it <= thetaSteps; it += 1) {
      const theta = (it / thetaSteps) * 2 * Math.PI;
      const world: Vec3 = {
        x: radius * sinPhi * Math.cos(theta),
        y: radius * sinPhi * Math.sin(theta),
        z: radius * cosPhi,
      };
      const proj = project3D(world, camera);
      row.push({ world, proj: { x: proj.x, y: proj.y }, depth: proj.depth });
    }
    grid.push(row);
  }

  for (let ip = 0; ip < phiSteps; ip += 1) {
    const phiMid = ((ip + 0.5) / phiSteps) * Math.PI;
    for (let it = 0; it < thetaSteps; it += 1) {
      const thetaMid = ((it + 0.5) / thetaSteps) * 2 * Math.PI;
      const a = grid[ip][it];
      const b = grid[ip + 1][it];
      const c = grid[ip + 1][it + 1];
      const d = grid[ip][it + 1];

      const normal: Vec3 = {
        x: Math.sin(phiMid) * Math.cos(thetaMid),
        y: Math.sin(phiMid) * Math.sin(thetaMid),
        z: Math.cos(phiMid),
      };
      const center = scale3(normal, radius);
      const normalFlux = dot3(evalDivField(fieldId, center), normal);

      const diag1 = sub3(c.world, a.world);
      const diag2 = sub3(d.world, b.world);
      const geomN = normalize3(cross3(diag1, diag2));
      const lambert = Math.abs(dot3(geomN, LIGHT_DIR));
      const shade = 0.2 + lambert * 0.7;

      const depth = (a.depth + b.depth + c.depth + d.depth) / 4;
      const svgPoints = [a.proj, b.proj, c.proj, d.proj]
        .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
        .join(' ');
      quads.push({ svgPoints, depth, shade, normalFlux });
    }
  }

  return sortByDepth(quads);
}

export function sampleCubeEdges(radius: number, camera: Camera3D): EdgeSegment3D[] {
  const r = radius;
  const corners: Vec3[] = [
    { x: -r, y: -r, z: -r },
    { x: r, y: -r, z: -r },
    { x: r, y: r, z: -r },
    { x: -r, y: r, z: -r },
    { x: -r, y: -r, z: r },
    { x: r, y: -r, z: r },
    { x: r, y: r, z: r },
    { x: -r, y: r, z: r },
  ];
  const pairs: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 4],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  return pairs.map(([i, j]) => {
    const a = corners[i];
    const b = corners[j];
    const pa = project3D(a, camera);
    const pb = project3D(b, camera);
    return { a, b, depth: (pa.depth + pb.depth) / 2 };
  });
}

export function sampleShellArrows(
  fieldId: DivFieldId,
  shape: SolidShape,
  radius: number,
  camera: Camera3D,
): ShellArrow[] {
  const anchors: Array<{ base: Vec3; normal: Vec3 }> = [];

  if (shape === 'cube') {
    const offset = 0.48 * radius;
    const coords = [-offset, offset];
    const specs: Array<{
      normal: Vec3;
      at: (u: number, v: number) => Vec3;
    }> = [
      { normal: { x: 1, y: 0, z: 0 }, at: (u, v) => ({ x: radius, y: u, z: v }) },
      { normal: { x: -1, y: 0, z: 0 }, at: (u, v) => ({ x: -radius, y: u, z: v }) },
      { normal: { x: 0, y: 1, z: 0 }, at: (u, v) => ({ x: u, y: radius, z: v }) },
      { normal: { x: 0, y: -1, z: 0 }, at: (u, v) => ({ x: u, y: -radius, z: v }) },
      { normal: { x: 0, y: 0, z: 1 }, at: (u, v) => ({ x: u, y: v, z: radius }) },
      { normal: { x: 0, y: 0, z: -1 }, at: (u, v) => ({ x: u, y: v, z: -radius }) },
    ];
    for (const s of specs) {
      for (const u of coords) {
        for (const v of coords) {
          anchors.push({ base: s.at(u, v), normal: s.normal });
        }
      }
    }
  } else {
    const rings: Array<{ phi: number; count: number }> = [
      { phi: 0.08, count: 1 },
      { phi: Math.PI * 0.28, count: 6 },
      { phi: Math.PI * 0.5, count: 8 },
      { phi: Math.PI * 0.72, count: 6 },
      { phi: Math.PI - 0.08, count: 1 },
    ];
    for (const ring of rings) {
      const sinPhi = Math.sin(ring.phi);
      const cosPhi = Math.cos(ring.phi);
      for (let k = 0; k < ring.count; k += 1) {
        const theta = (k / ring.count) * 2 * Math.PI + (ring.count === 6 ? 0.25 : 0);
        const normal: Vec3 = {
          x: sinPhi * Math.cos(theta),
          y: sinPhi * Math.sin(theta),
          z: cosPhi,
        };
        anchors.push({ base: scale3(normal, radius), normal });
      }
    }
  }

  const arrows: ShellArrow[] = anchors.map(({ base, normal }) => {
    const field = evalDivField(fieldId, base);
    const normalFlux = dot3(field, normal);
    const mag = norm3(field);
    const visLen = mag < 1e-6 ? 0 : Math.min(0.76, Math.max(0.24, 0.34 * mag));
    const tip = add3(base, scale3(normalize3(field), visLen));
    const mid = scale3(add3(base, tip), 0.5);
    const midProj = project3D(mid, camera);
    return {
      base,
      tip,
      normalFlux,
      depth: midProj.depth,
    };
  });

  return sortByDepth(arrows);
}

// The three fields have z-independent side flux densities. Along a horizontal
// cut F_z is constant, so one sample gives the exact common-face integral.
export function splitCube(field: DivFieldId, cube: DivergenceEvaluation, cut: number) {
  if (cube.shape !== 'cube' || Math.abs(cut) >= cube.radius)
    throw new RangeError('Cut must lie inside the cube');
  const r = cube.radius,
    area = 4 * r * r;
  const endpoints = cube.cubeFaces.filter((f) => f.label.endsWith('z'));
  const sides = cube.cubeFaces
    .filter((f) => !f.label.endsWith('z'))
    .reduce((s, f) => s + f.flux, 0);
  const shared = area * evalDivField(field, { x: 0, y: 0, z: cut }).z;
  return [1, -1].map((sign) => {
    const depth = r + sign * cut;
    const outer =
      (sides * depth) / (2 * r) +
      endpoints.find((f) => f.label === (sign === 1 ? '-z' : '+z'))!.flux;
    return {
      outer,
      shared: sign * shared,
      source: area * depth * cube.divergenceValue,
      volume: area * depth,
    };
  });
}
