import { clamp } from '../shared/plot';

export const CONIC_SEMI_LATUS_RECTUM = 1.6;

export type ConicKind = 'circle' | 'ellipse' | 'parabola' | 'hyperbola';

export interface ConicPointResult {
  theta: number;
  r: number;
  x: number;
  y: number;
  pf: number;
  pd: number | null;
  ratio: number | null;
  directrixX: number | null;
  valid: boolean;
}

export interface ConicBranches {
  kind: ConicKind;
  directrixX: number | null;
  branches: Array<Array<{ x: number; y: number }>>;
  asymptotes: Array<{ x1: number; y1: number; x2: number; y2: number }>;
}

export function classifyConic(e: number): ConicKind {
  if (Math.abs(e) < 1e-4) return 'circle';
  if (e < 1 - 1e-4) return 'ellipse';
  if (Math.abs(e - 1) <= 1e-4) return 'parabola';
  return 'hyperbola';
}

export function evaluateConicPoint(
  e: number,
  theta: number,
  p = CONIC_SEMI_LATUS_RECTUM,
): ConicPointResult {
  const safeE = Math.max(0, e);
  const denom = 1 + safeE * Math.cos(theta);
  if (Math.abs(denom) < 1e-4) {
    return {
      theta,
      r: Infinity,
      x: Infinity,
      y: Infinity,
      pf: Infinity,
      pd: Infinity,
      ratio: null,
      directrixX: safeE > 1e-5 ? p / safeE : null,
      valid: false,
    };
  }

  const r = p / denom;
  const x = r * Math.cos(theta);
  const y = r * Math.sin(theta);
  const pf = Math.abs(r);
  const directrixX = safeE > 1e-5 ? p / safeE : null;
  const pd = directrixX !== null ? Math.abs(directrixX - x) : null;
  const ratio = pd !== null && pd > 1e-9 ? pf / pd : null;

  return {
    theta,
    r,
    x,
    y,
    pf,
    pd,
    ratio,
    directrixX,
    valid: true,
  };
}

function sampleAngleRange(
  e: number,
  p: number,
  start: number,
  end: number,
  steps: number,
  maxRadius = 18,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = start + ((end - start) * i) / steps;
    const res = evaluateConicPoint(e, t, p);
    if (!res.valid || Math.abs(res.r) > maxRadius) continue;
    pts.push({ x: res.x, y: res.y });
  }
  return pts;
}

export function sampleConicBranches(
  e: number,
  p = CONIC_SEMI_LATUS_RECTUM,
  stepsPerBranch = 240,
): ConicBranches {
  const safeE = Math.max(0, e);
  const kind = classifyConic(safeE);
  const directrixX = safeE > 1e-5 ? p / safeE : null;

  if (kind === 'circle' || kind === 'ellipse') {
    const loop = sampleAngleRange(safeE, p, 0, 2 * Math.PI, stepsPerBranch, 30);
    return {
      kind,
      directrixX,
      branches: [loop],
      asymptotes: [],
    };
  }

  if (kind === 'parabola') {
    const eps = 0.22;
    const branch = sampleAngleRange(
      1,
      p,
      -Math.PI + eps,
      Math.PI - eps,
      stepsPerBranch,
      24,
    );
    return {
      kind,
      directrixX,
      branches: [branch],
      asymptotes: [],
    };
  }

  // Hyperbola: e > 1
  const thetaAsym = Math.acos(-1 / safeE);
  const eps = 0.04;
  const nearBranch = sampleAngleRange(
    safeE,
    p,
    -thetaAsym + eps,
    thetaAsym - eps,
    stepsPerBranch,
    22,
  );
  const farBranch = sampleAngleRange(
    safeE,
    p,
    thetaAsym + eps,
    2 * Math.PI - thetaAsym - eps,
    stepsPerBranch,
    22,
  );

  // Asymptote center x_c = p * e / (e^2 - 1), slope = +- sqrt(e^2 - 1)
  const xc = (p * safeE) / (safeE * safeE - 1);
  const slope = Math.sqrt(safeE * safeE - 1);
  const dx = 10;
  const asymptotes = [
    { x1: xc - dx, y1: -slope * dx, x2: xc + dx, y2: slope * dx },
    { x1: xc - dx, y1: slope * dx, x2: xc + dx, y2: -slope * dx },
  ];

  return {
    kind,
    directrixX,
    branches: [nearBranch, farBranch],
    asymptotes,
  };
}

/**
 * Finds the conic parameter theta whose curve point is closest to pointer (wx, wy),
 * seamlessly supporting dragging onto either branch of a hyperbola.
 */
export function pickConicThetaFromPointer(
  e: number,
  wx: number,
  wy: number,
  p = CONIC_SEMI_LATUS_RECTUM,
): number {
  const safeE = Math.max(0, e);
  const kind = classifyConic(safeE);
  const phi = Math.atan2(wy, wx);

  if (kind === 'circle' || kind === 'ellipse') {
    return phi < 0 ? phi + 2 * Math.PI : phi;
  }

  if (kind === 'parabola') {
    return clamp(phi, -Math.PI + 0.28, Math.PI - 0.28);
  }

  // Hyperbola: compare distance to near branch vs far branch
  const thetaAsym = Math.acos(-1 / safeE);
  const margin = 0.14;
  const tNear = clamp(phi, -thetaAsym + margin, thetaAsym - margin);
  const pNear = evaluateConicPoint(safeE, tNear, p);

  const phiOpp = Math.atan2(-wy, -wx);
  const tOppRaw = phiOpp < 0 ? phiOpp + 2 * Math.PI : phiOpp;
  const tFar = clamp(tOppRaw, thetaAsym + margin, 2 * Math.PI - thetaAsym - margin);
  const pFar = evaluateConicPoint(safeE, tFar, p);

  const dNear = pNear.valid ? Math.hypot(pNear.x - wx, pNear.y - wy) : Infinity;
  const dFar = pFar.valid ? Math.hypot(pFar.x - wx, pFar.y - wy) : Infinity;

  return dFar < dNear ? tFar : tNear;
}
