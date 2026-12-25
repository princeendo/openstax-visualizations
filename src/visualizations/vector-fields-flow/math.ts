import { clamp, type ViewportBounds } from '../shared/plot';

export interface Vec2 {
  x: number;
  y: number;
}

export type VectorFieldPresetId = 'source' | 'vortex' | 'saddle' | 'swirl' | 'shear';

export interface VectorFieldPresetMeta {
  id: VectorFieldPresetId;
  label: string;
  shortLabel: string;
  formulaTex: string;
  hintLabel: string;
  description: string;
}

export interface FieldArrow {
  x: number;
  y: number;
  endX: number;
  endY: number;
  fx: number;
  fy: number;
  mag: number;
  strengthNorm: number;
}

export interface TracerParticle {
  id: number;
  x: number;
  y: number;
  seedX: number;
  seedY: number;
  trail: Vec2[];
  isUser: boolean;
  stepsAlive: number;
}

export interface Segment2D {
  a: Vec2;
  b: Vec2;
}

export const VECTOR_FIELD_BOUNDS: ViewportBounds = {
  xMin: -3.5,
  xMax: 3.5,
  yMin: -3.2,
  yMax: 3.2,
};

export const VECTOR_FIELD_PRESETS: VectorFieldPresetMeta[] = [
  {
    id: 'source',
    label: 'Radial Source ⟨x, y⟩',
    shortLabel: 'Radial Source',
    formulaTex: String.raw`\vec{F}(x,y)=\langle x,\,y\rangle`,
    hintLabel: 'Equipotential circles (x² + y² = c)',
    description: 'Outward radial expansion with positive divergence (∇·F = 2) and zero rotation.',
  },
  {
    id: 'vortex',
    label: 'Rotation Vortex ⟨−y, x⟩',
    shortLabel: 'Rotation Vortex',
    formulaTex: String.raw`\vec{F}(x,y)=\langle -y,\,x\rangle`,
    hintLabel: 'Circular streamlines (x² + y² = c)',
    description: 'Pure counterclockwise circulation with zero divergence and constant curl = 2.',
  },
  {
    id: 'saddle',
    label: 'Hyperbolic Saddle ⟨x, −y⟩',
    shortLabel: 'Hyperbolic Saddle',
    formulaTex: String.raw`\vec{F}(x,y)=\langle x,\,-y\rangle`,
    hintLabel: 'Hyperbolic streamlines (xy = c)',
    description:
      'Compresses vertically along y while stretching horizontally along x (div = 0, curl = 0).',
  },
  {
    id: 'swirl',
    label: 'Swirling Sink ⟨−0.4x − y, x − 0.4y⟩',
    shortLabel: 'Swirling Sink',
    formulaTex: String.raw`\vec{F}(x,y)=\langle -0.4x-y,\,x-0.4y\rangle`,
    hintLabel: 'Inward spiral streamlines',
    description: 'Balances inward radial sink (div = −0.8) with counterclockwise spin (curl = 2).',
  },
  {
    id: 'shear',
    label: 'Shear Wind ⟨y, 0.25 sin x⟩',
    shortLabel: 'Shear Wind',
    formulaTex: String.raw`\vec{F}(x,y)=\langle y,\,0.25\sin x\rangle`,
    hintLabel: 'Hamiltonian contours (½y² + ¼cos x = c)',
    description:
      'Horizontal shear driven by y coupled with sinusoidal vertical restoring/tipping force.',
  },
];

export function getVectorFieldPreset(id: VectorFieldPresetId): VectorFieldPresetMeta {
  return VECTOR_FIELD_PRESETS.find((preset) => preset.id === id) ?? VECTOR_FIELD_PRESETS[0];
}

/**
 * Evaluates the 2D vector field F(x, y) = <P(x, y), Q(x, y)>.
 */
export function evalVectorField(presetId: VectorFieldPresetId, x: number, y: number): Vec2 {
  switch (presetId) {
    case 'source':
      return { x, y };
    case 'vortex':
      return { x: -y, y: x };
    case 'saddle':
      return { x, y: -y };
    case 'swirl':
      return { x: -0.4 * x - y, y: x - 0.4 * y };
    case 'shear':
      return { x: y, y: 0.25 * Math.sin(x) };
  }
}

/**
 * Analytical divergence (P_x + Q_y) and scalar curl (Q_x - P_y) at (x, y).
 */
export function evalDivergenceAndCurl(
  presetId: VectorFieldPresetId,
  x: number,
  _y: number,
): { div: number; curl: number } {
  switch (presetId) {
    case 'source':
      return { div: 2, curl: 0 };
    case 'vortex':
      return { div: 0, curl: 2 };
    case 'saddle':
      return { div: 0, curl: 0 };
    case 'swirl':
      return { div: -0.8, curl: 2 };
    case 'shear':
      return { div: 0, curl: 0.25 * Math.cos(x) - 1 };
  }
}

/**
 * Builds normalized + smoothly magnitude-scaled field arrows on a regular grid.
 */
export function buildFieldArrowGrid(
  presetId: VectorFieldPresetId,
  cols = 13,
  rows = 11,
  arrowScale = 1,
  bounds: ViewportBounds = VECTOR_FIELD_BOUNDS,
): FieldArrow[] {
  const safeCols = Math.max(3, Math.floor(cols));
  const safeRows = Math.max(3, Math.floor(rows));
  const xSpan = bounds.xMax - bounds.xMin;
  const ySpan = bounds.yMax - bounds.yMin;
  const dx = xSpan / safeCols;
  const dy = ySpan / safeRows;
  const baseStep = Math.min(dx, dy);

  const arrows: FieldArrow[] = [];

  for (let i = 0; i < safeCols; i += 1) {
    const x = bounds.xMin + (i + 0.5) * dx;
    for (let j = 0; j < safeRows; j += 1) {
      const y = bounds.yMin + (j + 0.5) * dy;
      const { x: fx, y: fy } = evalVectorField(presetId, x, y);
      const mag = Math.hypot(fx, fy);
      if (!Number.isFinite(mag) || mag < 1e-6) {
        continue;
      }
      const strengthNorm = Math.tanh(mag / 2.4);
      const worldLen = baseStep * (0.28 + 0.44 * strengthNorm) * clamp(arrowScale, 0.35, 1.85);
      const ux = fx / mag;
      const uy = fy / mag;

      arrows.push({
        x,
        y,
        endX: x + ux * worldLen,
        endY: y + uy * worldLen,
        fx,
        fy,
        mag,
        strengthNorm,
      });
    }
  }

  return arrows;
}

/**
 * Advances a particle position by dt along F(x, y) using 4th-order Runge-Kutta.
 */
export function stepTracerRK4(
  presetId: VectorFieldPresetId,
  x: number,
  y: number,
  dt: number,
): Vec2 {
  const k1 = evalVectorField(presetId, x, y);
  const k2 = evalVectorField(presetId, x + 0.5 * dt * k1.x, y + 0.5 * dt * k1.y);
  const k3 = evalVectorField(presetId, x + 0.5 * dt * k2.x, y + 0.5 * dt * k2.y);
  const k4 = evalVectorField(presetId, x + dt * k3.x, y + dt * k3.y);

  return {
    x: x + (dt / 6) * (k1.x + 2 * k2.x + 2 * k3.x + k4.x),
    y: y + (dt / 6) * (k1.y + 2 * k2.y + 2 * k3.y + k4.y),
  };
}

export function isInsideFieldBounds(
  x: number,
  y: number,
  bounds: ViewportBounds = VECTOR_FIELD_BOUNDS,
  margin = 0.08,
): boolean {
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= bounds.xMin - margin &&
    x <= bounds.xMax + margin &&
    y >= bounds.yMin - margin &&
    y <= bounds.yMax + margin
  );
}

/**
 * Generates 6 canonical pre-seeded tracer positions tailored to reveal each preset's flow geometry.
 */
export function getPresetSeedPoints(presetId: VectorFieldPresetId): Vec2[] {
  switch (presetId) {
    case 'source':
      return [
        { x: 0.45, y: 0.25 },
        { x: -0.4, y: 0.35 },
        { x: -0.5, y: -0.25 },
        { x: 0.35, y: -0.45 },
        { x: 0.1, y: 0.55 },
        { x: -0.1, y: -0.55 },
      ];
    case 'vortex':
      return [
        { x: 0.9, y: 0 },
        { x: 0, y: 1.5 },
        { x: -2.1, y: 0 },
        { x: 0, y: -2.6 },
        { x: 1.4, y: 1.4 },
        { x: -1.3, y: -1.3 },
      ];
    case 'saddle':
      return [
        { x: 0.35, y: 2.5 },
        { x: -0.35, y: 2.5 },
        { x: 0.35, y: -2.5 },
        { x: -0.35, y: -2.5 },
        { x: 0.9, y: 1.6 },
        { x: -0.9, y: -1.6 },
      ];
    case 'swirl':
      return [
        { x: 2.6, y: 0.4 },
        { x: -2.6, y: -0.4 },
        { x: 0.4, y: 2.5 },
        { x: -0.4, y: -2.5 },
        { x: 2.0, y: -1.8 },
        { x: -2.0, y: 1.8 },
      ];
    case 'shear':
      return [
        { x: -2.8, y: 1.8 },
        { x: 2.8, y: -1.8 },
        { x: -2.6, y: 0.55 },
        { x: 2.6, y: -0.55 },
        { x: -0.8, y: 0.85 },
        { x: 2.4, y: 0.35 },
      ];
  }
}

export function createSeedTracers(presetId: VectorFieldPresetId, startId = 1): TracerParticle[] {
  return getPresetSeedPoints(presetId).map((pt, idx) => ({
    id: startId + idx,
    x: pt.x,
    y: pt.y,
    seedX: pt.x,
    seedY: pt.y,
    trail: [{ x: pt.x, y: pt.y }],
    isUser: false,
    stepsAlive: 0,
  }));
}

/**
 * Advances all tracers by dt and respawns tracers that exit the viewport or stall at a sink.
 */
export function advanceTracers(
  tracers: ReadonlyArray<TracerParticle>,
  presetId: VectorFieldPresetId,
  dt: number,
  maxTrailLength = 26,
  bounds: ViewportBounds = VECTOR_FIELD_BOUNDS,
): TracerParticle[] {
  const safeDt = clamp(dt, 0, 0.05);
  return tracers.map((particle) => {
    const next = stepTracerRK4(presetId, particle.x, particle.y, safeDt);
    const vel = evalVectorField(presetId, next.x, next.y);
    const speed = Math.hypot(vel.x, vel.y);
    const out = !isInsideFieldBounds(next.x, next.y, bounds, 0.04);
    const stalledAtFixedPoint = speed < 0.05 && particle.stepsAlive > 25;
    const tooOld = particle.stepsAlive > 420;

    if (out || stalledAtFixedPoint || tooOld) {
      return {
        ...particle,
        x: particle.seedX,
        y: particle.seedY,
        trail: [{ x: particle.seedX, y: particle.seedY }],
        stepsAlive: 0,
      };
    }

    const last = particle.trail[particle.trail.length - 1];
    const moved = !last || Math.hypot(next.x - last.x, next.y - last.y) > 0.035;
    const nextTrail = moved ? [...particle.trail, next].slice(-maxTrailLength) : particle.trail;

    return {
      ...particle,
      x: next.x,
      y: next.y,
      trail: nextTrail,
      stepsAlive: particle.stepsAlive + 1,
    };
  });
}

function interpolateZero(p1: Vec2, p2: Vec2, v1: number, v2: number): Vec2 | null {
  const dv = v2 - v1;
  if (Math.abs(dv) < 1e-12) return null;
  const t = clamp(-v1 / dv, 0, 1);
  return {
    x: p1.x + (p2.x - p1.x) * t,
    y: p1.y + (p2.y - p1.y) * t,
  };
}

/**
 * Extracts level-curve segments phi(x, y) = level via marching squares on a regular grid.
 */
export function extractContourSegments(
  scalarFn: (x: number, y: number) => number,
  levels: ReadonlyArray<number>,
  bounds: ViewportBounds = VECTOR_FIELD_BOUNDS,
  nx = 46,
  ny = 42,
): Segment2D[] {
  const values: number[][] = [];
  const xs: number[] = [];
  const ys: number[] = [];

  for (let i = 0; i <= nx; i += 1) {
    xs.push(bounds.xMin + ((bounds.xMax - bounds.xMin) * i) / nx);
  }
  for (let j = 0; j <= ny; j += 1) {
    ys.push(bounds.yMin + ((bounds.yMax - bounds.yMin) * j) / ny);
  }

  for (let i = 0; i <= nx; i += 1) {
    const col: number[] = [];
    for (let j = 0; j <= ny; j += 1) {
      col.push(scalarFn(xs[i], ys[j]));
    }
    values.push(col);
  }

  const segments: Segment2D[] = [];

  for (const level of levels) {
    for (let i = 0; i < nx; i += 1) {
      for (let j = 0; j < ny; j += 1) {
        const pBL = { x: xs[i], y: ys[j] };
        const pBR = { x: xs[i + 1], y: ys[j] };
        const pTR = { x: xs[i + 1], y: ys[j + 1] };
        const pTL = { x: xs[i], y: ys[j + 1] };

        const vBL = values[i][j] - level;
        const vBR = values[i + 1][j] - level;
        const vTR = values[i + 1][j + 1] - level;
        const vTL = values[i][j + 1] - level;

        const crossings: Vec2[] = [];
        if (vBL < 0 !== vBR < 0) {
          const pt = interpolateZero(pBL, pBR, vBL, vBR);
          if (pt) crossings.push(pt);
        }
        if (vBR < 0 !== vTR < 0) {
          const pt = interpolateZero(pBR, pTR, vBR, vTR);
          if (pt) crossings.push(pt);
        }
        if (vTR < 0 !== vTL < 0) {
          const pt = interpolateZero(pTR, pTL, vTR, vTL);
          if (pt) crossings.push(pt);
        }
        if (vTL < 0 !== vBL < 0) {
          const pt = interpolateZero(pTL, pBL, vTL, vBL);
          if (pt) crossings.push(pt);
        }

        if (crossings.length === 2) {
          segments.push({ a: crossings[0], b: crossings[1] });
        } else if (crossings.length === 4) {
          segments.push({ a: crossings[0], b: crossings[1] });
          segments.push({ a: crossings[2], b: crossings[3] });
        }
      }
    }
  }

  return segments;
}

/**
 * Generates visual equipotential / streamline hint curves (polylines + segments) for a preset.
 */
export function buildPresetHintCurves(
  presetId: VectorFieldPresetId,
  bounds: ViewportBounds = VECTOR_FIELD_BOUNDS,
): { polylines: Vec2[][]; segments: Segment2D[] } {
  if (presetId === 'source' || presetId === 'vortex') {
    const radii = [0.65, 1.25, 1.85, 2.45, 3.05];
    const polylines = radii.map((r) => {
      const pts: Vec2[] = [];
      const steps = 72;
      for (let k = 0; k <= steps; k += 1) {
        const theta = (k / steps) * Math.PI * 2;
        pts.push({ x: r * Math.cos(theta), y: r * Math.sin(theta) });
      }
      return pts;
    });
    return { polylines, segments: [] };
  }

  if (presetId === 'saddle') {
    const segments = extractContourSegments(
      (x, y) => x * y,
      [-2.4, -1.2, -0.45, 0.45, 1.2, 2.4],
      bounds,
    );
    return { polylines: [], segments };
  }

  if (presetId === 'swirl') {
    const startAngles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
    const polylines = startAngles.map((a0) => {
      const pts: Vec2[] = [];
      const steps = 90;
      for (let k = 0; k <= steps; k += 1) {
        const t = (k / steps) * 2.5 * Math.PI;
        const r = 3.1 * Math.exp(-0.4 * t);
        pts.push({ x: r * Math.cos(a0 + t), y: r * Math.sin(a0 + t) });
      }
      return pts;
    });
    return { polylines, segments: [] };
  }

  // shear: Hamiltonian H(x, y) = 0.5 y^2 + 0.25 cos(x)
  const segments = extractContourSegments(
    (x, y) => 0.5 * y * y + 0.25 * Math.cos(x),
    [-0.08, 0.08, 0.25, 0.65, 1.25, 2.1],
    bounds,
  );
  return { polylines: [], segments };
}

// Eight substeps per clock mark. Stop on exit, never join a reset to its trail.
export const MARK_INTERVAL = Math.PI / 8;
export function timedTrail(id: VectorFieldPresetId, start: Vec2, ticks: number) {
  const points = [start];
  let distance = 0,
    exited = false;
  for (let k = 1; k <= ticks; k++) {
    const p = points[k - 1];
    const q = stepTracerRK4(id, p.x, p.y, MARK_INTERVAL / 8);
    distance += Math.hypot(q.x - p.x, q.y - p.y);
    points.push(q);
    if (!isInsideFieldBounds(q.x, q.y, VECTOR_FIELD_BOUNDS, 0)) {
      exited = true;
      break;
    }
  }
  return { points, exited, distance, marks: points.filter((_, i) => i % 8 === 0) };
}
