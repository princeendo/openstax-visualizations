import { clamp } from '../shared/plot';
import { norm3, type Vec3 } from '../shared/projection3d';

export type SpaceCurvePresetId = 'helix' | 'twisted-cubic' | 'toroidal-coil' | 'cylinder-ellipse';

export interface SpaceCurvePreset {
  id: SpaceCurvePresetId;
  label: string;
  formulaTex: string;
  tMin: number;
  tMax: number;
  defaultT: number;
  sampleSteps: number;
  summaryNote: string;
}

export interface ShadowPlanes {
  floorZ: number;
  wallY: number;
  wallX: number;
}

export interface SpaceCurveSample {
  t: number;
  point: Vec3;
  velocity: Vec3;
  speed: number;
  xyShadow: Vec3;
  xzShadow: Vec3;
  yzShadow: Vec3;
}

export const DEFAULT_SHADOW_PLANES: ShadowPlanes = {
  floorZ: -3.2,
  wallY: -3.2,
  wallX: -3.2,
};

export const SPACE_CURVE_PRESETS: SpaceCurvePreset[] = [
  {
    id: 'helix',
    label: 'Circular Helix',
    formulaTex: String.raw`\vec{r}(t) = \langle 2\cos t,\; 2\sin t,\; 0.32t \rangle`,
    tMin: -3 * Math.PI,
    tMax: 3 * Math.PI,
    defaultT: 1.6,
    sampleSteps: 220,
    summaryNote: 'Circle in xy + steady rise in z',
  },
  {
    id: 'twisted-cubic',
    label: 'Twisted Cubic',
    formulaTex: String.raw`\vec{r}(t) = \langle t,\; 0.45t^2,\; 0.22t^3 \rangle`,
    tMin: -2.2,
    tMax: 2.2,
    defaultT: 1.45,
    sampleSteps: 180,
    summaryNote: 'Parabola in xy, cubic in xz',
  },
  {
    id: 'toroidal-coil',
    label: 'Toroidal Coil',
    formulaTex: String.raw`\vec{r}(t) = \langle (2 + 0.7\cos 5t)\cos t,\; (2 + 0.7\cos 5t)\sin t,\; 0.7\sin 5t \rangle`,
    tMin: 0,
    tMax: 2 * Math.PI,
    defaultT: 2.35,
    sampleSteps: 320,
    summaryNote: '5 poloidal loops per toroidal orbit',
  },
  {
    id: 'cylinder-ellipse',
    label: 'Cylinder-Plane Ellipse',
    formulaTex: String.raw`\vec{r}(t) = \langle 2\cos t,\; 2\sin t,\; 0.9\cos t + 0.6 \rangle`,
    tMin: 0,
    tMax: 2 * Math.PI,
    defaultT: 0.95,
    sampleSteps: 180,
    summaryNote: 'Tilted ellipse on cylinder x² + y² = 4',
  },
];

export function getSpaceCurvePreset(id: SpaceCurvePresetId): SpaceCurvePreset {
  return SPACE_CURVE_PRESETS.find((p) => p.id === id) ?? SPACE_CURVE_PRESETS[0];
}

export function evaluateSpaceCurvePoint(preset: SpaceCurvePresetId, t: number): Vec3 {
  switch (preset) {
    case 'helix':
      return {
        x: 2 * Math.cos(t),
        y: 2 * Math.sin(t),
        z: 0.32 * t,
      };
    case 'twisted-cubic':
      return {
        x: t,
        y: 0.45 * t * t,
        z: 0.22 * t * t * t,
      };
    case 'toroidal-coil': {
      const r = 2 + 0.7 * Math.cos(5 * t);
      return {
        x: r * Math.cos(t),
        y: r * Math.sin(t),
        z: 0.7 * Math.sin(5 * t),
      };
    }
    case 'cylinder-ellipse':
      return {
        x: 2 * Math.cos(t),
        y: 2 * Math.sin(t),
        z: 0.9 * Math.cos(t) + 0.6,
      };
  }
}

export function evaluateSpaceCurveVelocity(preset: SpaceCurvePresetId, t: number): Vec3 {
  switch (preset) {
    case 'helix':
      return {
        x: -2 * Math.sin(t),
        y: 2 * Math.cos(t),
        z: 0.32,
      };
    case 'twisted-cubic':
      return {
        x: 1,
        y: 0.9 * t,
        z: 0.66 * t * t,
      };
    case 'toroidal-coil': {
      const r = 2 + 0.7 * Math.cos(5 * t);
      const dr = -3.5 * Math.sin(5 * t);
      return {
        x: dr * Math.cos(t) - r * Math.sin(t),
        y: dr * Math.sin(t) + r * Math.cos(t),
        z: 3.5 * Math.cos(5 * t),
      };
    }
    case 'cylinder-ellipse':
      return {
        x: -2 * Math.sin(t),
        y: 2 * Math.cos(t),
        z: -0.9 * Math.sin(t),
      };
  }
}

export function projectToShadowPlane(
  point: Vec3,
  plane: 'xy' | 'xz' | 'yz',
  planes: ShadowPlanes = DEFAULT_SHADOW_PLANES,
): Vec3 {
  switch (plane) {
    case 'xy':
      return { x: point.x, y: point.y, z: planes.floorZ };
    case 'xz':
      return { x: point.x, y: planes.wallY, z: point.z };
    case 'yz':
      return { x: planes.wallX, y: point.y, z: point.z };
  }
}

export function evaluateSpaceCurve(
  preset: SpaceCurvePresetId,
  rawT: number,
  planes: ShadowPlanes = DEFAULT_SHADOW_PLANES,
): SpaceCurveSample {
  const meta = getSpaceCurvePreset(preset);
  const t = clamp(rawT, meta.tMin, meta.tMax);
  const point = evaluateSpaceCurvePoint(preset, t);
  const velocity = evaluateSpaceCurveVelocity(preset, t);
  return {
    t,
    point,
    velocity,
    speed: norm3(velocity),
    xyShadow: projectToShadowPlane(point, 'xy', planes),
    xzShadow: projectToShadowPlane(point, 'xz', planes),
    yzShadow: projectToShadowPlane(point, 'yz', planes),
  };
}

export function sampleSpaceCurveRange(
  preset: SpaceCurvePresetId,
  tStart: number,
  tEnd: number,
  steps: number,
): Vec3[] {
  const safeSteps = Math.max(2, Math.floor(steps));
  const points: Vec3[] = [];
  for (let i = 0; i <= safeSteps; i += 1) {
    const t = tStart + ((tEnd - tStart) * i) / safeSteps;
    points.push(evaluateSpaceCurvePoint(preset, t));
  }
  return points;
}

export function projectShadowPoints(
  points: ReadonlyArray<Vec3>,
  plane: 'xy' | 'xz' | 'yz',
  planes: ShadowPlanes = DEFAULT_SHADOW_PLANES,
): Vec3[] {
  return points.map((pt) => projectToShadowPlane(pt, plane, planes));
}

export const planes = ['xy', 'xz', 'yz'] as const;
export type Plane = (typeof planes)[number];
export function coordinates(p: Vec3, plane: Plane) {
  return { u: plane === 'yz' ? p.y : p.x, v: plane === 'xy' ? p.y : p.z };
}

// Repeated turns of the helix have the same floor shadow. Keep the turn
// closest to the current parameter rather than jumping back to the first.
export function closestTime(meta: SpaceCurvePreset, plane: Plane, u: number, v: number, t: number) {
  let best = t,
    distance = Infinity;
  const count = meta.sampleSteps * 6;
  for (let i = 0; i <= count; i++) {
    const time = meta.tMin + ((meta.tMax - meta.tMin) * i) / count;
    const p = coordinates(evaluateSpaceCurvePoint(meta.id, time), plane);
    const d = (p.u - u) ** 2 + (p.v - v) ** 2;
    if (
      d < distance - 1e-10 ||
      (Math.abs(d - distance) < 1e-10 && Math.abs(time - t) < Math.abs(best - t))
    ) {
      best = time;
      distance = d;
    }
  }
  return best;
}
