import { clamp } from '../shared/plot';

export interface Vec2 {
  x: number;
  y: number;
}

export type DotSignRegime = 'acute' | 'orthogonal' | 'obtuse' | 'degenerate';

export interface DotProjectionMetrics {
  dot: number;
  uNorm: number;
  vNorm: number;
  thetaRad: number | null;
  thetaDeg: number | null;
  geometricDot: number;
  comp: number;
  proj: Vec2;
  vPerp: Vec2;
  vPerpNorm: number;
  regime: DotSignRegime;
}

export interface AngleArcSpec {
  startAngle: number;
  endAngle: number;
  bisectorAngle: number;
  sweepCCW: boolean;
  largeArc: boolean;
}

export function dot2(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

export function norm2(v: Vec2): number {
  return Math.hypot(v.x, v.y);
}

export function computeDotProjection(u: Vec2, v: Vec2): DotProjectionMetrics {
  const uNorm = norm2(u);
  const vNorm = norm2(v);
  const dot = dot2(u, v);

  if (uNorm < 1e-9 || vNorm < 1e-9) {
    const proj = { x: 0, y: 0 };
    const vPerp = { ...v };
    return {
      dot: 0,
      uNorm,
      vNorm,
      thetaRad: null,
      thetaDeg: null,
      geometricDot: 0,
      comp: 0,
      proj,
      vPerp,
      vPerpNorm: vNorm,
      regime: 'degenerate',
    };
  }

  const cosTheta = clamp(dot / (uNorm * vNorm), -1, 1);
  const thetaRad = Math.acos(cosTheta);
  const thetaDeg = (thetaRad * 180) / Math.PI;
  const geometricDot = uNorm * vNorm * Math.cos(thetaRad);

  const uDotU = uNorm * uNorm;
  const scale = dot / uDotU;
  const rawProjX = u.x * scale;
  const rawProjY = u.y * scale;
  const proj: Vec2 = {
    x: Object.is(rawProjX, -0) ? 0 : rawProjX,
    y: Object.is(rawProjY, -0) ? 0 : rawProjY,
  };
  const vPerp: Vec2 = { x: v.x - proj.x, y: v.y - proj.y };
  const vPerpNorm = norm2(vPerp);
  const comp = dot / uNorm;

  let regime: DotSignRegime;
  if (Math.abs(cosTheta) <= 0.015) {
    regime = 'orthogonal';
  } else if (dot > 0) {
    regime = 'acute';
  } else {
    regime = 'obtuse';
  }

  return {
    dot,
    uNorm,
    vNorm,
    thetaRad,
    thetaDeg,
    geometricDot,
    comp,
    proj,
    vPerp,
    vPerpNorm,
    regime,
  };
}

export function computeProjectionLineEndpoints(
  u: Vec2,
  halfSpan = 12,
): [Vec2, Vec2] | null {
  const n = norm2(u);
  if (n < 1e-9) return null;
  const ux = u.x / n;
  const uy = u.y / n;
  return [
    { x: -ux * halfSpan, y: -uy * halfSpan },
    { x: ux * halfSpan, y: uy * halfSpan },
  ];
}

export function computeRightAngleMarker(
  proj: Vec2,
  u: Vec2,
  v: Vec2,
  size = 0.28,
): [Vec2, Vec2, Vec2] | null {
  const uNorm = norm2(u);
  const vPerp = { x: v.x - proj.x, y: v.y - proj.y };
  const vPerpNorm = norm2(vPerp);
  if (uNorm < 1e-6 || vPerpNorm < 0.25) return null;

  const s = Math.min(size, vPerpNorm * 0.45);
  const uHat = { x: u.x / uNorm, y: u.y / uNorm };
  const perpHat = { x: vPerp.x / vPerpNorm, y: vPerp.y / vPerpNorm };

  const comp = dot2(u, v) / uNorm;
  const alongSign = Math.abs(comp) < 0.35 ? 1 : comp >= 0 ? -1 : 1;

  const p1: Vec2 = {
    x: proj.x + alongSign * s * uHat.x,
    y: proj.y + alongSign * s * uHat.y,
  };
  const p2: Vec2 = {
    x: p1.x + s * perpHat.x,
    y: p1.y + s * perpHat.y,
  };
  const p3: Vec2 = {
    x: proj.x + s * perpHat.x,
    y: proj.y + s * perpHat.y,
  };

  return [p1, p2, p3];
}

export function computeAngleArcSpec(u: Vec2, v: Vec2): AngleArcSpec | null {
  if (norm2(u) < 1e-6 || norm2(v) < 1e-6) return null;
  const a1 = Math.atan2(u.y, u.x);
  const a2 = Math.atan2(v.y, v.x);
  let delta = a2 - a1;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  while (delta < -Math.PI) delta += 2 * Math.PI;

  if (Math.abs(delta) < 0.03) return null;

  return {
    startAngle: a1,
    endAngle: a1 + delta,
    bisectorAngle: a1 + delta / 2,
    sweepCCW: delta > 0,
    largeArc: Math.abs(delta) > Math.PI,
  };
}

export function makeOrthogonalVector(u: Vec2, referenceV: Vec2): Vec2 {
  const uNorm = norm2(u);
  if (uNorm < 1e-6) return { x: 0, y: 2.5 };
  const targetLen = clamp(norm2(referenceV), 1.5, 4.0);
  const cand1 = { x: (-u.y / uNorm) * targetLen, y: (u.x / uNorm) * targetLen };
  const cand2 = { x: (u.y / uNorm) * targetLen, y: (-u.x / uNorm) * targetLen };
  // Choose the perpendicular side closer to current v
  const d1 = Math.hypot(cand1.x - referenceV.x, cand1.y - referenceV.y);
  const d2 = Math.hypot(cand2.x - referenceV.x, cand2.y - referenceV.y);
  return d1 <= d2 ? cand1 : cand2;
}
