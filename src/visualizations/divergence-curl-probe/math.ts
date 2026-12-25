export type ProbeFieldId = 'dipole' | 'vortex' | 'shear' | 'swirl-expansion';

export interface Vec2 {
  x: number;
  y: number;
}

export interface FieldEvaluation {
  x: number;
  y: number;
  vx: number;
  vy: number;
  px: number;
  py: number;
  qx: number;
  qy: number;
  divergence: number;
  curl: number;
}

export interface ProbeFieldPreset {
  id: ProbeFieldId;
  label: string;
  formulaTex: string;
  defaultPos: Vec2;
  evaluate: (x: number, y: number) => FieldEvaluation;
}

export interface RingFluxSample {
  theta: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
  normalFlux: number;
}

const DIPOLE_CX = 1.4;
const DIPOLE_EPS2 = 0.65 * 0.65;
const DIPOLE_STRENGTH = 2.2;

function evaluateRegularizedPole(
  x: number,
  y: number,
  cx: number,
  cy: number,
  sign: number,
): Omit<FieldEvaluation, 'x' | 'y'> {
  const dx = x - cx;
  const dy = y - cy;
  const d2 = dx * dx + dy * dy + DIPOLE_EPS2;
  const invD2 = sign / d2;
  const invD4 = sign / (d2 * d2);

  const vx = dx * invD2;
  const vy = dy * invD2;
  const px = (d2 - 2 * dx * dx) * invD4;
  const py = -2 * dx * dy * invD4;
  const qx = -2 * dx * dy * invD4;
  const qy = (d2 - 2 * dy * dy) * invD4;

  return {
    vx,
    vy,
    px,
    py,
    qx,
    qy,
    divergence: px + qy,
    curl: qx - py,
  };
}

export const PROBE_FIELDS: ProbeFieldPreset[] = [
  {
    id: 'dipole',
    label: 'Source + Sink Dipole',
    formulaTex: String.raw`\vec{F} = s\!\left(\frac{\vec{r}_+}{|\vec{r}_+|^2+\varepsilon^2} - \frac{\vec{r}_-}{|\vec{r}_-|^2+\varepsilon^2}\right)`,
    defaultPos: { x: -1.35, y: 0.15 },
    evaluate: (x, y) => {
      const src = evaluateRegularizedPole(x, y, -DIPOLE_CX, 0, DIPOLE_STRENGTH);
      const sink = evaluateRegularizedPole(x, y, DIPOLE_CX, 0, -DIPOLE_STRENGTH);
      const px = src.px + sink.px;
      const py = src.py + sink.py;
      const qx = src.qx + sink.qx;
      const qy = src.qy + sink.qy;
      return {
        x,
        y,
        vx: src.vx + sink.vx,
        vy: src.vy + sink.vy,
        px,
        py,
        qx,
        qy,
        divergence: px + qy,
        curl: qx - py,
      };
    },
  },
  {
    id: 'vortex',
    label: 'Pure Vortex ⟨−y, x⟩',
    formulaTex: String.raw`\vec{F} = \langle -y,\, x \rangle`,
    defaultPos: { x: 1.2, y: 0.9 },
    evaluate: (x, y) => ({
      x,
      y,
      vx: -y,
      vy: x,
      px: 0,
      py: -1,
      qx: 1,
      qy: 0,
      divergence: 0,
      curl: 2,
    }),
  },
  {
    id: 'shear',
    label: 'Linear Shear ⟨y, 0⟩',
    formulaTex: String.raw`\vec{F} = \langle y,\, 0 \rangle`,
    defaultPos: { x: 0.0, y: 0.9 },
    evaluate: (x, y) => ({
      x,
      y,
      vx: y,
      vy: 0,
      px: 0,
      py: 1,
      qx: 0,
      qy: 0,
      divergence: 0,
      curl: -1,
    }),
  },
  {
    id: 'swirl-expansion',
    label: 'Mixed Swirl & Expansion',
    formulaTex: String.raw`\vec{F} = \langle 0.5x - y,\, x + 0.2y \rangle`,
    defaultPos: { x: 0.8, y: -0.6 },
    evaluate: (x, y) => ({
      x,
      y,
      vx: 0.5 * x - y,
      vy: x + 0.2 * y,
      px: 0.5,
      py: -1,
      qx: 1,
      qy: 0.2,
      divergence: 0.7,
      curl: 2,
    }),
  },
];

export function getProbeField(id: ProbeFieldId): ProbeFieldPreset {
  return PROBE_FIELDS.find((f) => f.id === id) ?? PROBE_FIELDS[0];
}

export function sampleRingFlux(
  field: ProbeFieldPreset,
  cx: number,
  cy: number,
  radius: number,
  segments = 12,
): { samples: RingFluxSample[]; averageNormalFluxDensity: number } {
  const samples: RingFluxSample[] = [];
  let fluxIntegral = 0;
  const dTheta = (2 * Math.PI) / segments;
  const ds = radius * dTheta;

  for (let k = 0; k < segments; k += 1) {
    const theta = (k / segments) * 2 * Math.PI;
    const nx = Math.cos(theta);
    const ny = Math.sin(theta);
    const x = cx + radius * nx;
    const y = cy + radius * ny;
    const ev = field.evaluate(x, y);
    const normalFlux = ev.vx * nx + ev.vy * ny;
    fluxIntegral += normalFlux * ds;
    samples.push({ theta, x, y, nx, ny, normalFlux });
  }

  const area = Math.PI * radius * radius;
  return {
    samples,
    averageNormalFluxDensity: fluxIntegral / area,
  };
}

// Hold the velocity gradient at the probe fixed. For J = aI + B, trace B = 0,
// so B² is scalar and exp(tJ) has only two matrix terms.
export function localFlow(e: FieldEvaluation, t: number) {
  const a = e.divergence / 2,
    b = (e.px - e.qy) / 2,
    d = b * b + e.py * e.qx;
  const w = Math.sqrt(Math.abs(d)),
    scale = Math.exp(a * t);
  const c = d > 0 ? Math.cosh(w * t) : Math.cos(w * t);
  const s = w < 1e-10 ? t : (d > 0 ? Math.sinh(w * t) : Math.sin(w * t)) / w;
  return {
    xx: scale * (c + s * b),
    xy: scale * s * e.py,
    yx: scale * s * e.qx,
    yy: scale * (c - s * b),
    areaRatio: scale ** 2,
    wheelAngle: (e.curl * t) / 2,
  };
}
