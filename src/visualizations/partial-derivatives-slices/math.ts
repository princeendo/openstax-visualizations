import {
  project3D,
  sortByDepth,
  type Camera3D,
  type Point2D,
  type SurfaceQuad,
  type Vec3,
} from '../shared/projection3d';

export type PartialPresetId = 'paraboloid-dip' | 'twisted-ridge' | 'saddle';
export type SliceMode = 'fx' | 'fy' | 'both';

export interface PartialPresetMeta {
  id: PartialPresetId;
  label: string;
  formulaTex: string;
  fxTex: string;
  fyTex: string;
  domainMin: number;
  domainMax: number;
  zRange: [number, number];
  note: string;
}

export const PARTIAL_PRESETS: PartialPresetMeta[] = [
  {
    id: 'paraboloid-dip',
    label: 'Paraboloid Dip 2 − 0.35(x² + y²)',
    formulaTex: String.raw`f(x, y) = 2 - 0.35(x^2 + y^2)`,
    fxTex: String.raw`f_x(x, y) = -0.7x`,
    fyTex: String.raw`f_y(x, y) = -0.7y`,
    domainMin: -2.2,
    domainMax: 2.2,
    zRange: [-1.8, 2.5],
    note: 'Notice that holding y = y₀ constant shifts the parabolic slice up or down, while its x-slope f_x = −0.7x depends only on x₀.',
  },
  {
    id: 'twisted-ridge',
    label: 'Twisted Ridge 0.4xy + 0.2sin(x)',
    formulaTex: String.raw`f(x, y) = 0.4xy + 0.2\sin(x)`,
    fxTex: String.raw`f_x(x, y) = 0.4y + 0.2\cos(x)`,
    fyTex: String.raw`f_y(x, y) = 0.4x`,
    domainMin: -2.2,
    domainMax: 2.2,
    zRange: [-2.4, 2.4],
    note: 'Changing y₀ tilts the x-slice via the 0.4xy twist term! At (x₀, y₀) = (0, −0.5), both f_x = 0 and f_y = 0 simultaneously.',
  },
  {
    id: 'saddle',
    label: 'Saddle 0.4(x² − y²)',
    formulaTex: String.raw`f(x, y) = 0.4(x^2 - y^2)`,
    fxTex: String.raw`f_x(x, y) = 0.8x`,
    fyTex: String.raw`f_y(x, y) = -0.8y`,
    domainMin: -2.2,
    domainMax: 2.2,
    zRange: [-2.2, 2.2],
    note: 'Along x, the slice curves upward like a bowl; along y, it arches downward like a hill—so f_x and f_y can easily have opposite signs.',
  },
];

export function getPartialPreset(id: PartialPresetId): PartialPresetMeta {
  return PARTIAL_PRESETS.find((p) => p.id === id) ?? PARTIAL_PRESETS[0];
}

export function evaluatePartialSurface(id: PartialPresetId, x: number, y: number): number {
  switch (id) {
    case 'paraboloid-dip':
      return 2 - 0.35 * (x * x + y * y);
    case 'twisted-ridge':
      return 0.4 * x * y + 0.2 * Math.sin(x);
    case 'saddle':
      return 0.4 * (x * x - y * y);
  }
}

export function evaluatePartialDerivatives(
  id: PartialPresetId,
  x: number,
  y: number,
): { z: number; fx: number; fy: number } {
  const z = evaluatePartialSurface(id, x, y);
  switch (id) {
    case 'paraboloid-dip':
      return { z, fx: -0.7 * x, fy: -0.7 * y };
    case 'twisted-ridge':
      return { z, fx: 0.4 * y + 0.2 * Math.cos(x), fy: 0.4 * x };
    case 'saddle':
      return { z, fx: 0.8 * x, fy: -0.8 * y };
  }
}

export function sampleXSliceCurve(
  id: PartialPresetId,
  y0: number,
  xMin: number,
  xMax: number,
  steps = 60,
): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / steps;
    pts.push({ x, y: y0, z: evaluatePartialSurface(id, x, y0) });
  }
  return pts;
}

export function sampleYSliceCurve(
  id: PartialPresetId,
  x0: number,
  yMin: number,
  yMax: number,
  steps = 60,
): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const y = yMin + ((yMax - yMin) * i) / steps;
    pts.push({ x: x0, y, z: evaluatePartialSurface(id, x0, y) });
  }
  return pts;
}

export function computeTangentSegment3D(
  id: PartialPresetId,
  x0: number,
  y0: number,
  direction: 'x' | 'y',
  baseSpan = 0.85,
): [Vec3, Vec3] {
  const { z, fx, fy } = evaluatePartialDerivatives(id, x0, y0);
  if (direction === 'x') {
    const step = baseSpan / Math.max(1, Math.abs(fx) * 0.55);
    return [
      { x: x0 - step, y: y0, z: z - fx * step },
      { x: x0 + step, y: y0, z: z + fx * step },
    ];
  }
  const step = baseSpan / Math.max(1, Math.abs(fy) * 0.55);
  return [
    { x: x0, y: y0 - step, z: z - fy * step },
    { x: x0, y: y0 + step, z: z + fy * step },
  ];
}

export interface TaggedPartialQuad {
  kind: 'surface' | 'plane-x' | 'plane-y';
  quad: SurfaceQuad;
  depth: number;
}

export function sampleVerticalSlicePlaneQuads(
  orientation: 'y-const' | 'x-const',
  fixedCoord: number,
  tRange: [number, number],
  zRange: [number, number],
  steps: number,
  camera: Camera3D,
): SurfaceQuad[] {
  const safeSteps = Math.max(2, Math.floor(steps));
  const [tMin, tMax] = tRange;
  const [zMin, zMax] = zRange;
  const dt = (tMax - tMin) / safeSteps;
  const dz = (zMax - zMin) / safeSteps;

  const makeVec = (t: number, z: number): Vec3 =>
    orientation === 'y-const' ? { x: t, y: fixedCoord, z } : { x: fixedCoord, y: t, z };

  const quads: SurfaceQuad[] = [];
  for (let i = 0; i < safeSteps; i += 1) {
    const t0 = tMin + i * dt;
    const t1 = t0 + dt;
    for (let j = 0; j < safeSteps; j += 1) {
      const z0 = zMin + j * dz;
      const z1 = z0 + dz;

      const w0 = makeVec(t0, z0);
      const w1 = makeVec(t1, z0);
      const w2 = makeVec(t1, z1);
      const w3 = makeVec(t0, z1);

      const p0 = project3D(w0, camera);
      const p1 = project3D(w1, camera);
      const p2 = project3D(w2, camera);
      const p3 = project3D(w3, camera);

      const screenPoints: [Point2D, Point2D, Point2D, Point2D] = [
        { x: p0.x, y: p0.y },
        { x: p1.x, y: p1.y },
        { x: p2.x, y: p2.y },
        { x: p3.x, y: p3.y },
      ];

      quads.push({
        points: [w0, w1, w2, w3],
        screenPoints,
        svgPoints: screenPoints.map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`).join(' '),
        depth: (p0.depth + p1.depth + p2.depth + p3.depth) / 4,
        zMid: (z0 + z1) / 2,
        shade: 0.5,
        u: (t0 + t1) / 2,
        v: (z0 + z1) / 2,
      });
    }
  }

  return sortByDepth(quads);
}

/** Vertical section through the held point during a quarter turn. */
export function rotatedSection(id: PartialPresetId, x: number, y: number, fraction: number) {
  const ux = Math.cos((fraction * Math.PI) / 2),
    uy = Math.sin((fraction * Math.PI) / 2);
  const start = Math.max((-2.2 - x) / ux, (-2.2 - y) / uy);
  const end = Math.min((2.2 - x) / ux, (2.2 - y) / uy);
  return Array.from({ length: 81 }, (_, i) => {
    const d = start + ((end - start) * i) / 80;
    const a = x + ux * d,
      b = y + uy * d;
    return { x: a, y: b, z: evaluatePartialSurface(id, a, b) };
  });
}
