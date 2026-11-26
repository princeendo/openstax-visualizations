export type ProductPresetId = 'linear' | 'wave' | 'one-flat';

export interface ProductPreset {
  id: ProductPresetId;
  label: string;
  formulaTex: string;
  uTex: string;
  vTex: string;
  maxU: number;
  maxV: number;
  note: string;
}

export interface ProductEval {
  u: number;
  v: number;
  duDxExact: number;
  dvDxExact: number;
  uNext: number;
  vNext: number;
  du: number;
  dv: number;
  baseArea: number;
  rightStripArea: number;
  topStripArea: number;
  cornerArea: number;
  totalDeltaArea: number;
  totalRate: number;
  vDuDx: number;
  uDvDx: number;
  cornerRate: number;
  exactDerivative: number;
  naiveRateTrap: number;
  naiveExactTrap: number;
}

export const X_MIN = 0;
export const X_MAX = 2.2;
export const DX_MIN = 0.02;
export const DX_MAX = 1.2;

export const PRODUCT_PRESETS: ProductPreset[] = [
  {
    id: 'linear',
    label: 'Linear × Linear',
    formulaTex: String.raw`(x + 1)(0.6x + 0.8)`,
    uTex: String.raw`u(x) = x + 1`,
    vTex: String.raw`v(x) = 0.6x + 0.8`,
    maxU: 4.6,
    maxV: 3.1,
    note: 'Both width u(x) and height v(x) grow steadily, forming a clean L-shaped border.',
  },
  {
    id: 'wave',
    label: 'Wave × Linear',
    formulaTex: String.raw`(1 + 0.8\sin x)(1.2 + 0.4x)`,
    uTex: String.raw`u(x) = 1 + 0.8\sin x`,
    vTex: String.raw`v(x) = 1.2 + 0.4x`,
    maxU: 2.3,
    maxV: 2.8,
    note: 'Near x = π/2, u(x) levels off so almost all new area comes from u·Δv.',
  },
  {
    id: 'one-flat',
    label: 'Constant Width',
    formulaTex: String.raw`2.2\,(0.7x + 0.8)`,
    uTex: String.raw`u(x) = 2.2`,
    vTex: String.raw`v(x) = 0.7x + 0.8`,
    maxU: 3.0,
    maxV: 3.4,
    note: 'With width held constant (u′ = 0), Δu = 0 collapses the right strip and corner to zero.',
  },
];

export function getProductPreset(id: ProductPresetId): ProductPreset {
  return PRODUCT_PRESETS.find((p) => p.id === id) ?? PRODUCT_PRESETS[0];
}

export function evaluateFactors(
  preset: ProductPresetId,
  x: number,
): { u: number; v: number; duDx: number; dvDx: number } {
  switch (preset) {
    case 'linear':
      return {
        u: x + 1,
        v: 0.6 * x + 0.8,
        duDx: 1,
        dvDx: 0.6,
      };
    case 'wave':
      return {
        u: 1 + 0.8 * Math.sin(x),
        v: 1.2 + 0.4 * x,
        duDx: 0.8 * Math.cos(x),
        dvDx: 0.4,
      };
    case 'one-flat':
      return {
        u: 2.2,
        v: 0.7 * x + 0.8,
        duDx: 0,
        dvDx: 0.7,
      };
  }
}

export function evaluateProductGeometry(
  preset: ProductPresetId,
  x: number,
  dx: number,
): ProductEval {
  const safeDx = Math.max(1e-6, dx);
  const curr = evaluateFactors(preset, x);
  const next = evaluateFactors(preset, x + safeDx);

  const du = next.u - curr.u;
  const dv = next.v - curr.v;

  const baseArea = curr.u * curr.v;
  const rightStripArea = du * curr.v;
  const topStripArea = curr.u * dv;
  const cornerArea = du * dv;
  const totalDeltaArea = next.u * next.v - baseArea;

  const vDuDx = (du / safeDx) * curr.v;
  const uDvDx = curr.u * (dv / safeDx);
  const cornerRate = cornerArea / safeDx;
  const totalRate = totalDeltaArea / safeDx;

  const exactDerivative = curr.u * curr.dvDx + curr.v * curr.duDx;
  const naiveRateTrap = (du / safeDx) * (dv / safeDx);
  const naiveExactTrap = curr.duDx * curr.dvDx;

  return {
    u: curr.u,
    v: curr.v,
    duDxExact: curr.duDx,
    dvDxExact: curr.dvDx,
    uNext: next.u,
    vNext: next.v,
    du,
    dv,
    baseArea,
    rightStripArea,
    topStripArea,
    cornerArea,
    totalDeltaArea,
    totalRate,
    vDuDx,
    uDvDx,
    cornerRate,
    exactDerivative,
    naiveRateTrap,
    naiveExactTrap,
  };
}

/**
 * Maps a dragged pointer position (targetU, targetV) back onto the closest Δx in [minDx, maxDx]
 * along the parametric outer corner curve (u(x + Δx), v(x + Δx)).
 */
export function fitDeltaXFromCorner(
  preset: ProductPresetId,
  x: number,
  targetU: number,
  targetV: number,
  minDx = DX_MIN,
  maxDx = DX_MAX,
): number {
  const samples = 48;
  let bestDx = minDx;
  let bestDist2 = Infinity;

  const dist2At = (d: number) => {
    const pt = evaluateFactors(preset, x + d);
    const eu = pt.u - targetU;
    const ev = pt.v - targetV;
    return eu * eu + ev * ev;
  };

  for (let i = 0; i <= samples; i += 1) {
    const d = minDx + ((maxDx - minDx) * i) / samples;
    const dist2 = dist2At(d);
    if (dist2 < bestDist2) {
      bestDist2 = dist2;
      bestDx = d;
    }
  }

  const step = (maxDx - minDx) / samples;
  let lo = Math.max(minDx, bestDx - step);
  let hi = Math.min(maxDx, bestDx + step);
  const phi = (Math.sqrt(5) - 1) / 2;

  for (let iter = 0; iter < 20; iter += 1) {
    const m1 = hi - phi * (hi - lo);
    const m2 = lo + phi * (hi - lo);
    if (dist2At(m1) < dist2At(m2)) {
      hi = m2;
    } else {
      lo = m1;
    }
  }

  return (lo + hi) / 2;
}
