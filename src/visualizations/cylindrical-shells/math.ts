export type ShellPresetId = 'bump' | 'sine-mound' | 'cone-frustum';

export interface ShellPresetMeta {
  id: ShellPresetId;
  label: string;
  xMin: number;
  xMax: number;
  defaultRadius: number;
  formulaTex: string;
}

export const SHELL_PRESETS: ShellPresetMeta[] = [
  {
    id: 'bump',
    label: 'Arch Bump',
    xMin: 0.2,
    xMax: 2.8,
    defaultRadius: 1.5,
    formulaTex: String.raw`f(x) = x(3 - x),\; x \in [0.2, 2.8]`,
  },
  {
    id: 'sine-mound',
    label: 'Sine Mound',
    xMin: 0.2,
    xMax: 2.8,
    defaultRadius: 1.6,
    formulaTex: String.raw`f(x) = 1.8\sin(\pi x / 3),\; x \in [0.2, 2.8]`,
  },
  {
    id: 'cone-frustum',
    label: 'Sloped Cone',
    xMin: 0.2,
    xMax: 2.8,
    defaultRadius: 1.2,
    formulaTex: String.raw`f(x) = 2.6 - 0.8x,\; x \in [0.2, 2.8]`,
  },
];

export function getShellPreset(id: ShellPresetId): ShellPresetMeta {
  return SHELL_PRESETS.find((p) => p.id === id) ?? SHELL_PRESETS[0];
}

export interface ShellEvaluation {
  x: number;
  height: number;
  circumference: number;
  shellArea: number;
}

export function evaluateShellHeight(preset: ShellPresetId, x: number): number {
  switch (preset) {
    case 'bump':
      return Math.max(0, x * (3 - x));
    case 'sine-mound':
      return Math.max(0, 1.8 * Math.sin((Math.PI * x) / 3));
    case 'cone-frustum':
      return Math.max(0, 2.6 - 0.8 * x);
  }
}

export function evaluateShell(preset: ShellPresetId, x: number): ShellEvaluation {
  const height = evaluateShellHeight(preset, x);
  const circumference = 2 * Math.PI * x;
  const shellArea = circumference * height;
  return {
    x,
    height,
    circumference,
    shellArea,
  };
}

export function computeExactShellVolume(preset: ShellPresetId): number {
  const meta = getShellPreset(preset);
  if (preset === 'bump') {
    // \int_{0.2}^{2.8} 2\pi x^2(3-x) dx = 2\pi [x^3 - x^4/4]_{0.2}^{2.8}
    const anti = (x: number) => x * x * x - 0.25 * x * x * x * x;
    return 2 * Math.PI * (anti(meta.xMax) - anti(meta.xMin));
  }

  // High-accuracy composite Simpson integration on [0.2, 2.8]
  const n = 160;
  const h = (meta.xMax - meta.xMin) / n;
  let sum =
    evaluateShell(preset, meta.xMin).shellArea + evaluateShell(preset, meta.xMax).shellArea;
  for (let i = 1; i < n; i += 1) {
    const x = meta.xMin + i * h;
    sum += (i % 2 === 0 ? 2 : 4) * evaluateShell(preset, x).shellArea;
  }
  return (h / 3) * sum;
}

export interface UnrollSample {
  t: number;
  xOuter: number;
  zOuter: number;
  xInner: number;
  zInner: number;
}

/**
 * Generates horizontal cross-section points for an unrolling cylindrical shell of
 * radius `radius`, thickness `dx`, and unroll fraction `unroll` in [0, 1].
 * At unroll = 0, the points trace a closed cylinder centered at (0, 0) splitting at the front seam.
 * At unroll = 1, the points flatten into a straight rectangular slab of width 2*pi*radius.
 */
export function sampleUnrollingProfile(
  radius: number,
  dx: number,
  unroll: number,
  segments = 44,
): UnrollSample[] {
  const u = Math.min(1, Math.max(0, unroll));
  const arcLen = 2 * Math.PI * radius;
  const phi = 2 * Math.PI * (1 - u);
  const halfThick = Math.min(dx * 0.5, radius * 0.45);

  const rawPoints: Array<{
    t: number;
    x: number;
    z: number;
    nx: number;
    nz: number;
  }> = [];

  for (let i = 0; i <= segments; i += 1) {
    const t = -0.5 + i / segments;
    const s = t * arcLen;

    if (phi < 1e-4) {
      rawPoints.push({
        t,
        x: s,
        z: 0,
        nx: 0,
        nz: -1,
      });
    } else {
      const curvRadius = arcLen / phi;
      const theta = t * phi;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      rawPoints.push({
        t,
        x: curvRadius * sinT,
        z: curvRadius * (1 - cosT),
        // Outward normal away from curvature center (which is at z = curvRadius)
        nx: sinT,
        nz: -cosT,
      });
    }
  }

  // Center z bounds around 0 so the unrolling shell stays visually centered
  let zMin = Infinity;
  let zMax = -Infinity;
  for (const pt of rawPoints) {
    if (pt.z < zMin) zMin = pt.z;
    if (pt.z > zMax) zMax = pt.z;
  }
  const zOffset = 0.5 * (zMin + zMax);

  return rawPoints.map((pt) => {
    const zCentered = pt.z - zOffset;
    return {
      t: pt.t,
      xOuter: pt.x + pt.nx * halfThick,
      zOuter: zCentered + pt.nz * halfThick,
      xInner: pt.x - pt.nx * halfThick,
      zInner: zCentered - pt.nz * halfThick,
    };
  });
}
