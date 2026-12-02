import { clamp } from '../shared/plot';
import {
  add3,
  cross3,
  dot3,
  norm3,
  normalize3,
  scale3,
  sub3,
  type Vec3,
} from '../shared/projection3d';

export type MotionPresetId = 'helix' | 'spiral' | 'orbit';

export interface MotionPreset {
  id: MotionPresetId;
  label: string;
  formulaTex: string;
  tMin: number;
  tMax: number;
  defaultT: number;
  accelScale: number;
  sampleSteps: number;
}

export interface MotionTnbEvaluation {
  t: number;
  position: Vec3;
  velocity: Vec3;
  acceleration: Vec3;
  speed: number;
  curvature: number;
  aT: number;
  aN: number;
  T: Vec3;
  N: Vec3;
  B: Vec3;
  aTVec: Vec3;
  aNVec: Vec3;
}

export const MOTION_PRESETS: MotionPreset[] = [
  {
    id: 'helix',
    label: 'Helix',
    formulaTex: String.raw`\vec{r}(t) = \langle 2.1\cos t,\; 2.1\sin t,\; 0.35t - 1.2 \rangle`,
    tMin: 0,
    tMax: 3 * Math.PI,
    defaultT: 1.8,
    accelScale: 0.72,
    sampleSteps: 220,
  },
  {
    id: 'spiral',
    label: 'Accelerating Spiral',
    formulaTex: String.raw`\vec{r}(t) = \langle (1+0.14t)\cos t,\; (1+0.14t)\sin t,\; 0.25t - 1.0 \rangle`,
    tMin: 0,
    tMax: 3 * Math.PI,
    defaultT: 4.1,
    accelScale: 0.56,
    sampleSteps: 240,
  },
  {
    id: 'orbit',
    label: 'Elliptical Orbit',
    formulaTex: String.raw`\vec{r}(t) = \langle 2.6\cos t,\; 1.4\sin t,\; 0.5\sin 2t \rangle`,
    tMin: 0,
    tMax: 2 * Math.PI,
    defaultT: 0.85,
    accelScale: 0.52,
    sampleSteps: 200,
  },
];

export function getMotionPreset(id: MotionPresetId): MotionPreset {
  return MOTION_PRESETS.find((p) => p.id === id) ?? MOTION_PRESETS[0];
}

export function evaluateMotionKinematics(preset: MotionPresetId, t: number): {
  position: Vec3;
  velocity: Vec3;
  acceleration: Vec3;
} {
  switch (preset) {
    case 'helix':
      return {
        position: {
          x: 2.1 * Math.cos(t),
          y: 2.1 * Math.sin(t),
          z: 0.35 * t - 1.2,
        },
        velocity: {
          x: -2.1 * Math.sin(t),
          y: 2.1 * Math.cos(t),
          z: 0.35,
        },
        acceleration: {
          x: -2.1 * Math.cos(t),
          y: -2.1 * Math.sin(t),
          z: 0,
        },
      };
    case 'spiral': {
      const rho = 1 + 0.14 * t;
      const drho = 0.14;
      const c = Math.cos(t);
      const s = Math.sin(t);
      return {
        position: {
          x: rho * c,
          y: rho * s,
          z: 0.25 * t - 1.0,
        },
        velocity: {
          x: drho * c - rho * s,
          y: drho * s + rho * c,
          z: 0.25,
        },
        acceleration: {
          x: -2 * drho * s - rho * c,
          y: 2 * drho * c - rho * s,
          z: 0,
        },
      };
    }
    case 'orbit':
      return {
        position: {
          x: 2.6 * Math.cos(t),
          y: 1.4 * Math.sin(t),
          z: 0.5 * Math.sin(2 * t),
        },
        velocity: {
          x: -2.6 * Math.sin(t),
          y: 1.4 * Math.cos(t),
          z: Math.cos(2 * t),
        },
        acceleration: {
          x: -2.6 * Math.cos(t),
          y: -1.4 * Math.sin(t),
          z: -2.0 * Math.sin(2 * t),
        },
      };
  }
}

export function evaluateMotionTnb(
  preset: MotionPresetId,
  rawT: number,
): MotionTnbEvaluation {
  const meta = getMotionPreset(preset);
  const t = clamp(rawT, meta.tMin, meta.tMax);
  const { position, velocity, acceleration } = evaluateMotionKinematics(preset, t);

  const speed = norm3(velocity);
  const T = normalize3(velocity);
  const vCrossA = cross3(velocity, acceleration);
  const vCrossANorm = norm3(vCrossA);

  const aT = speed > 1e-9 ? dot3(velocity, acceleration) / speed : 0;
  const aN = speed > 1e-9 ? vCrossANorm / speed : 0;
  const curvature = speed > 1e-9 ? vCrossANorm / (speed * speed * speed) : 0;

  const aTVec = scale3(T, aT);
  const aNVec = sub3(acceleration, aTVec);

  let B = normalize3(vCrossA);
  let N = normalize3(aNVec);

  if (norm3(B) < 1e-6) {
    // Straight-line fallback orthogonal frame
    const up: Vec3 = Math.abs(T.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
    N = normalize3(cross3(up, T));
    B = normalize3(cross3(T, N));
  } else if (norm3(N) < 1e-6) {
    N = normalize3(cross3(B, T));
  }

  return {
    t,
    position,
    velocity,
    acceleration,
    speed,
    curvature,
    aT,
    aN,
    T,
    N,
    B,
    aTVec,
    aNVec,
  };
}

export function sampleMotionCurve(
  preset: MotionPresetId,
  tStart: number,
  tEnd: number,
  steps = 200,
): Vec3[] {
  const safeSteps = Math.max(2, Math.floor(steps));
  const pts: Vec3[] = [];
  for (let i = 0; i <= safeSteps; i += 1) {
    const t = tStart + ((tEnd - tStart) * i) / safeSteps;
    pts.push(evaluateMotionKinematics(preset, t).position);
  }
  return pts;
}

export function buildOsculatingPlaneCorners(
  position: Vec3,
  T: Vec3,
  N: Vec3,
  halfWidth = 1.15,
  halfHeight = 1.15,
): [Vec3, Vec3, Vec3, Vec3] {
  const tVec = scale3(T, halfWidth);
  const nVec = scale3(N, halfHeight);
  return [
    add3(sub3(position, tVec), scale3(nVec, -1)),
    add3(add3(position, tVec), scale3(nVec, -1)),
    add3(add3(position, tVec), nVec),
    add3(sub3(position, tVec), nVec),
  ];
}
