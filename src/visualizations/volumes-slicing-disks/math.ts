export type SlicePresetId = 'disk-paraboloid' | 'washer-lens' | 'square-slices';
export type SliceShape = 'disk' | 'washer' | 'square';

export interface SlicePresetMeta {
  id: SlicePresetId;
  label: string;
  shape: SliceShape;
  xMin: number;
  xMax: number;
  defaultSlice: number;
  formulaTex: string;
  areaTex: string;
}

export const SLICE_PRESETS: SlicePresetMeta[] = [
  {
    id: 'disk-paraboloid',
    label: 'Disks (Paraboloid)',
    shape: 'disk',
    xMin: 0,
    xMax: 3,
    defaultSlice: 1.5,
    formulaTex: String.raw`y = \sqrt{x + 0.2},\; x \in [0, 3]`,
    areaTex: String.raw`A(x) = \pi R(x)^2`,
  },
  {
    id: 'washer-lens',
    label: 'Washers (Ring)',
    shape: 'washer',
    xMin: 0,
    xMax: 3,
    defaultSlice: 1.4,
    formulaTex: String.raw`R = 1.6,\; r(x) = 0.4x + 0.3,\; x \in [0, 3]`,
    areaTex: String.raw`A(x) = \pi\bigl(R(x)^2 - r(x)^2\bigr)`,
  },
  {
    id: 'square-slices',
    label: 'Square Cross-Sections',
    shape: 'square',
    xMin: -2,
    xMax: 2,
    defaultSlice: 0.4,
    formulaTex: String.raw`\text{Base: } x^2 + y^2 \le 4,\; \text{squares } \perp x`,
    areaTex: String.raw`A(x) = s(x)^2 = (2y)^2`,
  },
];

export function getSlicePreset(id: SlicePresetId): SlicePresetMeta {
  return SLICE_PRESETS.find((p) => p.id === id) ?? SLICE_PRESETS[0];
}

export interface SliceEvaluation {
  x: number;
  shape: SliceShape;
  outerRadius: number;
  innerRadius: number;
  sideLength: number;
  area: number;
}

export function evaluateSlice(preset: SlicePresetId, x: number): SliceEvaluation {
  switch (preset) {
    case 'disk-paraboloid': {
      const xc = Math.max(-0.2, x);
      const R = Math.sqrt(xc + 0.2);
      return {
        x,
        shape: 'disk',
        outerRadius: R,
        innerRadius: 0,
        sideLength: 0,
        area: Math.PI * R * R,
      };
    }
    case 'washer-lens': {
      const R = 1.6;
      const r = Math.min(R, Math.max(0, 0.4 * x + 0.3));
      return {
        x,
        shape: 'washer',
        outerRadius: R,
        innerRadius: r,
        sideLength: 0,
        area: Math.PI * (R * R - r * r),
      };
    }
    case 'square-slices': {
      const halfBase = Math.sqrt(Math.max(0, 4 - x * x));
      const side = 2 * halfBase;
      return {
        x,
        shape: 'square',
        outerRadius: halfBase,
        innerRadius: 0,
        sideLength: side,
        area: side * side,
      };
    }
  }
}

export function computeExactVolume(preset: SlicePresetId): number {
  switch (preset) {
    case 'disk-paraboloid':
      // \int_0^3 \pi (x + 0.2) dx = \pi (4.5 + 0.6) = 5.1\pi
      return 5.1 * Math.PI;
    case 'washer-lens':
      // \int_0^3 \pi (1.6^2 - (0.4x + 0.3)^2) dx = \pi (7.68 - (1.5^3 - 0.3^3)/1.2) = 4.89\pi
      return 4.89 * Math.PI;
    case 'square-slices':
      // \int_{-2}^2 4(4 - x^2) dx = 128/3
      return 128 / 3;
  }
}

export function computeCumulativeVolume(preset: SlicePresetId, xEnd: number): number {
  const meta = getSlicePreset(preset);
  const clampedEnd = Math.min(meta.xMax, Math.max(meta.xMin, xEnd));
  if (clampedEnd <= meta.xMin + 1e-9) return 0;

  const n = 80;
  const h = (clampedEnd - meta.xMin) / n;
  let sum = evaluateSlice(preset, meta.xMin).area + evaluateSlice(preset, clampedEnd).area;

  for (let i = 1; i < n; i += 1) {
    const x = meta.xMin + i * h;
    sum += (i % 2 === 0 ? 2 : 4) * evaluateSlice(preset, x).area;
  }

  return (h / 3) * sum;
}

export interface ProjectionConfig {
  originX: number;
  originY: number;
  scale: number;
  depthX: number;
  depthY: number;
}

export function getProjectionConfig(preset: SlicePresetId): ProjectionConfig {
  if (preset === 'square-slices') {
    return {
      originX: 258,
      originY: 392,
      scale: 64,
      depthX: 0.38,
      depthY: 0.24,
    };
  }
  return {
    originX: 112,
    originY: 278,
    scale: 84,
    depthX: 0.38,
    depthY: 0.24,
  };
}

export interface ScreenPoint {
  sx: number;
  sy: number;
}

export function project3D(
  x: number,
  y: number,
  z: number,
  cfg: ProjectionConfig,
): ScreenPoint {
  return {
    sx: cfg.originX + x * cfg.scale + z * cfg.scale * cfg.depthX,
    sy: cfg.originY - y * cfg.scale - z * cfg.scale * cfg.depthY,
  };
}

export function buildProjectedCirclePath(
  x: number,
  radius: number,
  cfg: ProjectionConfig,
  segments = 48,
): string {
  if (radius <= 1e-5) return '';
  const parts: string[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const theta = (i / segments) * Math.PI * 2;
    const pt = project3D(x, radius * Math.cos(theta), radius * Math.sin(theta), cfg);
    parts.push(`${i === 0 ? 'M' : 'L'} ${pt.sx.toFixed(2)} ${pt.sy.toFixed(2)}`);
  }
  return `${parts.join(' ')} Z`;
}

/**
 * Returns outer + reversed inner closed paths for use with SVG fillRule="evenodd"
 * so washer faces render with a true see-through hole.
 */
export function buildProjectedAnnulusPath(
  x: number,
  outerRadius: number,
  innerRadius: number,
  cfg: ProjectionConfig,
  segments = 48,
): string {
  const outer = buildProjectedCirclePath(x, outerRadius, cfg, segments);
  if (innerRadius <= 1e-5) return outer;
  const innerParts: string[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const theta = ((segments - i) / segments) * Math.PI * 2;
    const pt = project3D(x, innerRadius * Math.cos(theta), innerRadius * Math.sin(theta), cfg);
    innerParts.push(`${i === 0 ? 'M' : 'L'} ${pt.sx.toFixed(2)} ${pt.sy.toFixed(2)}`);
  }
  return `${outer} ${innerParts.join(' ')} Z`;
}

/**
 * Builds the cylindrical outer side-mantle quad strip connecting x0 to x1
 * between the two extremal screen-Y tangent angles.
 */
export function buildCylinderRimPath(
  x0: number,
  x1: number,
  radius: number,
  cfg: ProjectionConfig,
  steps = 24,
): string {
  if (radius <= 1e-5) return '';
  // Extremal sy occurs where d/dtheta(cos theta + depthY * sin theta) = 0 -> tan(theta) = depthY
  const thetaTop = Math.atan(cfg.depthY);
  const pts: ScreenPoint[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const theta = thetaTop + (i / steps) * Math.PI;
    pts.push(project3D(x0, radius * Math.cos(theta), radius * Math.sin(theta), cfg));
  }
  for (let i = steps; i >= 0; i -= 1) {
    const theta = thetaTop + (i / steps) * Math.PI;
    pts.push(project3D(x1, radius * Math.cos(theta), radius * Math.sin(theta), cfg));
  }

  return `${pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.sx.toFixed(2)} ${p.sy.toFixed(2)}`).join(' ')} Z`;
}
