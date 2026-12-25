import {
  cross3,
  dot3,
  norm3,
  normalize3,
  project3D,
  scale3,
  sortByDepth,
  type Camera3D,
  type Point2D,
  type Vec3,
} from '../shared/projection3d';

export type FluxSurfaceId = 'tilted-plane' | 'paraboloid' | 'hemisphere';
export type FluxFieldId = 'angled-wind' | 'radial' | 'updraft';

export interface FluxSurfacePreset {
  id: FluxSurfaceId;
  label: string;
  formulaTex: string;
  shadowRadius: number | null;
}

export interface FluxFieldPreset {
  id: FluxFieldId;
  label: string;
  formulaTex: string;
}

export interface FluxQuad {
  i: number;
  j: number;
  points: [Vec3, Vec3, Vec3, Vec3];
  screenPoints: [Point2D, Point2D, Point2D, Point2D];
  svgPoints: string;
  center: Vec3;
  normal: Vec3;
  fieldVec: Vec3;
  fluxDensity: number;
  quadArea: number;
  quadFlux: number;
  depth: number;
  shade: number;
  showVectorPair: boolean;
}

export interface FluxEvaluation {
  surfaceId: FluxSurfaceId;
  fieldId: FluxFieldId;
  orientation: 1 | -1;
  quads: FluxQuad[];
  totalFlux: number;
  totalArea: number;
  averageAlignment: number;
  maxAbsFluxDensity: number;
}

const LIGHT_DIR = normalize3({ x: 0.45, y: 0.35, z: 0.82 });

// 3-point Gauss-Legendre nodes/weights on [0, 1]
const GL3_NODES = [0.11270166537925831, 0.5, 0.8872983346207417];
const GL3_WEIGHTS = [5 / 18, 8 / 18, 5 / 18];

export const FLUX_SURFACES: FluxSurfacePreset[] = [
  {
    id: 'tilted-plane',
    label: 'Tilted Plane',
    formulaTex: String.raw`z = m(x - 0.5) + 1`,
    shadowRadius: null,
  },
  {
    id: 'paraboloid',
    label: 'Paraboloid Cap',
    formulaTex: String.raw`z = 2.2 - 0.55(x^2 + y^2),\; z \ge 0`,
    shadowRadius: 2.0,
  },
  {
    id: 'hemisphere',
    label: 'Hemisphere R=1.8',
    formulaTex: String.raw`x^2 + y^2 + z^2 = 1.8^2,\; z \ge 0`,
    shadowRadius: 1.8,
  },
];

export const FLUX_FIELDS: FluxFieldPreset[] = [
  {
    id: 'angled-wind',
    label: 'Tilted Wind',
    formulaTex: String.raw`\vec{F} = \langle \sin\alpha,\, 0,\, \cos\alpha \rangle`,
  },
  {
    id: 'radial',
    label: 'Radial Outflow',
    formulaTex: String.raw`\vec{F} = 0.6\langle x,\, y,\, z \rangle`,
  },
  {
    id: 'updraft',
    label: 'Vertical Updraft',
    formulaTex: String.raw`\vec{F} = \langle 0,\, 0,\, 1.2 \rangle`,
  },
];

export function evaluateFluxField(fieldId: FluxFieldId, p: Vec3, windAngleDeg: number): Vec3 {
  if (fieldId === 'angled-wind') {
    const rad = (windAngleDeg * Math.PI) / 180;
    return { x: Math.sin(rad), y: 0, z: Math.cos(rad) };
  }
  if (fieldId === 'radial') {
    return { x: 0.6 * p.x, y: 0.6 * p.y, z: 0.6 * p.z };
  }
  return { x: 0, y: 0, z: 1.2 };
}

interface SurfaceParamSample {
  point: Vec3;
  ru: Vec3;
  rv: Vec3;
}

function getSurfaceDomain(surfaceId: FluxSurfaceId): {
  uRange: [number, number];
  vRange: [number, number];
} {
  if (surfaceId === 'tilted-plane') {
    return { uRange: [-1.5, 1.5], vRange: [-1.5, 1.5] };
  }
  if (surfaceId === 'paraboloid') {
    return { uRange: [0, 2.0], vRange: [0, 2 * Math.PI] };
  }
  return { uRange: [0, Math.PI / 2], vRange: [0, 2 * Math.PI] };
}

function sampleSurfacePoint(
  surfaceId: FluxSurfaceId,
  u: number,
  v: number,
  tilt: number,
): SurfaceParamSample {
  if (surfaceId === 'tilted-plane') {
    return {
      point: { x: u, y: v, z: tilt * (u - 0.5) + 1.0 },
      ru: { x: 1, y: 0, z: tilt },
      rv: { x: 0, y: 1, z: 0 },
    };
  }
  if (surfaceId === 'paraboloid') {
    const cosV = Math.cos(v);
    const sinV = Math.sin(v);
    return {
      point: { x: u * cosV, y: u * sinV, z: 2.2 - 0.55 * u * u },
      ru: { x: cosV, y: sinV, z: -1.1 * u },
      rv: { x: -u * sinV, y: u * cosV, z: 0 },
    };
  }
  // Upper hemisphere R = 1.8: u = phi in [0, pi/2], v = theta in [0, 2pi]
  const R = 1.8;
  const sinU = Math.sin(u);
  const cosU = Math.cos(u);
  const cosV = Math.cos(v);
  const sinV = Math.sin(v);
  return {
    point: { x: R * sinU * cosV, y: R * sinU * sinV, z: R * cosU },
    ru: { x: R * cosU * cosV, y: R * cosU * sinV, z: -R * sinU },
    rv: { x: -R * sinU * sinV, y: R * sinU * cosV, z: 0 },
  };
}

export function evaluateSurfaceFlux(
  surfaceId: FluxSurfaceId,
  fieldId: FluxFieldId,
  options: {
    tilt: number;
    windAngleDeg: number;
    orientation: 1 | -1;
    steps?: number;
  },
  camera: Camera3D,
): FluxEvaluation {
  const steps = options.steps ?? 10;
  const { uRange, vRange } = getSurfaceDomain(surfaceId);
  const [uMin, uMax] = uRange;
  const [vMin, vMax] = vRange;
  const du = (uMax - uMin) / steps;
  const dv = (vMax - vMin) / steps;

  // Pre-project grid vertices
  const vertices: Array<Array<{ world: Vec3; proj: { x: number; y: number; depth: number } }>> = [];
  for (let i = 0; i <= steps; i += 1) {
    const u = uMin + du * i;
    const row: Array<{ world: Vec3; proj: { x: number; y: number; depth: number } }> = [];
    for (let j = 0; j <= steps; j += 1) {
      const v = vMin + dv * j;
      const world = sampleSurfacePoint(surfaceId, u, v, options.tilt).point;
      const proj = project3D(world, camera);
      row.push({ world, proj });
    }
    vertices.push(row);
  }

  const quads: FluxQuad[] = [];
  let totalFlux = 0;
  let totalArea = 0;
  let maxAbsFluxDensity = 0;

  for (let i = 0; i < steps; i += 1) {
    const u0 = uMin + du * i;
    const uMid = u0 + 0.5 * du;
    for (let j = 0; j < steps; j += 1) {
      const v0 = vMin + dv * j;
      const vMid = v0 + 0.5 * dv;

      // Integrate quad flux and area using 3x3 Gauss-Legendre
      let quadFlux = 0;
      let quadArea = 0;
      for (let ku = 0; ku < GL3_NODES.length; ku += 1) {
        const u = u0 + GL3_NODES[ku] * du;
        const wu = GL3_WEIGHTS[ku] * du;
        for (let kv = 0; kv < GL3_NODES.length; kv += 1) {
          const v = v0 + GL3_NODES[kv] * dv;
          const wv = GL3_WEIGHTS[kv] * dv;
          const s = sampleSurfacePoint(surfaceId, u, v, options.tilt);
          const rawCross = scale3(cross3(s.ru, s.rv), options.orientation);
          const dArea = wu * wv * norm3(rawCross);
          const f = evaluateFluxField(fieldId, s.point, options.windAngleDeg);
          quadArea += dArea;
          quadFlux += wu * wv * dot3(f, rawCross);
        }
      }

      totalFlux += quadFlux;
      totalArea += quadArea;

      const midSample = sampleSurfacePoint(surfaceId, uMid, vMid, options.tilt);
      const normal = normalize3(scale3(cross3(midSample.ru, midSample.rv), options.orientation));
      const fieldVec = evaluateFluxField(fieldId, midSample.point, options.windAngleDeg);
      const fluxDensity = dot3(fieldVec, normal);
      maxAbsFluxDensity = Math.max(maxAbsFluxDensity, Math.abs(fluxDensity));

      const a = vertices[i][j];
      const b = vertices[i + 1][j];
      const c = vertices[i + 1][j + 1];
      const d = vertices[i][j + 1];

      const lambert = Math.abs(dot3(normal, LIGHT_DIR));
      const shade = 0.24 + lambert * 0.72;
      const depth = (a.proj.depth + b.proj.depth + c.proj.depth + d.proj.depth) / 4;

      const screenPoints: [Point2D, Point2D, Point2D, Point2D] = [
        { x: a.proj.x, y: a.proj.y },
        { x: b.proj.x, y: b.proj.y },
        { x: c.proj.x, y: c.proj.y },
        { x: d.proj.x, y: d.proj.y },
      ];
      const svgPoints = screenPoints.map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`).join(' ');

      const showVectorPair =
        surfaceId === 'tilted-plane' ? i % 3 === 1 && j % 3 === 1 : i % 3 === 1 && j % 2 === 0;

      quads.push({
        i,
        j,
        points: [a.world, b.world, c.world, d.world],
        screenPoints,
        svgPoints,
        center: midSample.point,
        normal,
        fieldVec,
        fluxDensity,
        quadArea,
        quadFlux,
        depth,
        shade,
        showVectorPair,
      });
    }
  }

  return {
    surfaceId,
    fieldId,
    orientation: options.orientation,
    quads: sortByDepth(quads),
    totalFlux,
    totalArea,
    averageAlignment: totalArea > 1e-9 ? totalFlux / totalArea : 0,
    maxAbsFluxDensity,
  };
}

// On z=0 the radial field has no z component. Both wind fields are constant.
export function diskFlux(radius: number, field: FluxFieldId, angle: number, orientation: 1 | -1) {
  return (
    orientation * Math.PI * radius ** 2 * evaluateFluxField(field, { x: 0, y: 0, z: 0 }, angle).z
  );
}
