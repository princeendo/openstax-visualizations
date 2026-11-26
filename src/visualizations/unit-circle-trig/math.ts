export const TAU = 2 * Math.PI;
export const THETA_MIN = -TAU;
export const THETA_MAX = TAU;

export interface TrigEvaluation {
  theta: number;
  cos: number;
  sin: number;
  tan: number | null;
}

export interface WaveSample {
  theta: number;
  y: number;
}

const TAN_EPSILON = 1e-6;

/**
 * Evaluates cos(θ), sin(θ), and tan(θ) at a given angle in radians.
 * Returns tan = null when cos(θ) is effectively zero (odd multiples of π/2).
 */
export function evaluateTrig(theta: number): TrigEvaluation {
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const tan = Math.abs(cos) < TAN_EPSILON ? null : sin / cos;
  return { theta, cos, sin, tan };
}

/**
 * Normalizes a dragged raw angle from atan2 (in [-π, π]) to stay continuous
 * relative to the previous angle, clamped inside [minTheta, maxTheta].
 */
export function unwrapAngle(
  prevTheta: number,
  rawAngle: number,
  minTheta = THETA_MIN,
  maxTheta = THETA_MAX,
): number {
  let best = rawAngle;
  let bestDist = Math.abs(rawAngle - prevTheta);

  for (let k = -2; k <= 2; k += 1) {
    const candidate = rawAngle + k * TAU;
    const dist = Math.abs(candidate - prevTheta);
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }

  return Math.min(maxTheta, Math.max(minTheta, best));
}

/**
 * Samples sin(θ) or cos(θ) across [thetaMin, thetaMax].
 */
export function sampleTrigWave(
  kind: 'sin' | 'cos',
  thetaMin = THETA_MIN,
  thetaMax = THETA_MAX,
  steps = 240,
): WaveSample[] {
  const count = Math.max(16, steps);
  const fn = kind === 'sin' ? Math.sin : Math.cos;
  const samples: WaveSample[] = [];
  for (let i = 0; i <= count; i += 1) {
    const theta = thetaMin + ((thetaMax - thetaMin) * i) / count;
    samples.push({ theta, y: fn(theta) });
  }
  return samples;
}

/**
 * Builds an SVG path for a shaded angle sector centered at (cx, cy).
 * Handles positive, negative, and multi-quadrant angles cleanly.
 */
export function buildAngleSectorPath(
  cx: number,
  cy: number,
  arcRadius: number,
  theta: number,
): string {
  if (Math.abs(theta) < 1e-4) {
    return '';
  }

  // Clamp visual sector sweep to one full revolution in the angle's sign direction
  const clampedSweep =
    Math.abs(theta) >= TAU - 1e-4 ? Math.sign(theta) * (TAU - 1e-4) : theta;

  const startX = cx + arcRadius;
  const startY = cy;

  // Split sweeps larger than π into two SVG arc segments so SVG large-arc-flag stays unambiguous
  if (Math.abs(clampedSweep) <= Math.PI) {
    const endX = cx + arcRadius * Math.cos(clampedSweep);
    const endY = cy - arcRadius * Math.sin(clampedSweep);
    const sweepFlag = clampedSweep > 0 ? 0 : 1;
    return [
      `M ${cx.toFixed(2)} ${cy.toFixed(2)}`,
      `L ${startX.toFixed(2)} ${startY.toFixed(2)}`,
      `A ${arcRadius} ${arcRadius} 0 0 ${sweepFlag} ${endX.toFixed(2)} ${endY.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  const midX = cx - arcRadius;
  const midY = cy;
  const endX = cx + arcRadius * Math.cos(clampedSweep);
  const endY = cy - arcRadius * Math.sin(clampedSweep);
  const sweepFlag = clampedSweep > 0 ? 0 : 1;

  return [
    `M ${cx.toFixed(2)} ${cy.toFixed(2)}`,
    `L ${startX.toFixed(2)} ${startY.toFixed(2)}`,
    `A ${arcRadius} ${arcRadius} 0 0 ${sweepFlag} ${midX.toFixed(2)} ${midY.toFixed(2)}`,
    `A ${arcRadius} ${arcRadius} 0 0 ${sweepFlag} ${endX.toFixed(2)} ${endY.toFixed(2)}`,
    'Z',
  ].join(' ');
}

const SPECIAL_ANGLES: Array<{ value: number; tex: string; label: string }> = [
  { value: -2 * Math.PI, tex: String.raw`-2\pi`, label: '-2π' },
  { value: -1.5 * Math.PI, tex: String.raw`-\tfrac{3\pi}{2}`, label: '-3π/2' },
  { value: -Math.PI, tex: String.raw`-\pi`, label: '-π' },
  { value: (-3 * Math.PI) / 4, tex: String.raw`-\tfrac{3\pi}{4}`, label: '-3π/4' },
  { value: (-2 * Math.PI) / 3, tex: String.raw`-\tfrac{2\pi}{3}`, label: '-2π/3' },
  { value: -Math.PI / 2, tex: String.raw`-\tfrac{\pi}{2}`, label: '-π/2' },
  { value: -Math.PI / 3, tex: String.raw`-\tfrac{\pi}{3}`, label: '-π/3' },
  { value: -Math.PI / 4, tex: String.raw`-\tfrac{\pi}{4}`, label: '-π/4' },
  { value: -Math.PI / 6, tex: String.raw`-\tfrac{\pi}{6}`, label: '-π/6' },
  { value: 0, tex: '0', label: '0' },
  { value: Math.PI / 6, tex: String.raw`\tfrac{\pi}{6}`, label: 'π/6' },
  { value: Math.PI / 4, tex: String.raw`\tfrac{\pi}{4}`, label: 'π/4' },
  { value: Math.PI / 3, tex: String.raw`\tfrac{\pi}{3}`, label: 'π/3' },
  { value: Math.PI / 2, tex: String.raw`\tfrac{\pi}{2}`, label: 'π/2' },
  { value: (2 * Math.PI) / 3, tex: String.raw`\tfrac{2\pi}{3}`, label: '2π/3' },
  { value: (3 * Math.PI) / 4, tex: String.raw`\tfrac{3\pi}{4}`, label: '3π/4' },
  { value: Math.PI, tex: String.raw`\pi`, label: 'π' },
  { value: 1.5 * Math.PI, tex: String.raw`\tfrac{3\pi}{2}`, label: '3π/2' },
  { value: 2 * Math.PI, tex: String.raw`2\pi`, label: '2π' },
];

/**
 * Formats θ nicely as a recognized π-fraction when close, otherwise in radians.
 */
export function formatAngleDisplay(theta: number): { tex: string; label: string; degrees: number } {
  const degrees = (theta * 180) / Math.PI;
  for (const item of SPECIAL_ANGLES) {
    if (Math.abs(theta - item.value) < 0.025) {
      return { tex: item.tex, label: item.label, degrees };
    }
  }
  const fixed = theta.toFixed(2);
  return { tex: fixed, label: `${fixed} rad`, degrees };
}

/**
 * Snaps θ gently to common benchmark angles when dragging near them.
 */
export function snapSpecialAngle(theta: number, tolerance = 0.04): number {
  for (const item of SPECIAL_ANGLES) {
    if (Math.abs(theta - item.value) <= tolerance) {
      return item.value;
    }
  }
  return theta;
}
