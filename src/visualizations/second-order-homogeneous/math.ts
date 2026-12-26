import { clamp, type ViewportBounds } from '../shared/plot';

export const B_MIN = 0.0;
export const B_MAX = 5.0;
export const C_MIN = 0.5;
export const C_MAX = 6.0;
export const T_MAX = 10.0;
export const INITIAL_Y0 = 2.0;
export const INITIAL_V0 = 0.0;

export const TIME_VIEWPORT: ViewportBounds = {
  xMin: 0,
  xMax: T_MAX,
  yMin: -2.8,
  yMax: 2.8,
};

export const ROOT_VIEWPORT: ViewportBounds = {
  xMin: -4.2,
  xMax: 0.7,
  yMin: -2.7,
  yMax: 2.7,
};

export type DampingRegime = 'undamped' | 'underdamped' | 'critical' | 'overdamped';

export interface ComplexNumber {
  re: number;
  im: number;
}

export interface CharacteristicInfo {
  b: number;
  c: number;
  criticalB: number;
  discriminant: number;
  regime: DampingRegime;
  r1: ComplexNumber;
  r2: ComplexNumber;
}

export interface SolutionSample {
  t: number;
  y: number;
  yp: number;
  envelope: number | null;
}

export function clampHomogeneousParams(b: number, c: number): { b: number; c: number } {
  return {
    b: clamp(Number.isFinite(b) ? b : 0.8, B_MIN, B_MAX),
    c: clamp(Number.isFinite(c) ? c : 2.5, C_MIN, C_MAX),
  };
}

export function computeCriticalDamping(c: number): number {
  const safeC = clamp(c, C_MIN, C_MAX);
  return 2 * Math.sqrt(safeC);
}

export function classifyDampingRegime(b: number, c: number): DampingRegime {
  const clamped = clampHomogeneousParams(b, c);
  const criticalB = computeCriticalDamping(clamped.c);
  if (clamped.b === 0) return 'undamped';
  if (Math.abs(clamped.b - criticalB) <= 1e-12) return 'critical';
  return clamped.b < criticalB ? 'underdamped' : 'overdamped';
}

export function getRegimeLabel(regime: DampingRegime): string {
  switch (regime) {
    case 'undamped':
      return 'Undamped (Oscillating)';
    case 'underdamped':
      return 'Underdamped (b² < 4c)';
    case 'critical':
      return 'Critically Damped (b² = 4c)';
    case 'overdamped':
      return 'Overdamped (b² > 4c)';
  }
}

export function computeCharacteristicRoots(b: number, c: number): CharacteristicInfo {
  const clamped = clampHomogeneousParams(b, c);
  const criticalB = computeCriticalDamping(clamped.c);
  const discriminant = clamped.b * clamped.b - 4 * clamped.c;
  const regime = classifyDampingRegime(clamped.b, clamped.c);
  const halfB = -clamped.b / 2;

  if (regime === 'critical') {
    return {
      b: clamped.b,
      c: clamped.c,
      criticalB,
      discriminant: 0,
      regime,
      r1: { re: halfB, im: 0 },
      r2: { re: halfB, im: 0 },
    };
  }

  if (discriminant < 0) {
    const omegaD = Math.sqrt(-discriminant) / 2;
    return {
      b: clamped.b,
      c: clamped.c,
      criticalB,
      discriminant,
      regime,
      r1: { re: halfB, im: omegaD },
      r2: { re: halfB, im: -omegaD },
    };
  }

  const s = Math.sqrt(discriminant) / 2;
  return {
    b: clamped.b,
    c: clamped.c,
    criticalB,
    discriminant,
    regime,
    r1: { re: halfB + s, im: 0 },
    r2: { re: halfB - s, im: 0 },
  };
}

export function evaluateHomogeneousSolution(
  t: number,
  b: number,
  c: number,
  y0 = INITIAL_Y0,
  v0 = INITIAL_V0,
): SolutionSample {
  const clamped = clampHomogeneousParams(b, c);
  const alpha = -clamped.b / 2;
  const disc = clamped.b * clamped.b - 4 * clamped.c;
  const decay = Math.exp(alpha * t);
  const k = v0 - alpha * y0;

  if (disc < -1e-11) {
    const omegaD = Math.sqrt(-disc) / 2;
    const sinTerm = omegaD * t < 1e-5 ? t : Math.sin(omegaD * t) / omegaD;
    const cosTerm = Math.cos(omegaD * t);
    const y = decay * (y0 * cosTerm + k * sinTerm);
    const yp =
      decay *
      (alpha * (y0 * cosTerm + k * sinTerm) + (-y0 * omegaD * Math.sin(omegaD * t) + k * cosTerm));
    const amp = Math.hypot(y0, k / omegaD);
    return {
      t,
      y,
      yp,
      envelope: amp * decay,
    };
  }

  if (disc > 1e-11) {
    const s = Math.sqrt(disc) / 2;
    const sinhRatio = s * t < 1e-5 ? t : Math.sinh(s * t) / s;
    const coshTerm = Math.cosh(s * t);
    const y = decay * (y0 * coshTerm + k * sinhRatio);
    const yp =
      decay *
      (alpha * (y0 * coshTerm + k * sinhRatio) + (y0 * s * Math.sinh(s * t) + k * coshTerm));
    return {
      t,
      y,
      yp,
      envelope: null,
    };
  }

  // Critical damping
  const y = decay * (y0 + k * t);
  const yp = decay * (alpha * (y0 + k * t) + k);
  return {
    t,
    y,
    yp,
    envelope: null,
  };
}

export function sampleHomogeneousTimeSeries(
  b: number,
  c: number,
  tMax = T_MAX,
  steps = 260,
  y0 = INITIAL_Y0,
  v0 = INITIAL_V0,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = (i / steps) * tMax;
    const sol = evaluateHomogeneousSolution(t, b, c, y0, v0);
    pts.push({ x: t, y: sol.y });
  }
  return pts;
}

export function sampleEnvelopeCurves(
  b: number,
  c: number,
  tMax = T_MAX,
  steps = 160,
  y0 = INITIAL_Y0,
  v0 = INITIAL_V0,
): { upper: Array<{ x: number; y: number }>; lower: Array<{ x: number; y: number }> } | null {
  const info = computeCharacteristicRoots(b, c);
  if (info.regime !== 'undamped' && info.regime !== 'underdamped') {
    return null;
  }
  const upper: Array<{ x: number; y: number }> = [];
  const lower: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = (i / steps) * tMax;
    const sol = evaluateHomogeneousSolution(t, b, c, y0, v0);
    const env = sol.envelope ?? 0;
    upper.push({ x: t, y: env });
    lower.push({ x: t, y: -env });
  }
  return { upper, lower };
}

export function sampleRootLocusArc(c: number, steps = 90): Array<{ x: number; y: number }> {
  const safeC = clamp(c, C_MIN, C_MAX);
  const radius = Math.sqrt(safeC);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const theta = -Math.PI / 2 + (i / steps) * Math.PI;
    // Left half-plane semicircle: x = -radius * cos(theta), y = radius * sin(theta)
    pts.push({
      x: -radius * Math.cos(theta),
      y: radius * Math.sin(theta),
    });
  }
  return pts;
}

export function evaluateParamsFromRootDrag(
  rx: number,
  ry: number,
  currentB: number,
  currentC: number,
): { b: number; c: number } {
  const clampedRe = clamp(rx, -B_MAX / 2, 0);
  const absIm = Math.abs(ry);

  if (absIm > 0.12) {
    const b = clamp(-2 * clampedRe, B_MIN, B_MAX);
    const c = clamp(clampedRe * clampedRe + absIm * absIm, C_MIN, C_MAX);
    return { b, c };
  }

  const regime = classifyDampingRegime(currentB, currentC);
  if (regime === 'overdamped' && clampedRe < -0.15) {
    const real = clamp(rx, -B_MAX, -0.15);
    const candidateB = -real - currentC / real;
    const critB = computeCriticalDamping(currentC);
    if (candidateB >= critB && candidateB <= B_MAX) {
      return { b: candidateB, c: currentC };
    }
  }

  const c = clamp(clampedRe * clampedRe, C_MIN, C_MAX);
  const b = clamp(computeCriticalDamping(c), B_MIN, B_MAX);
  return { b, c };
}

export function computeSettlingTime2Percent(b: number, c: number): number | null {
  const info = computeCharacteristicRoots(b, c);
  if (info.regime === 'undamped') return null;
  // Approximate time for envelope/dominant mode to decay to 2% of initial amplitude
  const dominantRe = Math.max(info.r1.re, info.r2.re);
  if (dominantRe >= -1e-6) return null;
  return Math.log(50) / -dominantRe;
}

// The critical solution has the sign of its linear factor.
export function criticalCrossing(c: number, v: number) {
  const slope = v + INITIAL_Y0 * Math.sqrt(c);
  return slope < -1e-12 ? -INITIAL_Y0 / slope : null;
}
