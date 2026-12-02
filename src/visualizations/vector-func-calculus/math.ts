import { clamp } from '../shared/plot';
import { dot3, norm3, scale3, sub3, type Vec3 } from '../shared/projection3d';

export type VectorCalcPresetId = 'helix' | 'elliptic-wave' | 'twisted-cubic';

export interface VectorCalcPreset {
  id: VectorCalcPresetId;
  label: string;
  formulaTex: string;
  derivTex: string;
  tMin: number;
  tMax: number;
  defaultT: number;
  vectorScale: number;
}

export interface VectorCalcEvaluation {
  t: number;
  h: number;
  p: Vec3;
  q: Vec3;
  chord: Vec3;
  secantQuotient: Vec3;
  derivative: Vec3;
  chordLength: number;
  secantLength: number;
  speed: number;
  alignmentDeg: number;
  dotPosVel: number;
  xyDotPosVel: number;
  integralComponents: Vec3;
}

export const VECTOR_CALC_PRESETS: VectorCalcPreset[] = [
  {
    id: 'helix',
    label: 'Helix',
    formulaTex: String.raw`\vec{r}(t) = \langle 2\cos t,\; 2\sin t,\; 0.35t \rangle`,
    derivTex: String.raw`\vec{r}\,'(t) = \langle -2\sin t,\; 2\cos t,\; 0.35 \rangle`,
    tMin: -2.5,
    tMax: 2.5,
    defaultT: 0.7,
    vectorScale: 0.72,
  },
  {
    id: 'elliptic-wave',
    label: 'Elliptic Wave',
    formulaTex: String.raw`\vec{r}(t) = \langle 2.2\cos t,\; 1.45\sin t,\; 0.8\sin 2t \rangle`,
    derivTex: String.raw`\vec{r}\,'(t) = \langle -2.2\sin t,\; 1.45\cos t,\; 1.6\cos 2t \rangle`,
    tMin: 0,
    tMax: 2 * Math.PI,
    defaultT: 0.85,
    vectorScale: 0.65,
  },
  {
    id: 'twisted-cubic',
    label: 'Twisted Cubic',
    formulaTex: String.raw`\vec{r}(t) = \langle t,\; 0.45t^2,\; 0.22t^3 \rangle`,
    derivTex: String.raw`\vec{r}\,'(t) = \langle 1,\; 0.9t,\; 0.66t^2 \rangle`,
    tMin: -1.9,
    tMax: 1.9,
    defaultT: 0.8,
    vectorScale: 0.68,
  },
];

export function getVectorCalcPreset(id: VectorCalcPresetId): VectorCalcPreset {
  return VECTOR_CALC_PRESETS.find((p) => p.id === id) ?? VECTOR_CALC_PRESETS[0];
}

export function evaluateVectorPos(preset: VectorCalcPresetId, t: number): Vec3 {
  switch (preset) {
    case 'helix':
      return {
        x: 2 * Math.cos(t),
        y: 2 * Math.sin(t),
        z: 0.35 * t,
      };
    case 'elliptic-wave':
      return {
        x: 2.2 * Math.cos(t),
        y: 1.45 * Math.sin(t),
        z: 0.8 * Math.sin(2 * t),
      };
    case 'twisted-cubic':
      return {
        x: t,
        y: 0.45 * t * t,
        z: 0.22 * t * t * t,
      };
  }
}

export function evaluateVectorDeriv(preset: VectorCalcPresetId, t: number): Vec3 {
  switch (preset) {
    case 'helix':
      return {
        x: -2 * Math.sin(t),
        y: 2 * Math.cos(t),
        z: 0.35,
      };
    case 'elliptic-wave':
      return {
        x: -2.2 * Math.sin(t),
        y: 1.45 * Math.cos(t),
        z: 1.6 * Math.cos(2 * t),
      };
    case 'twisted-cubic':
      return {
        x: 1,
        y: 0.9 * t,
        z: 0.66 * t * t,
      };
  }
}

export function integrateVectorComponents(
  preset: VectorCalcPresetId,
  tStart: number,
  tEnd: number,
  steps = 64,
): Vec3 {
  const n = Math.max(2, steps % 2 === 0 ? steps : steps + 1);
  const dt = (tEnd - tStart) / n;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (let i = 0; i <= n; i += 1) {
    const u = tStart + i * dt;
    const p = evaluateVectorPos(preset, u);
    const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sx += w * p.x;
    sy += w * p.y;
    sz += w * p.z;
  }
  const factor = dt / 3;
  return { x: sx * factor, y: sy * factor, z: sz * factor };
}

export function evaluateVectorCalc(
  preset: VectorCalcPresetId,
  rawT: number,
  rawH: number,
): VectorCalcEvaluation {
  const meta = getVectorCalcPreset(preset);
  const t = clamp(rawT, meta.tMin, meta.tMax);
  const h = clamp(rawH, 0.01, 2.0);

  const p = evaluateVectorPos(preset, t);
  const q = evaluateVectorPos(preset, t + h);
  const chord = sub3(q, p);
  const secantQuotient = scale3(chord, 1 / h);
  const derivative = evaluateVectorDeriv(preset, t);

  const chordLength = norm3(chord);
  const secantLength = norm3(secantQuotient);
  const speed = norm3(derivative);

  let alignmentDeg = 0;
  if (secantLength > 1e-9 && speed > 1e-9) {
    const cosAngle = clamp(
      dot3(secantQuotient, derivative) / (secantLength * speed),
      -1,
      1,
    );
    alignmentDeg = (Math.acos(cosAngle) * 180) / Math.PI;
  }

  return {
    t,
    h,
    p,
    q,
    chord,
    secantQuotient,
    derivative,
    chordLength,
    secantLength,
    speed,
    alignmentDeg,
    dotPosVel: dot3(p, derivative),
    xyDotPosVel: p.x * derivative.x + p.y * derivative.y,
    integralComponents: integrateVectorComponents(preset, meta.tMin, t),
  };
}

export function sampleVectorCalcCurve(
  preset: VectorCalcPresetId,
  tStart: number,
  tEnd: number,
  steps = 180,
): Vec3[] {
  const safeSteps = Math.max(2, Math.floor(steps));
  const out: Vec3[] = [];
  for (let i = 0; i <= safeSteps; i += 1) {
    const t = tStart + ((tEnd - tStart) * i) / safeSteps;
    out.push(evaluateVectorPos(preset, t));
  }
  return out;
}
