import {
  dot3,
  normalize3,
  project3D,
  scale3,
  sortByDepth,
  sub3,
  type Camera3D,
  type Point2D,
  type Vec3,
} from '../shared/projection3d';

export type RectPresetId = 'tilted-plane' | 'paraboloid-dome' | 'wavy-roof';
export type SampleRule = 'midpoint' | 'lower-left';
export type FubiniSliceMode = 'none' | 'x-slice' | 'y-slice';

export interface RectPresetMeta {
  id: RectPresetId;
  label: string;
  formulaTex: string;
  note: string;
  zMaxHint: number;
}

export const RECT_DOMAIN_MIN = -1.5;
export const RECT_DOMAIN_MAX = 1.5;

export const RECT_PRESETS: RectPresetMeta[] = [
  {
    id: 'tilted-plane',
    label: 'Tilted Plane',
    formulaTex: String.raw`f(x,y) = 1.2 + 0.4x + 0.3y`,
    note: 'On any linear plane, Midpoint sampling cancels positive and negative errors symmetrically inside every cell—making the Riemann sum exact for any m × n!',
    zMaxHint: 2.5,
  },
  {
    id: 'paraboloid-dome',
    label: 'Paraboloid Dome',
    formulaTex: String.raw`f(x,y) = 2.4 - 0.35(x^2 + y^2)`,
    note: 'Curved downward dome: coarse 2×2 boxes visibly leave stair-step gaps against the surface mesh, while 8×8 boxes hug the dome.',
    zMaxHint: 2.6,
  },
  {
    id: 'wavy-roof',
    label: 'Wavy Roof',
    formulaTex: String.raw`f(x,y) = 1.6 + 0.45\sin(x)\cos(y)`,
    note: 'Because sin(x) is odd on [−1.5, 1.5], every y-slice averages to 4.8 while x-slices oscillate—yet both iterated sums equal 14.4.',
    zMaxHint: 2.3,
  },
];

export function getRectPreset(id: RectPresetId): RectPresetMeta {
  return RECT_PRESETS.find((p) => p.id === id) ?? RECT_PRESETS[0];
}

export function evaluateRectSurface(preset: RectPresetId, x: number, y: number): number {
  switch (preset) {
    case 'tilted-plane':
      return 1.2 + 0.4 * x + 0.3 * y;
    case 'paraboloid-dome':
      return 2.4 - 0.35 * (x * x + y * y);
    case 'wavy-roof':
      return 1.6 + 0.45 * Math.sin(x) * Math.cos(y);
  }
}

export function exactRectIntegral(
  preset: RectPresetId,
  xMin = RECT_DOMAIN_MIN,
  xMax = RECT_DOMAIN_MAX,
  yMin = RECT_DOMAIN_MIN,
  yMax = RECT_DOMAIN_MAX,
): number {
  const dx = xMax - xMin;
  const dy = yMax - yMin;

  switch (preset) {
    case 'tilted-plane': {
      const ix = dx;
      const iy = dy;
      const ix2 = 0.5 * (xMax * xMax - xMin * xMin);
      const iy2 = 0.5 * (yMax * yMax - yMin * yMin);
      return 1.2 * ix * iy + 0.4 * ix2 * iy + 0.3 * ix * iy2;
    }
    case 'paraboloid-dome': {
      const ix3 = (xMax * xMax * xMax - xMin * xMin * xMin) / 3;
      const iy3 = (yMax * yMax * yMax - yMin * yMin * yMin) / 3;
      return 2.4 * dx * dy - 0.35 * (ix3 * dy + dx * iy3);
    }
    case 'wavy-roof': {
      const intSinX = -Math.cos(xMax) + Math.cos(xMin);
      const intCosY = Math.sin(yMax) - Math.sin(yMin);
      return 1.6 * dx * dy + 0.45 * intSinX * intCosY;
    }
  }
}

export function exactXSliceIntegral(
  preset: RectPresetId,
  x: number,
  yMin = RECT_DOMAIN_MIN,
  yMax = RECT_DOMAIN_MAX,
): number {
  const dy = yMax - yMin;
  switch (preset) {
    case 'tilted-plane':
      return (1.2 + 0.4 * x) * dy + 0.15 * (yMax * yMax - yMin * yMin);
    case 'paraboloid-dome':
      return (2.4 - 0.35 * x * x) * dy - (0.35 / 3) * (yMax * yMax * yMax - yMin * yMin * yMin);
    case 'wavy-roof':
      return 1.6 * dy + 0.45 * Math.sin(x) * (Math.sin(yMax) - Math.sin(yMin));
  }
}

export function exactYSliceIntegral(
  preset: RectPresetId,
  y: number,
  xMin = RECT_DOMAIN_MIN,
  xMax = RECT_DOMAIN_MAX,
): number {
  const dx = xMax - xMin;
  switch (preset) {
    case 'tilted-plane':
      return (1.2 + 0.3 * y) * dx + 0.2 * (xMax * xMax - xMin * xMin);
    case 'paraboloid-dome':
      return (2.4 - 0.35 * y * y) * dx - (0.35 / 3) * (xMax * xMax * xMax - xMin * xMin * xMin);
    case 'wavy-roof':
      return 1.6 * dx + 0.45 * Math.cos(y) * (-Math.cos(xMax) + Math.cos(xMin));
  }
}

export interface RiemannPillar {
  i: number;
  j: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  xSample: number;
  ySample: number;
  height: number;
  volume: number;
}

export interface RectRiemannSummary {
  m: number;
  n: number;
  dx: number;
  dy: number;
  dA: number;
  pillars: RiemannPillar[];
  riemannSum: number;
  xIteratedSum: number;
  yIteratedSum: number;
  xSliceAreas: number[];
  ySliceAreas: number[];
  exactIntegral: number;
  absError: number;
}

export function computeRectRiemann(
  preset: RectPresetId,
  m: number,
  n: number,
  rule: SampleRule,
  xMin = RECT_DOMAIN_MIN,
  xMax = RECT_DOMAIN_MAX,
  yMin = RECT_DOMAIN_MIN,
  yMax = RECT_DOMAIN_MAX,
): RectRiemannSummary {
  const safeM = Math.max(1, Math.round(m));
  const safeN = Math.max(1, Math.round(n));
  const dx = (xMax - xMin) / safeM;
  const dy = (yMax - yMin) / safeN;
  const dA = dx * dy;

  const pillars: RiemannPillar[] = [];
  const xSliceAreas = new Array<number>(safeM).fill(0);
  const ySliceAreas = new Array<number>(safeN).fill(0);

  let riemannSum = 0;

  for (let i = 0; i < safeM; i += 1) {
    const x0 = xMin + i * dx;
    const x1 = x0 + dx;
    const xSample = rule === 'midpoint' ? x0 + 0.5 * dx : x0;

    for (let j = 0; j < safeN; j += 1) {
      const y0 = yMin + j * dy;
      const y1 = y0 + dy;
      const ySample = rule === 'midpoint' ? y0 + 0.5 * dy : y0;
      const height = evaluateRectSurface(preset, xSample, ySample);
      const volume = height * dA;

      pillars.push({
        i,
        j,
        x0,
        x1,
        y0,
        y1,
        xSample,
        ySample,
        height,
        volume,
      });

      riemannSum += volume;
      xSliceAreas[i] += height * dy;
      ySliceAreas[j] += height * dx;
    }
  }

  let xIteratedSum = 0;
  for (let i = 0; i < safeM; i += 1) {
    xIteratedSum += xSliceAreas[i] * dx;
  }

  let yIteratedSum = 0;
  for (let j = 0; j < safeN; j += 1) {
    yIteratedSum += ySliceAreas[j] * dy;
  }

  const exactIntegral = exactRectIntegral(preset, xMin, xMax, yMin, yMax);

  return {
    m: safeM,
    n: safeN,
    dx,
    dy,
    dA,
    pillars,
    riemannSum,
    xIteratedSum,
    yIteratedSum,
    xSliceAreas,
    ySliceAreas,
    exactIntegral,
    absError: Math.abs(riemannSum - exactIntegral),
  };
}

export interface ProjectedBoxFace {
  kind: 'top' | 'bottom' | 'x-pos' | 'x-neg' | 'y-pos' | 'y-neg';
  svgPoints: string;
  shade: number;
}

export interface ProjectedPillar {
  pillar: RiemannPillar;
  depth: number;
  faces: ProjectedBoxFace[];
  sampleScreen: Point2D;
}

const BOX_LIGHT_DIR = normalize3({ x: 0.42, y: 0.3, z: 0.85 });

interface FaceSpec {
  kind: ProjectedBoxFace['kind'];
  corners: [Vec3, Vec3, Vec3, Vec3];
  normal: Vec3;
  center: Vec3;
  shadeBias: number;
}

export function projectRiemannPillars(
  pillars: ReadonlyArray<RiemannPillar>,
  camera: Camera3D,
): ProjectedPillar[] {
  const cosYaw = Math.cos(camera.yaw);
  const sinYaw = Math.sin(camera.yaw);
  const cosPitch = Math.cos(camera.pitch);
  const sinPitch = Math.sin(camera.pitch);
  const dist = camera.distance ?? 16;

  const eyeDir: Vec3 = {
    x: cosPitch * cosYaw,
    y: cosPitch * sinYaw,
    z: sinPitch,
  };
  const eyePos = scale3(eyeDir, dist);

  const projected: ProjectedPillar[] = [];

  for (const pillar of pillars) {
    const { x0, x1, y0, y1, height, xSample, ySample } = pillar;
    const z0 = Math.min(0, height);
    const z1 = Math.max(0, height);
    const xc = 0.5 * (x0 + x1);
    const yc = 0.5 * (y0 + y1);
    const zc = 0.5 * (z0 + z1);

    const c000: Vec3 = { x: x0, y: y0, z: z0 };
    const c100: Vec3 = { x: x1, y: y0, z: z0 };
    const c110: Vec3 = { x: x1, y: y1, z: z0 };
    const c010: Vec3 = { x: x0, y: y1, z: z0 };
    const c001: Vec3 = { x: x0, y: y0, z: z1 };
    const c101: Vec3 = { x: x1, y: y0, z: z1 };
    const c111: Vec3 = { x: x1, y: y1, z: z1 };
    const c011: Vec3 = { x: x0, y: y1, z: z1 };

    const faceSpecs: FaceSpec[] = [
      {
        kind: 'bottom',
        corners: [c000, c010, c110, c100],
        normal: { x: 0, y: 0, z: -1 },
        center: { x: xc, y: yc, z: z0 },
        shadeBias: 0.16,
      },
      {
        kind: 'x-neg',
        corners: [c000, c001, c011, c010],
        normal: { x: -1, y: 0, z: 0 },
        center: { x: x0, y: yc, z: zc },
        shadeBias: 0.24,
      },
      {
        kind: 'x-pos',
        corners: [c100, c110, c111, c101],
        normal: { x: 1, y: 0, z: 0 },
        center: { x: x1, y: yc, z: zc },
        shadeBias: 0.28,
      },
      {
        kind: 'y-neg',
        corners: [c000, c100, c101, c001],
        normal: { x: 0, y: -1, z: 0 },
        center: { x: xc, y: y0, z: zc },
        shadeBias: 0.24,
      },
      {
        kind: 'y-pos',
        corners: [c010, c011, c111, c110],
        normal: { x: 0, y: 1, z: 0 },
        center: { x: xc, y: y1, z: zc },
        shadeBias: 0.28,
      },
      {
        kind: 'top',
        corners: [c001, c101, c111, c011],
        normal: { x: 0, y: 0, z: 1 },
        center: { x: xc, y: yc, z: z1 },
        shadeBias: 0.42,
      },
    ];

    const visibleFaces: ProjectedBoxFace[] = [];
    for (const spec of faceSpecs) {
      const toEye = Number.isFinite(dist) ? sub3(eyePos, spec.center) : eyeDir;
      if (dot3(spec.normal, toEye) <= 0) continue;

      const pts = spec.corners.map((corner) => project3D(corner, camera));
      const svgPoints = pts.map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`).join(' ');
      const lambert = Math.max(0, dot3(spec.normal, BOX_LIGHT_DIR));
      const shade = Math.min(1, spec.shadeBias + 0.54 * lambert);

      visibleFaces.push({
        kind: spec.kind,
        svgPoints,
        shade,
      });
    }

    const sampleProj = project3D({ x: xSample, y: ySample, z: height }, camera);

    // XY view depth guarantees exact back-to-front ordering for vertical columns
    const xyDepth = xc * cosYaw + yc * sinYaw;

    projected.push({
      pillar,
      depth: xyDepth,
      faces: visibleFaces,
      sampleScreen: { x: sampleProj.x, y: sampleProj.y },
    });
  }

  return sortByDepth(projected);
}

// Clip the roof to one side of the horizontal sample plane. On each triangle
// of the resulting polygon, mean height is the average at its vertices.
export function planeWedge(p: RiemannPillar, sign: 1 | -1) {
  const corners = [
    [p.x0, p.y0],
    [p.x1, p.y0],
    [p.x1, p.y1],
    [p.x0, p.y1],
  ].map(([x, y]) => ({ x, y, z: evaluateRectSurface('tilted-plane', x, y) }));
  const roof: Vec3[] = [];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 4],
      da = a.z - p.height,
      db = b.z - p.height;
    if (sign * da >= 0) roof.push(a);
    if (da * db < 0) {
      const t = da / (da - db);
      roof.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: p.height });
    }
  });
  let volume = 0;
  for (let i = 2; i < roof.length; i++) {
    const a = roof[0],
      b = roof[i - 1],
      c = roof[i];
    volume +=
      Math.abs(
        ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) * (a.z + b.z + c.z - 3 * p.height),
      ) / 6;
  }
  return { roof, volume };
}
