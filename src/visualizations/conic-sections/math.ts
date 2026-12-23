/**
 * A right-angled double cone (sides 45° from its axis) above the level plane z = 0.
 * Its apex stays at height 1, which keeps the cut at r = 1 / (1 + e cos θ) for every tilt.
 * The focus is the origin; the cone leans in the xz-plane.
 */
export const VIEW_X = 4;
export const VIEW_Y = 2.1;

const DEG = Math.PI / 180;
const FAR = 12; // beyond the visible window
const APEX_HEIGHT = 1;

export type ConicKind = 'circle' | 'ellipse' | 'parabola' | 'hyperbola';
export interface Point {
  x: number;
  y: number;
}
export interface Point3 extends Point {
  z: number;
}

/** e = sin(tilt) / sin(steepness of the cone's side), with a 45° side. */
export function eccentricityFromTilt(tiltDeg: number): number {
  return tiltDeg === 45 ? 1 : Math.SQRT2 * Math.sin(tiltDeg * DEG);
}

export function classifyConic(e: number): ConicKind {
  if (e === 0) return 'circle';
  if (e < 1) return 'ellipse';
  return e === 1 ? 'parabola' : 'hyperbola';
}

/** Point at polar angle θ from the focus. r is negative on the hyperbola's second branch. */
export function conicPoint(e: number, thetaDeg: number): Point & { r: number } {
  const c = Math.cos(thetaDeg * DEG);
  const r = 1 / (1 + e * c);
  return { r, x: r * c, y: r * Math.sin(thetaDeg * DEG) };
}

/** The cone's lower half cuts the first branch; its upper half cuts the second, if any. */
export function conicBranches(e: number): { lower: Point[]; upper: Point[] } {
  const angleWhere = (r: number) =>
    e === 0 ? 180 : Math.acos(Math.max(-1, Math.min(1, (1 / r - 1) / e))) / DEG;
  const sample = (from: number, to: number) =>
    Array.from({ length: 241 }, (_, i) => conicPoint(e, from + ((to - from) * i) / 240));
  const near = angleWhere(FAR);
  const far = angleWhere(-FAR);
  return { lower: sample(-near, near), upper: far < 180 ? sample(far, 360 - far) : [] };
}

/** The cone in space, plus the ball that rests on the plane and touches the cone all round. */
export function coneAtTilt(tiltDeg: number) {
  const sin = Math.sin(tiltDeg * DEG);
  const cos = Math.cos(tiltDeg * DEG);
  const ballRadius = APEX_HEIGHT / (1 + Math.SQRT2 * cos);
  const apex: Point3 = { x: ballRadius * Math.SQRT2 * sin, y: 0, z: APEX_HEIGHT };
  /** Unit direction of a side line, pointing down the lower half. turn = 0 is the raised side. */
  const side = (turnDeg: number): Point3 => {
    const a = Math.cos(turnDeg * DEG);
    return {
      x: (-sin - a * cos) / Math.SQRT2,
      y: Math.sin(turnDeg * DEG) / Math.SQRT2,
      z: (-cos + a * sin) / Math.SQRT2,
    };
  };
  /** End of a side line on one half of the cone: where it meets the plane, or far away. */
  const sideEnd = (turnDeg: number, half: 'lower' | 'upper'): Point3 => {
    const d = side(turnDeg);
    const sign = half === 'lower' ? 1 : -1;
    const hit = APEX_HEIGHT / (-d.z * sign);
    const t = sign * (hit > 0 ? Math.min(hit, 2 * FAR) : 2 * FAR);
    return { x: apex.x + t * d.x, y: t * d.y, z: apex.z + t * d.z };
  };
  const ringPoint = (d: Point3): Point3 => ({
    x: apex.x + ballRadius * d.x,
    y: ballRadius * d.y,
    z: apex.z + ballRadius * d.z,
  });
  /** Where the ball touches one side line. */
  const touch = (turnDeg: number) => ringPoint(side(turnDeg));
  /** For P on the cut: where its side line touches the ball, and its foot on the ring's plane. */
  const fromPoint = (p: Point & { r: number }) => {
    const t = Math.sign(p.r) * Math.hypot(p.x - apex.x, p.y, apex.z);
    const drop = apex.z * cos + (apex.x - p.x) * sin - ballRadius / Math.SQRT2;
    return {
      q: ringPoint({ x: (p.x - apex.x) / t, y: p.y / t, z: -apex.z / t }),
      foot: { x: p.x + drop * sin, y: p.y, z: drop * cos },
    };
  };
  const handle = { x: apex.x + 0.85 * sin, z: apex.z + 0.85 * cos };
  return { apex, ballRadius, handle, sideEnd, touch, fromPoint };
}

export function pickTilt(x: number, z: number): number {
  let best = 0;
  let bestDistance = Infinity;
  for (let tilt = 0; tilt <= 90; tilt++) {
    const { handle } = coneAtTilt(tilt);
    const distance = Math.hypot(handle.x - x, handle.z - z);
    if (distance < bestDistance) [best, bestDistance] = [tilt, distance];
  }
  return best;
}

function isInView(e: number, thetaDeg: number): boolean {
  const { x, y } = conicPoint(e, thetaDeg);
  return Math.abs(x) < VIEW_X - 0.15 && Math.abs(y) < VIEW_Y - 0.15;
}

/** Steps past angles whose point is off the picture, in the direction of travel. */
export function nextThetaInView(e: number, thetaDeg: number, direction: 1 | -1): number {
  let theta = thetaDeg;
  while (!isInView(e, theta)) theta = (theta + direction + 360) % 360;
  return theta;
}

export function pickTheta(e: number, x: number, y: number): number {
  let best = 0;
  let bestDistance = Infinity;
  for (let theta = 0; theta < 360; theta += 0.5) {
    if (!isInView(e, theta)) continue;
    const p = conicPoint(e, theta);
    const distance = Math.hypot(p.x - x, p.y - y);
    if (distance < bestDistance) [best, bestDistance] = [theta, distance];
  }
  return best;
}

/** Outline of a set of screen points (monotone chain). */
export function convexHull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (pts: Point[]) => {
    const out: Point[] = [];
    for (const p of pts) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2);
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}
