import { clamp, type ViewportBounds } from '../shared/plot';

export const OMEGA_0 = 2.5;
export const FORCE_F0 = 1.2;
export const OMEGA_MIN = 0.6;
export const OMEGA_MAX = 4.8;
export const ZETA_MIN = 0.0;
export const ZETA_MAX = 0.45;
export const T_MAX = 28.0;

export const SPECTRUM_W_MIN = 0.5;
export const SPECTRUM_W_MAX = 5.0;
export const SPECTRUM_GAIN_MAX = 3.2;

export type ResonanceRegime = 'pure-resonance' | 'beats' | 'damped-forced' | 'undamped-forced';

export interface ForcedSample {
  t: number;
  y: number;
  v: number;
  forcingGuide: number;
  envelope: number | null;
}

export function clampResonanceParams(omega: number, zeta: number): { omega: number; zeta: number } {
  return {
    omega: clamp(Number.isFinite(omega) ? omega : 2.2, OMEGA_MIN, OMEGA_MAX),
    zeta: clamp(Number.isFinite(zeta) ? zeta : 0.0, ZETA_MIN, ZETA_MAX),
  };
}

export function classifyResonanceRegime(omega: number, zeta: number): ResonanceRegime {
  const { omega: w, zeta: z } = clampResonanceParams(omega, zeta);
  return getResonanceRegime(w, z, OMEGA_0);
}

function getResonanceRegime(omega: number, zeta: number, omega0: number): ResonanceRegime {
  if (zeta > 0) return 'damped-forced';
  if (omega === omega0) return 'pure-resonance';
  return Math.abs(omega - omega0) <= 0.75 ? 'beats' : 'undamped-forced';
}

export function evaluateSteadyStateGain(
  omega: number,
  zeta: number,
  omega0 = OMEGA_0,
  f0 = FORCE_F0,
): number {
  const diff = omega0 * omega0 - omega * omega;
  const damp = 2 * zeta * omega0 * omega;
  const denom = Math.hypot(diff, damp);
  if (denom === 0) return Number.POSITIVE_INFINITY;
  return f0 / denom;
}

export function evaluateBeatOrResonanceEnvelope(
  t: number,
  omega: number,
  zeta: number,
  omega0 = OMEGA_0,
  f0 = FORCE_F0,
): number | null {
  const regime = getResonanceRegime(omega, zeta, omega0);
  if (regime === 'pure-resonance') {
    // Pure resonance growth envelope: (F0 / (2 * w0)) * t
    return (f0 / (2 * omega0)) * t;
  }
  if (regime === 'beats') {
    // Undamped beat envelope: |2 F0 / (w0^2 - w^2)| * |sin((w0 - w) t / 2)|
    const amp = Math.abs((2 * f0) / (omega0 * omega0 - omega * omega));
    return amp * Math.abs(Math.sin(((omega0 - omega) * t) / 2));
  }
  return null;
}

/**
 * RK4 solver for y'' + 2 * zeta * w0 * y' + w0^2 * y = F0 * cos(omega * t), y(0) = 0, y'(0) = 0.
 */
export function solveForcedOscillationRK4(
  omega: number,
  zeta: number,
  tMax = T_MAX,
  dt = 0.025,
  omega0 = OMEGA_0,
  f0 = FORCE_F0,
): ForcedSample[] {
  const { omega: w, zeta: z } = clampResonanceParams(omega, zeta);
  const steps = Math.max(1, Math.round(tMax / dt));
  const h = tMax / steps;
  const w0Sq = omega0 * omega0;
  const twoZW0 = 2 * z * omega0;

  const accel = (t: number, y: number, v: number): number =>
    f0 * Math.cos(w * t) - twoZW0 * v - w0Sq * y;

  let t = 0;
  let y = 0;
  let v = 0;

  const samples: ForcedSample[] = [
    {
      t: 0,
      y: 0,
      v: 0,
      forcingGuide: (f0 / w0Sq) * 1.6,
      envelope: evaluateBeatOrResonanceEnvelope(0, w, z, omega0, f0),
    },
  ];

  for (let i = 0; i < steps; i += 1) {
    const k1y = v;
    const k1v = accel(t, y, v);

    const tMid = t + h * 0.5;
    const y2 = y + k1y * h * 0.5;
    const v2 = v + k1v * h * 0.5;
    const k2y = v2;
    const k2v = accel(tMid, y2, v2);

    const y3 = y + k2y * h * 0.5;
    const v3 = v + k2v * h * 0.5;
    const k3y = v3;
    const k3v = accel(tMid, y3, v3);

    const tEnd = t + h;
    const y4 = y + k3y * h;
    const v4 = v + k3v * h;
    const k4y = v4;
    const k4v = accel(tEnd, y4, v4);

    y += (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    t = tEnd;

    samples.push({
      t,
      y,
      v,
      forcingGuide: (f0 / w0Sq) * 1.6 * Math.cos(w * t),
      envelope: evaluateBeatOrResonanceEnvelope(t, w, z, omega0, f0),
    });
  }

  return samples;
}

export function computeTimePlotBounds(samples: ReadonlyArray<ForcedSample>): ViewportBounds {
  let maxAbs = 0;
  for (const s of samples) {
    const absY = Math.abs(s.y);
    if (absY > maxAbs) maxAbs = absY;
    if (s.envelope !== null && s.envelope > maxAbs) {
      maxAbs = Math.min(s.envelope, 8.0);
    }
  }
  const yLimit = clamp(Math.ceil(Math.max(2.0, maxAbs * 1.15) * 2) / 2, 2.0, 8.5);
  return {
    xMin: 0,
    xMax: T_MAX,
    yMin: -yLimit,
    yMax: yLimit,
  };
}

export function sampleGainSpectrum(
  zeta: number,
  wMin = SPECTRUM_W_MIN,
  wMax = SPECTRUM_W_MAX,
  steps = 260,
): Array<{ x: number; y: number }> {
  const safeZeta = clamp(zeta, ZETA_MIN, ZETA_MAX);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const w = wMin + (i / steps) * (wMax - wMin);
    const gain = evaluateSteadyStateGain(w, safeZeta);
    pts.push({
      x: w,
      y: Number.isFinite(gain) ? Math.min(gain, SPECTRUM_GAIN_MAX * 2.5) : SPECTRUM_GAIN_MAX * 2.5,
    });
  }
  return pts;
}

export function computePeakResponseGain(zeta: number, omega0 = OMEGA_0, f0 = FORCE_F0): number {
  const safeZeta = clamp(zeta, ZETA_MIN, ZETA_MAX);
  if (safeZeta === 0) return Number.POSITIVE_INFINITY;
  if (safeZeta >= Math.SQRT1_2) {
    return f0 / (omega0 * omega0);
  }
  const wPeak = omega0 * Math.sqrt(1 - 2 * safeZeta * safeZeta);
  return evaluateSteadyStateGain(wPeak, safeZeta, omega0, f0);
}

// Keep the same time resolution and window width when looking past the transient.
export function responseWindow(omega: number, zeta: number, start: number) {
  const dt = 0.025;
  return solveForcedOscillationRK4(omega, zeta, start + T_MAX, dt).slice(-1 - T_MAX / dt);
}

// Keep actual local maxima of |y|. Joining these is a sampled trend, not an analytic envelope.
export function matchedPeaks(zeta: number) {
  const samples = solveForcedOscillationRK4(OMEGA_0, zeta, 228);
  return samples.filter(
    ({ y }, i) =>
      i > 0 &&
      i < samples.length - 1 &&
      Math.abs(y) >= Math.abs(samples[i - 1].y) &&
      Math.abs(y) > Math.abs(samples[i + 1].y),
  );
}
