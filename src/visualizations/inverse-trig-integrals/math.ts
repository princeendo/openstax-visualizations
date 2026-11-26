import { clamp, type ViewportBounds } from '../shared/plot';

export type InverseTrigPresetId = 'arcsin' | 'arctan';

export const ARCSIN_X_MIN = -0.95;
export const ARCSIN_X_MAX = 0.95;
export const ARCTAN_X_MIN = -4.0;
export const ARCTAN_X_MAX = 4.0;

export const ARCSIN_VIEWPORT: ViewportBounds = {
  xMin: -1.25,
  xMax: 1.25,
  yMin: -0.35,
  yMax: 3.6,
};

export const ARCTAN_VIEWPORT: ViewportBounds = {
  xMin: -4.4,
  xMax: 4.4,
  yMin: -0.25,
  yMax: 1.25,
};

export function clampXForPreset(preset: InverseTrigPresetId, rawX: number): number {
  return preset === 'arcsin'
    ? clamp(rawX, ARCSIN_X_MIN, ARCSIN_X_MAX)
    : clamp(rawX, ARCTAN_X_MIN, ARCTAN_X_MAX);
}

export function evaluateArcsinIntegrand(t: number): number | null {
  if (!Number.isFinite(t) || Math.abs(t) >= 1) return null;
  return 1 / Math.sqrt(1 - t * t);
}

export function evaluateArctanIntegrand(t: number): number {
  return 1 / (1 + t * t);
}

export function evaluateIntegrand(preset: InverseTrigPresetId, t: number): number | null {
  return preset === 'arcsin' ? evaluateArcsinIntegrand(t) : evaluateArctanIntegrand(t);
}

export interface InverseTrigSummary {
  preset: InverseTrigPresetId;
  x: number;
  theta: number;
  thetaDegrees: number;
  integrandAtX: number;
  adjacent: number;
  opposite: number;
  hypotenuse: number;
  isNegative: boolean;
}

export function evaluateInverseTrigSummary(
  preset: InverseTrigPresetId,
  rawX: number,
): InverseTrigSummary {
  const x = clampXForPreset(preset, rawX);
  if (preset === 'arcsin') {
    const theta = Math.asin(x);
    const adjacent = Math.sqrt(Math.max(0, 1 - x * x));
    return {
      preset,
      x,
      theta,
      thetaDegrees: (theta * 180) / Math.PI,
      integrandAtX: 1 / Math.max(1e-6, adjacent),
      adjacent,
      opposite: x,
      hypotenuse: 1,
      isNegative: x < -1e-9,
    };
  }

  const theta = Math.atan(x);
  return {
    preset,
    x,
    theta,
    thetaDegrees: (theta * 180) / Math.PI,
    integrandAtX: 1 / (1 + x * x),
    adjacent: 1,
    opposite: x,
    hypotenuse: Math.hypot(1, x),
    isNegative: x < -1e-9,
  };
}

export function matchPiFractionLabel(theta: number): string | null {
  const candidates: Array<{ val: number; label: string }> = [
    { val: -Math.PI / 2, label: '−π/2' },
    { val: -Math.PI / 3, label: '−π/3' },
    { val: -Math.PI / 4, label: '−π/4' },
    { val: -Math.PI / 6, label: '−π/6' },
    { val: 0, label: '0' },
    { val: Math.PI / 6, label: 'π/6' },
    { val: Math.PI / 4, label: 'π/4' },
    { val: Math.PI / 3, label: 'π/3' },
    { val: Math.PI / 2, label: 'π/2' },
  ];
  for (const item of candidates) {
    if (Math.abs(theta - item.val) < 0.008) {
      return item.label;
    }
  }
  return null;
}

export function buildAngleSectorPath(
  cx: number,
  cy: number,
  radius: number,
  theta: number,
): string {
  if (Math.abs(theta) < 1e-4) return '';
  const endX = cx + radius * Math.cos(theta);
  const endY = cy - radius * Math.sin(theta);
  const sweepFlag = theta > 0 ? 0 : 1;
  const largeArcFlag = Math.abs(theta) > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${cx + radius} ${cy} A ${radius} ${radius} 0 ${largeArcFlag} ${sweepFlag} ${endX.toFixed(2)} ${endY.toFixed(2)} Z`;
}

export function buildArcPath(
  cx: number,
  cy: number,
  radius: number,
  theta: number,
): string {
  if (Math.abs(theta) < 1e-4) return '';
  const endX = cx + radius * Math.cos(theta);
  const endY = cy - radius * Math.sin(theta);
  const sweepFlag = theta > 0 ? 0 : 1;
  const largeArcFlag = Math.abs(theta) > Math.PI ? 1 : 0;
  return `M ${cx + radius} ${cy} A ${radius} ${radius} 0 ${largeArcFlag} ${sweepFlag} ${endX.toFixed(2)} ${endY.toFixed(2)}`;
}

export function sampleArcsinCurve(steps = 240): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  const tMin = -0.985;
  const tMax = 0.985;
  for (let i = 0; i <= steps; i += 1) {
    const t = tMin + (i / steps) * (tMax - tMin);
    const y = evaluateArcsinIntegrand(t);
    pts.push({ x: t, y: y ?? Number.NaN });
  }
  return pts;
}

export function sampleArctanCurve(
  tMin: number,
  tMax: number,
  steps = 240,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = tMin + (i / steps) * (tMax - tMin);
    pts.push({ x: t, y: evaluateArctanIntegrand(t) });
  }
  return pts;
}
