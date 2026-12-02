export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  depth: number;
  scaleFactor: number;
}

export interface Camera3D {
  yaw: number;
  pitch: number;
  scale: number;
  cx: number;
  cy: number;
  distance?: number;
}

export interface SurfaceQuad {
  points: [Vec3, Vec3, Vec3, Vec3];
  screenPoints: [Point2D, Point2D, Point2D, Point2D];
  svgPoints: string;
  depth: number;
  zMid: number;
  shade: number;
  u: number;
  v: number;
}

const LIGHT_DIR = normalize3({ x: 0.45, y: 0.35, z: 0.82 });

export function add3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function sub3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scale3(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function dot3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function norm3(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function normalize3(v: Vec3): Vec3 {
  const n = norm3(v);
  if (n < 1e-12 || !Number.isFinite(n)) {
    return { x: 0, y: 0, z: 0 };
  }
  return { x: v.x / n, y: v.y / n, z: v.z / n };
}

export function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

/**
 * Right-handed Z-up 3D-to-SVG projection.
 * At default textbook angles (yaw = 0.65, pitch = 0.45), +x points down-left,
 * +y points down-right, and +z points straight up.
 */
export function project3D(p: Vec3, camera: Camera3D): ProjectedPoint {
  const cosYaw = Math.cos(camera.yaw);
  const sinYaw = Math.sin(camera.yaw);
  const cosPitch = Math.cos(camera.pitch);
  const sinPitch = Math.sin(camera.pitch);

  const eye: Vec3 = {
    x: cosPitch * cosYaw,
    y: cosPitch * sinYaw,
    z: sinPitch,
  };
  const right: Vec3 = {
    x: -sinYaw,
    y: cosYaw,
    z: 0,
  };
  const up: Vec3 = {
    x: -sinPitch * cosYaw,
    y: -sinPitch * sinYaw,
    z: cosPitch,
  };

  const rx = dot3(p, right);
  const ry = dot3(p, up);
  const depth = dot3(p, eye);

  const dist = camera.distance ?? 16;
  const scaleFactor = Number.isFinite(dist)
    ? dist / Math.max(2.5, dist - depth)
    : 1;

  return {
    x: camera.cx + rx * camera.scale * scaleFactor,
    y: camera.cy - ry * camera.scale * scaleFactor,
    depth,
    scaleFactor,
  };
}

export function build3DPolylinePath(
  points: ReadonlyArray<Vec3>,
  camera: Camera3D,
): string {
  const parts: string[] = [];
  let penDown = false;

  for (const pt of points) {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y) || !Number.isFinite(pt.z)) {
      penDown = false;
      continue;
    }
    const proj = project3D(pt, camera);
    if (!Number.isFinite(proj.x) || !Number.isFinite(proj.y)) {
      penDown = false;
      continue;
    }
    parts.push(`${penDown ? 'L' : 'M'} ${proj.x.toFixed(2)} ${proj.y.toFixed(2)}`);
    penDown = true;
  }

  return parts.join(' ');
}

export function arrowHead2D(
  from: Point2D,
  to: Point2D,
  size = 9,
): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len < 2) {
    return '';
  }

  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const baseX = to.x - ux * size;
  const baseY = to.y - uy * size;
  const halfWidth = size * 0.42;

  const leftX = baseX + px * halfWidth;
  const leftY = baseY + py * halfWidth;
  const rightX = baseX - px * halfWidth;
  const rightY = baseY - py * halfWidth;

  return `${to.x.toFixed(2)},${to.y.toFixed(2)} ${leftX.toFixed(2)},${leftY.toFixed(2)} ${rightX.toFixed(2)},${rightY.toFixed(2)}`;
}

export function sortByDepth<T extends { depth: number }>(
  items: ReadonlyArray<T>,
): T[] {
  return [...items].sort((a, b) => a.depth - b.depth);
}

function isFiniteVec3(v: Vec3 | null | undefined): v is Vec3 {
  return (
    v !== null &&
    v !== undefined &&
    Number.isFinite(v.x) &&
    Number.isFinite(v.y) &&
    Number.isFinite(v.z)
  );
}

export function sampleParametricSurface(
  fn: (u: number, v: number) => Vec3 | null,
  uRange: [number, number],
  vRange: [number, number],
  uSteps: number,
  vSteps: number,
  camera: Camera3D,
): SurfaceQuad[] {
  const safeU = Math.max(1, Math.floor(uSteps));
  const safeV = Math.max(1, Math.floor(vSteps));
  const [uMin, uMax] = uRange;
  const [vMin, vMax] = vRange;

  const grid: Array<Array<{ world: Vec3; proj: ProjectedPoint } | null>> = [];

  for (let i = 0; i <= safeU; i += 1) {
    const u = uMin + ((uMax - uMin) * i) / safeU;
    const row: Array<{ world: Vec3; proj: ProjectedPoint } | null> = [];
    for (let j = 0; j <= safeV; j += 1) {
      const v = vMin + ((vMax - vMin) * j) / safeV;
      const world = fn(u, v);
      if (!isFiniteVec3(world)) {
        row.push(null);
      } else {
        const proj = project3D(world, camera);
        row.push(
          Number.isFinite(proj.x) && Number.isFinite(proj.y)
            ? { world, proj }
            : null,
        );
      }
    }
    grid.push(row);
  }

  const quads: SurfaceQuad[] = [];

  for (let i = 0; i < safeU; i += 1) {
    const uMid = uMin + ((uMax - uMin) * (i + 0.5)) / safeU;
    for (let j = 0; j < safeV; j += 1) {
      const vMid = vMin + ((vMax - vMin) * (j + 0.5)) / safeV;
      const a = grid[i][j];
      const b = grid[i + 1][j];
      const c = grid[i + 1][j + 1];
      const d = grid[i][j + 1];

      if (!a || !b || !c || !d) continue;

      const diag1 = sub3(c.world, a.world);
      const diag2 = sub3(d.world, b.world);
      const normal = normalize3(cross3(diag1, diag2));
      const lambert = Math.abs(dot3(normal, LIGHT_DIR));
      const shade = 0.18 + lambert * (0.92 - 0.18);

      const depth = (a.proj.depth + b.proj.depth + c.proj.depth + d.proj.depth) / 4;
      const zMid = (a.world.z + b.world.z + c.world.z + d.world.z) / 4;

      const screenPoints: [Point2D, Point2D, Point2D, Point2D] = [
        { x: a.proj.x, y: a.proj.y },
        { x: b.proj.x, y: b.proj.y },
        { x: c.proj.x, y: c.proj.y },
        { x: d.proj.x, y: d.proj.y },
      ];

      const svgPoints = screenPoints
        .map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`)
        .join(' ');

      quads.push({
        points: [a.world, b.world, c.world, d.world],
        screenPoints,
        svgPoints,
        depth,
        zMid,
        shade,
        u: uMid,
        v: vMid,
      });
    }
  }

  return sortByDepth(quads);
}

export function sampleHeightSurface(
  fn: (x: number, y: number) => number,
  xRange: [number, number],
  yRange: [number, number],
  xSteps: number,
  ySteps: number,
  camera: Camera3D,
  zClamp?: [number, number],
): SurfaceQuad[] {
  return sampleParametricSurface(
    (x, y) => {
      const z = fn(x, y);
      if (!Number.isFinite(z)) return null;
      if (zClamp && (z < zClamp[0] || z > zClamp[1])) {
        return null;
      }
      return { x, y, z };
    },
    xRange,
    yRange,
    xSteps,
    ySteps,
    camera,
  );
}
