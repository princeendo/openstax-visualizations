import {
  cross3,
  dot3,
  norm3,
  normalize3,
  project3D,
  sortByDepth,
  sub3,
  type Camera3D,
  type Point2D,
  type Vec3,
} from '../shared/projection3d';

export const BOUNDARY_RADIUS = 1.8;
export const DOME_H_MIN = 0.0;
export const DOME_H_MAX = 2.4;

export type StokesFieldId = 'swirling-rotator' | 'tilted-circulation';
export type BoundaryOrientation = 'ccw' | 'cw';

export interface StokesFieldMeta {
  id: StokesFieldId;
  label: string;
  fieldTex: string;
  curlTex: string;
  curlConst: Vec3;
  description: string;
}

export interface StokesEvaluation {
  domeHeight: number;
  orientation: BoundaryOrientation;
  surfaceArea: number;
  flatDiskArea: number;
  surfaceCurlFlux: number;
  horizontalCurlFlux: number;
  verticalCurlFlux: number;
  boundaryCirculation: number;
  discrepancy: number;
}

export interface DomeQuad {
  svgPoints: string;
  depth: number;
  shade: number;
  curlDotN: number;
}

export interface DomeSampleVector {
  pos: Vec3;
  unitNormal: Vec3;
  curl: Vec3;
  curlDotN: number;
}

export interface BoundaryArrowSample {
  pos: Vec3;
  tangentDir: Vec3;
  field: Vec3;
}

export const STOKES_FIELDS: StokesFieldMeta[] = [
  {
    id: 'swirling-rotator',
    label: 'Swirling Rotator',
    fieldTex: String.raw`\vec{F} = \langle -y,\, x,\, 0.4x \rangle`,
    curlTex: String.raw`\operatorname{curl}\vec{F} = \langle 0,\, -0.4,\, 2 \rangle`,
    curlConst: { x: 0, y: -0.4, z: 2 },
    description:
      'Strong vertical spin (curl_z = 2) with a steady horizontal tilt along -y that cancels across opposite sides of the dome.',
  },
  {
    id: 'tilted-circulation',
    label: 'Tilted Circulation',
    fieldTex: String.raw`\vec{F} = \langle -y + 0.5z,\, x,\, 0.3y \rangle`,
    curlTex: String.raw`\operatorname{curl}\vec{F} = \langle 0.3,\, 0.5,\, 2 \rangle`,
    curlConst: { x: 0.3, y: 0.5, z: 2 },
    description:
      'A tilted curl vector whose x and y components pierce one side of S_h positively and the opposite side negatively, leaving net flux 2πR².',
  },
];

const LIGHT_DIR = normalize3({ x: 0.45, y: 0.35, z: 0.82 });

export function getStokesFieldMeta(id: StokesFieldId): StokesFieldMeta {
  return STOKES_FIELDS.find((f) => f.id === id) ?? STOKES_FIELDS[0];
}

export function evalStokesField(fieldId: StokesFieldId, p: Vec3): Vec3 {
  switch (fieldId) {
    case 'swirling-rotator':
      return {
        x: -p.y,
        y: p.x,
        z: 0.4 * p.x,
      };
    case 'tilted-circulation':
      return {
        x: -p.y + 0.5 * p.z,
        y: p.x,
        z: 0.3 * p.y,
      };
  }
}

export function evalStokesCurl(fieldId: StokesFieldId, _p?: Vec3): Vec3 {
  return getStokesFieldMeta(fieldId).curlConst;
}

export function evalDomePoint(
  r: number,
  theta: number,
  h: number,
  radius = BOUNDARY_RADIUS,
): Vec3 {
  const ratio = r / radius;
  return {
    x: r * Math.cos(theta),
    y: r * Math.sin(theta),
    z: h * (1 - ratio * ratio),
  };
}

/**
 * Unnormalized surface element vector r_r x r_theta (or negated for CW orientation)
 * whose Euclidean norm |N_raw| * dr * dTheta equals surface area element dS.
 */
export function evalDomeNormalRaw(
  r: number,
  theta: number,
  h: number,
  orientation: BoundaryOrientation,
  radius = BOUNDARY_RADIUS,
): Vec3 {
  const sign = orientation === 'ccw' ? 1 : -1;
  const slopeFactor = (2 * h * r * r) / (radius * radius);
  return {
    x: sign * slopeFactor * Math.cos(theta),
    y: sign * slopeFactor * Math.sin(theta),
    z: sign * r,
  };
}

/**
 * Smooth unit normal vector on S_h (well-defined at apex r = 0).
 */
export function evalDomeUnitNormal(
  r: number,
  theta: number,
  h: number,
  orientation: BoundaryOrientation,
  radius = BOUNDARY_RADIUS,
): Vec3 {
  const sign = orientation === 'ccw' ? 1 : -1;
  const slope = (2 * h * r) / (radius * radius);
  return normalize3({
    x: sign * slope * Math.cos(theta),
    y: sign * slope * Math.sin(theta),
    z: sign,
  });
}

export function exactDomeSurfaceArea(
  h: number,
  radius = BOUNDARY_RADIUS,
): number {
  if (Math.abs(h) < 1e-8) {
    return Math.PI * radius * radius;
  }
  const r2 = radius * radius;
  const h2 = h * h;
  const term = Math.pow(1 + (4 * h2) / r2, 1.5) - 1;
  return ((Math.PI * r2 * r2) / (6 * h2)) * term;
}

/**
 * Computes BOTH sides of Stokes' Theorem independently via numerical quadrature:
 * - Surface integral: double integral of (curl F) . dS over the dome S_h
 * - Line integral: closed circulation integral of F . dr around the boundary C (z = 0, r = R)
 */
export function computeStokesEvaluation(
  fieldId: StokesFieldId,
  h: number,
  orientation: BoundaryOrientation,
  radius = BOUNDARY_RADIUS,
): StokesEvaluation {
  const rSteps = 32;
  const thetaSteps = 64;
  const dr = radius / rSteps;
  const dTheta = (2 * Math.PI) / thetaSteps;

  let surfaceArea = 0;
  let surfaceCurlFlux = 0;
  let horizontalCurlFlux = 0;
  let verticalCurlFlux = 0;

  for (let i = 0; i < rSteps; i += 1) {
    const r = (i + 0.5) * dr;
    for (let j = 0; j < thetaSteps; j += 1) {
      const theta = (j + 0.5) * dTheta;
      const p = evalDomePoint(r, theta, h, radius);
      const nRaw = evalDomeNormalRaw(r, theta, h, orientation, radius);
      const curl = evalStokesCurl(fieldId, p);
      const cellArea = norm3(nRaw) * dr * dTheta;

      surfaceArea += cellArea;
      const hFlux = (curl.x * nRaw.x + curl.y * nRaw.y) * dr * dTheta;
      const vFlux = curl.z * nRaw.z * dr * dTheta;
      horizontalCurlFlux += hFlux;
      verticalCurlFlux += vFlux;
      surfaceCurlFlux += hFlux + vFlux;
    }
  }

  // Independent line integral around boundary C: r(theta) = <R cos theta, R sin theta, 0>
  const lineSteps = 160;
  const dLineTheta = (2 * Math.PI) / lineSteps;
  const sign = orientation === 'ccw' ? 1 : -1;
  let boundaryCirculation = 0;

  for (let k = 0; k < lineSteps; k += 1) {
    const theta = (k + 0.5) * dLineTheta;
    const p: Vec3 = {
      x: radius * Math.cos(theta),
      y: radius * Math.sin(theta),
      z: 0,
    };
    const tangent: Vec3 = {
      x: -sign * radius * Math.sin(theta),
      y: sign * radius * Math.cos(theta),
      z: 0,
    };
    const field = evalStokesField(fieldId, p);
    boundaryCirculation += dot3(field, tangent) * dLineTheta;
  }

  return {
    domeHeight: h,
    orientation,
    surfaceArea,
    flatDiskArea: Math.PI * radius * radius,
    surfaceCurlFlux,
    horizontalCurlFlux,
    verticalCurlFlux,
    boundaryCirculation,
    discrepancy: Math.abs(surfaceCurlFlux - boundaryCirculation),
  };
}

export function sampleBoundaryCircle(
  steps = 96,
  radius = BOUNDARY_RADIUS,
): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * 2 * Math.PI;
    pts.push({
      x: radius * Math.cos(theta),
      y: radius * Math.sin(theta),
      z: 0,
    });
  }
  return pts;
}

export function sampleBoundaryArrows(
  fieldId: StokesFieldId,
  orientation: BoundaryOrientation,
  count = 6,
  radius = BOUNDARY_RADIUS,
): BoundaryArrowSample[] {
  const sign = orientation === 'ccw' ? 1 : -1;
  const out: BoundaryArrowSample[] = [];
  for (let i = 0; i < count; i += 1) {
    const theta = (i / count) * 2 * Math.PI + Math.PI / 12;
    const pos: Vec3 = {
      x: radius * Math.cos(theta),
      y: radius * Math.sin(theta),
      z: 0,
    };
    const tangentDir: Vec3 = {
      x: -sign * Math.sin(theta),
      y: sign * Math.cos(theta),
      z: 0,
    };
    out.push({
      pos,
      tangentDir,
      field: evalStokesField(fieldId, pos),
    });
  }
  return out;
}

export function sampleDomeQuads(
  fieldId: StokesFieldId,
  h: number,
  orientation: BoundaryOrientation,
  camera: Camera3D,
  rSteps = 10,
  thetaSteps = 32,
  radius = BOUNDARY_RADIUS,
): DomeQuad[] {
  const grid: Array<Array<{ world: Vec3; proj: Point2D; depth: number }>> = [];

  for (let i = 0; i <= rSteps; i += 1) {
    const r = (i / rSteps) * radius;
    const row: Array<{ world: Vec3; proj: Point2D; depth: number }> = [];
    for (let j = 0; j <= thetaSteps; j += 1) {
      const theta = (j / thetaSteps) * 2 * Math.PI;
      const world = evalDomePoint(r, theta, h, radius);
      const proj = project3D(world, camera);
      row.push({ world, proj: { x: proj.x, y: proj.y }, depth: proj.depth });
    }
    grid.push(row);
  }

  const quads: DomeQuad[] = [];
  for (let i = 0; i < rSteps; i += 1) {
    const rMid = ((i + 0.5) / rSteps) * radius;
    for (let j = 0; j < thetaSteps; j += 1) {
      const thetaMid = ((j + 0.5) / thetaSteps) * 2 * Math.PI;
      const a = grid[i][j];
      const b = grid[i + 1][j];
      const c = grid[i + 1][j + 1];
      const d = grid[i][j + 1];

      const diag1 = sub3(c.world, a.world);
      const diag2 = sub3(d.world, b.world);
      const geomN = normalize3(cross3(diag1, diag2));
      const lambert = Math.abs(dot3(geomN, LIGHT_DIR));
      const shade = 0.18 + lambert * 0.72;

      const unitN = evalDomeUnitNormal(rMid, thetaMid, h, orientation, radius);
      const curl = evalStokesCurl(fieldId);
      const curlDotN = dot3(curl, unitN);

      const depth = (a.depth + b.depth + c.depth + d.depth) / 4;
      const svgPoints = [a.proj, b.proj, c.proj, d.proj]
        .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
        .join(' ');

      quads.push({ svgPoints, depth, shade, curlDotN });
    }
  }

  return sortByDepth(quads);
}

export function sampleDomeVectors(
  fieldId: StokesFieldId,
  h: number,
  orientation: BoundaryOrientation,
  radius = BOUNDARY_RADIUS,
): DomeSampleVector[] {
  const samples: Array<{ r: number; theta: number }> = [{ r: 0, theta: 0 }];
  for (let k = 0; k < 4; k += 1) {
    samples.push({ r: 0.45 * radius, theta: (k / 4) * 2 * Math.PI + Math.PI / 4 });
  }
  for (let k = 0; k < 6; k += 1) {
    samples.push({ r: 0.78 * radius, theta: (k / 6) * 2 * Math.PI + 0.15 });
  }

  const curl = evalStokesCurl(fieldId);
  return samples.map(({ r, theta }) => {
    const pos = evalDomePoint(r, theta, h, radius);
    const unitNormal = evalDomeUnitNormal(r, theta, h, orientation, radius);
    return {
      pos,
      unitNormal,
      curl,
      curlDotN: dot3(curl, unitNormal),
    };
  });
}
