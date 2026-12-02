import type { ViewportBounds } from '../shared/plot';

export type PolarSectorPresetId = 'annular-sector' | 'origin-wedge' | 'full-ring';
export type PolarIntegrandId = 'one' | 'r' | 'cos-mod';

export interface PolarSectorPresetMeta {
  id: PolarSectorPresetId;
  label: string;
  rMin: number;
  rMax: number;
  tMin: number;
  tMax: number;
  boundsTex: string;
  note: string;
}

export interface PolarIntegrandMeta {
  id: PolarIntegrandId;
  label: string;
  tex: string;
}

// 1:1 aspect ratio with origin shifted left (cx ~ 302) to leave x=574..788 clear for bar chart
export const POLAR_VIEWPORT: ViewportBounds = {
  xMin: -302 / (550 / 6.4),
  xMax: (800 - 302) / (550 / 6.4),
  yMin: -3.2,
  yMax: 3.2,
};

export const POLAR_SECTOR_PRESETS: PolarSectorPresetMeta[] = [
  {
    id: 'annular-sector',
    label: 'Annular Sector',
    rMin: 0.8,
    rMax: 2.8,
    tMin: Math.PI / 10,
    tMax: (4 * Math.PI) / 5,
    boundsTex: String.raw`0.8 \le r \le 2.8,\ \frac{\pi}{10} \le \theta \le \frac{4\pi}{5}`,
    note: 'Both wedges span the exact same Δr and Δθ, yet the outer cell arc r·Δθ is much wider than the inner cell.',
  },
  {
    id: 'origin-wedge',
    label: 'Origin Wedge (r₀=0)',
    rMin: 0,
    rMax: 2.8,
    tMin: Math.PI / 12,
    tMax: (3 * Math.PI) / 4,
    boundsTex: String.raw`0 \le r \le 2.8,\ \frac{\pi}{12} \le \theta \le \frac{3\pi}{4}`,
    note: 'At the innermost ring (r_in = 0), the inner arc collapses to zero and the polar cell pinches into a sharp triangle of area ½ (Δr)² Δθ.',
  },
  {
    id: 'full-ring',
    label: 'Full Annulus',
    rMin: 0.9,
    rMax: 2.7,
    tMin: 0,
    tMax: 2 * Math.PI,
    boundsTex: String.raw`0.9 \le r \le 2.7,\ 0 \le \theta \le 2\pi`,
    note: 'Refining nr and nθ shrinks each polar patch toward a tiny rectangle of dimensions Δr by r Δθ.',
  },
];

export const POLAR_INTEGRANDS: PolarIntegrandMeta[] = [
  { id: 'one', label: 'f = 1 (Area)', tex: '1' },
  { id: 'r', label: 'f = r', tex: 'r' },
  { id: 'cos-mod', label: 'f = 1 + 0.5 cos θ', tex: String.raw`1 + 0.5\cos\theta` },
];

export function getPolarSectorPreset(
  id: PolarSectorPresetId,
): PolarSectorPresetMeta {
  return POLAR_SECTOR_PRESETS.find((p) => p.id === id) ?? POLAR_SECTOR_PRESETS[0];
}

export function evaluatePolarIntegrand(
  integrand: PolarIntegrandId,
  r: number,
  theta: number,
): number {
  switch (integrand) {
    case 'one':
      return 1;
    case 'r':
      return r;
    case 'cos-mod':
      return 1 + 0.5 * Math.cos(theta);
  }
}

export function exactPolarIntegral(
  presetId: PolarSectorPresetId,
  integrand: PolarIntegrandId,
): number {
  const { rMin, rMax, tMin, tMax } = getPolarSectorPreset(presetId);
  const dT = tMax - tMin;
  const r2Term = 0.5 * (rMax * rMax - rMin * rMin);
  const r3Term = (rMax * rMax * rMax - rMin * rMin * rMin) / 3;

  switch (integrand) {
    case 'one':
      return dT * r2Term;
    case 'r':
      return dT * r3Term;
    case 'cos-mod': {
      const angularInt = dT + 0.5 * (Math.sin(tMax) - Math.sin(tMin));
      return angularInt * r2Term;
    }
  }
}

export interface PolarPatch {
  rIdx: number;
  thetaIdx: number;
  r0: number;
  r1: number;
  rMid: number;
  t0: number;
  t1: number;
  tMid: number;
  dr: number;
  dTheta: number;
  arcLengthMid: number;
  naiveArea: number;
  polarArea: number;
  fVal: number;
  weightedVolume: number;
}

export interface PolarGridSummary {
  nr: number;
  nTheta: number;
  dr: number;
  dTheta: number;
  patches: PolarPatch[];
  riemannSum: number;
  naiveSum: number;
  exactIntegral: number;
  absError: number;
}

export function computePolarGrid(
  presetId: PolarSectorPresetId,
  integrand: PolarIntegrandId,
  nr: number,
  nTheta: number,
): PolarGridSummary {
  const safeNr = Math.max(1, Math.round(nr));
  const safeNTheta = Math.max(1, Math.round(nTheta));
  const { rMin, rMax, tMin, tMax } = getPolarSectorPreset(presetId);

  const dr = (rMax - rMin) / safeNr;
  const dTheta = (tMax - tMin) / safeNTheta;
  const naiveArea = dr * dTheta;

  const patches: PolarPatch[] = [];
  let riemannSum = 0;
  let naiveSum = 0;

  for (let i = 0; i < safeNr; i += 1) {
    const r0 = rMin + i * dr;
    const r1 = r0 + dr;
    const rMid = 0.5 * (r0 + r1);
    const polarArea = rMid * dr * dTheta;

    for (let j = 0; j < safeNTheta; j += 1) {
      const t0 = tMin + j * dTheta;
      const t1 = t0 + dTheta;
      const tMid = 0.5 * (t0 + t1);
      const fVal = evaluatePolarIntegrand(integrand, rMid, tMid);
      const weightedVolume = fVal * polarArea;

      patches.push({
        rIdx: i,
        thetaIdx: j,
        r0,
        r1,
        rMid,
        t0,
        t1,
        tMid,
        dr,
        dTheta,
        arcLengthMid: rMid * dTheta,
        naiveArea,
        polarArea,
        fVal,
        weightedVolume,
      });

      riemannSum += weightedVolume;
      naiveSum += fVal * naiveArea;
    }
  }

  const exactIntegral = exactPolarIntegral(presetId, integrand);

  return {
    nr: safeNr,
    nTheta: safeNTheta,
    dr,
    dTheta,
    patches,
    riemannSum,
    naiveSum,
    exactIntegral,
    absError: Math.abs(riemannSum - exactIntegral),
  };
}

export function unwrapAngleInSector(
  rawAngle: number,
  tMin: number,
  tMax: number,
): number {
  let a = rawAngle;
  while (a < tMin) a += 2 * Math.PI;
  while (a > tMin + 2 * Math.PI) a -= 2 * Math.PI;
  if (a > tMax) {
    // Clamp to nearest endpoint along the circle
    const distToMax = a - tMax;
    const distToMin = tMin + 2 * Math.PI - a;
    return distToMax <= distToMin ? tMax : tMin;
  }
  return a;
}
