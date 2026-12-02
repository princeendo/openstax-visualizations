import { clamp, type PlotTransform, type ViewportBounds } from '../shared/plot';

export type ChainRulePresetId =
  | 'spiral-bowl'
  | 'level-contour-ride'
  | 'across-saddle';

export interface ChainRulePreset {
  id: ChainRulePresetId;
  label: string;
  fTex: string;
  rTex: string;
  fn: (x: number, y: number) => number;
  fx: (x: number, y: number) => number;
  fy: (x: number, y: number) => number;
  rx: (t: number) => number;
  ry: (t: number) => number;
  drx: (t: number) => number;
  dry: (t: number) => number;
  contourLevels: number[];
  tMin: number;
  tMax: number;
  defaultT: number;
}

export interface ChainRuleEvaluation {
  preset: ChainRulePreset;
  t: number;
  x: number;
  y: number;
  z: number;
  fx: number;
  fy: number;
  dxdt: number;
  dydt: number;
  xTerm: number;
  yTerm: number;
  dzdt: number;
  gradNorm: number;
  speed: number;
  alignmentCos: number;
}

export interface ContourLevelPath {
  level: number;
  path: string;
}

export const T_MAX = Math.PI * 2;
export const DOMAIN_BOUNDS: ViewportBounds = {
  xMin: -3,
  xMax: 3,
  yMin: -3,
  yMax: 3,
};

export const CHAIN_RULE_PRESETS: ChainRulePreset[] = [
  {
    id: 'spiral-bowl',
    label: 'Spiraling Down Bowl',
    fTex: String.raw`f(x,y) = 0.35(x^2 + y^2)`,
    rTex: String.raw`\mathbf{r}(t) = \langle (2.2 - 0.18t)\cos t,\, (2.2 - 0.18t)\sin t \rangle`,
    fn: (x, y) => 0.35 * (x * x + y * y),
    fx: (x) => 0.7 * x,
    fy: (_x, y) => 0.7 * y,
    rx: (t) => (2.2 - 0.18 * t) * Math.cos(t),
    ry: (t) => (2.2 - 0.18 * t) * Math.sin(t),
    drx: (t) => -0.18 * Math.cos(t) - (2.2 - 0.18 * t) * Math.sin(t),
    dry: (t) => -0.18 * Math.sin(t) + (2.2 - 0.18 * t) * Math.cos(t),
    contourLevels: [0.3, 0.7, 1.2, 1.8, 2.5, 3.3],
    tMin: 0,
    tMax: T_MAX,
    defaultT: 1.1,
  },
  {
    id: 'level-contour-ride',
    label: 'Level-Contour Ride',
    fTex: String.raw`f(x,y) = 0.4(x^2 + y^2)`,
    rTex: String.raw`\mathbf{r}(t) = \langle 2\cos t,\, 2\sin t \rangle`,
    fn: (x, y) => 0.4 * (x * x + y * y),
    fx: (x) => 0.8 * x,
    fy: (_x, y) => 0.8 * y,
    rx: (t) => 2 * Math.cos(t),
    ry: (t) => 2 * Math.sin(t),
    drx: (t) => -2 * Math.sin(t),
    dry: (t) => 2 * Math.cos(t),
    contourLevels: [0.4, 0.9, 1.6, 2.4, 3.4],
    tMin: 0,
    tMax: T_MAX,
    defaultT: Math.PI / 4,
  },
  {
    id: 'across-saddle',
    label: 'Across a Saddle',
    fTex: String.raw`f(x,y) = 0.4(x^2 - y^2)`,
    rTex: String.raw`\mathbf{r}(t) = \langle 1.8\cos t,\, 1.4\sin t \rangle`,
    fn: (x, y) => 0.4 * (x * x - y * y),
    fx: (x) => 0.8 * x,
    fy: (_x, y) => -0.8 * y,
    rx: (t) => 1.8 * Math.cos(t),
    ry: (t) => 1.4 * Math.sin(t),
    drx: (t) => -1.8 * Math.sin(t),
    dry: (t) => 1.4 * Math.cos(t),
    contourLevels: [-1.8, -1.1, -0.5, 0, 0.5, 1.1, 1.8],
    tMin: 0,
    tMax: T_MAX,
    defaultT: Math.PI / 4,
  },
];

export function getChainRulePreset(id: ChainRulePresetId): ChainRulePreset {
  return CHAIN_RULE_PRESETS.find((p) => p.id === id) ?? CHAIN_RULE_PRESETS[0];
}

export function evaluateChainRule(
  presetId: ChainRulePresetId,
  t: number,
): ChainRuleEvaluation {
  const preset = getChainRulePreset(presetId);
  const clampedT = clamp(t, preset.tMin, preset.tMax);
  const x = preset.rx(clampedT);
  const y = preset.ry(clampedT);
  const z = preset.fn(x, y);
  const fx = preset.fx(x, y);
  const fy = preset.fy(x, y);
  const dxdt = preset.drx(clampedT);
  const dydt = preset.dry(clampedT);

  const xTerm = fx * dxdt;
  const yTerm = fy * dydt;
  const dzdt = xTerm + yTerm;
  const gradNorm = Math.hypot(fx, fy);
  const speed = Math.hypot(dxdt, dydt);
  const alignmentCos =
    gradNorm > 1e-9 && speed > 1e-9 ? clamp(dzdt / (gradNorm * speed), -1, 1) : 0;

  return {
    preset,
    t: clampedT,
    x,
    y,
    z,
    fx,
    fy,
    dxdt,
    dydt,
    xTerm,
    yTerm,
    dzdt,
    gradNorm,
    speed,
    alignmentCos,
  };
}

export function samplePathPoints(
  presetId: ChainRulePresetId,
  steps = 200,
): Array<{ t: number; x: number; y: number; z: number }> {
  const preset = getChainRulePreset(presetId);
  const out: Array<{ t: number; x: number; y: number; z: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = preset.tMin + ((preset.tMax - preset.tMin) * i) / steps;
    const x = preset.rx(t);
    const y = preset.ry(t);
    out.push({ t, x, y, z: preset.fn(x, y) });
  }
  return out;
}

export function findNearestTOnPath(
  presetId: ChainRulePresetId,
  wx: number,
  wy: number,
): number {
  const preset = getChainRulePreset(presetId);
  const samples = 240;
  let bestT = preset.tMin;
  let bestDistSq = Infinity;

  for (let i = 0; i <= samples; i += 1) {
    const t = preset.tMin + ((preset.tMax - preset.tMin) * i) / samples;
    const dx = preset.rx(t) - wx;
    const dy = preset.ry(t) - wy;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestT = t;
    }
  }

  // Refine locally around bestT
  const span = (preset.tMax - preset.tMin) / samples;
  let lo = clamp(bestT - span, preset.tMin, preset.tMax);
  let hi = clamp(bestT + span, preset.tMin, preset.tMax);
  for (let iter = 0; iter < 14; iter += 1) {
    const m1 = lo + (hi - lo) / 3;
    const m2 = hi - (hi - lo) / 3;
    const d1 = (preset.rx(m1) - wx) ** 2 + (preset.ry(m1) - wy) ** 2;
    const d2 = (preset.rx(m2) - wx) ** 2 + (preset.ry(m2) - wy) ** 2;
    if (d1 < d2) {
      hi = m2;
    } else {
      lo = m1;
    }
  }
  return (lo + hi) / 2;
}

export function computeCompositeZBounds(presetId: ChainRulePresetId): {
  zMin: number;
  zMax: number;
} {
  const pts = samplePathPoints(presetId, 160);
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const pt of pts) {
    if (pt.z < minZ) minZ = pt.z;
    if (pt.z > maxZ) maxZ = pt.z;
  }
  const span = Math.max(0.5, maxZ - minZ);
  return {
    zMin: minZ - span * 0.2,
    zMax: maxZ + span * 0.2,
  };
}

export function computeMaxBarMagnitude(presetId: ChainRulePresetId): number {
  const preset = getChainRulePreset(presetId);
  let maxMag = 0.5;
  for (let i = 0; i <= 120; i += 1) {
    const t = preset.tMin + ((preset.tMax - preset.tMin) * i) / 120;
    const ev = evaluateChainRule(presetId, t);
    maxMag = Math.max(
      maxMag,
      Math.abs(ev.xTerm),
      Math.abs(ev.yTerm),
      Math.abs(ev.dzdt),
    );
  }
  return maxMag * 1.12;
}

function interpEdge(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  va: number,
  vb: number,
  level: number,
): { x: number; y: number } {
  const denom = vb - va;
  const alpha = Math.abs(denom) < 1e-12 ? 0.5 : clamp((level - va) / denom, 0, 1);
  return {
    x: ax + alpha * (bx - ax),
    y: ay + alpha * (by - ay),
  };
}

export function buildMarchingSquaresContours(
  fn: (x: number, y: number) => number,
  levels: ReadonlyArray<number>,
  bounds: ViewportBounds,
  transform: PlotTransform,
  gridSteps = 44,
): ContourLevelPath[] {
  const nx = gridSteps;
  const ny = gridSteps;
  const dx = (bounds.xMax - bounds.xMin) / nx;
  const dy = (bounds.yMax - bounds.yMin) / ny;

  const values: number[][] = [];
  for (let i = 0; i <= nx; i += 1) {
    const x = bounds.xMin + i * dx;
    const col: number[] = [];
    for (let j = 0; j <= ny; j += 1) {
      const y = bounds.yMin + j * dy;
      col.push(fn(x, y));
    }
    values.push(col);
  }

  return levels.map((level) => {
    const segs: string[] = [];

    for (let i = 0; i < nx; i += 1) {
      const x0 = bounds.xMin + i * dx;
      const x1 = x0 + dx;
      for (let j = 0; j < ny; j += 1) {
        const y0 = bounds.yMin + j * dy;
        const y1 = y0 + dy;

        const v00 = values[i][j];
        const v10 = values[i + 1][j];
        const v11 = values[i + 1][j + 1];
        const v01 = values[i][j + 1];

        const code =
          (v00 >= level ? 1 : 0) |
          (v10 >= level ? 2 : 0) |
          (v11 >= level ? 4 : 0) |
          (v01 >= level ? 8 : 0);

        if (code === 0 || code === 15) continue;

        const e0 = () => interpEdge(x0, y0, x1, y0, v00, v10, level);
        const e1 = () => interpEdge(x1, y0, x1, y1, v10, v11, level);
        const e2 = () => interpEdge(x0, y1, x1, y1, v01, v11, level);
        const e3 = () => interpEdge(x0, y0, x0, y1, v00, v01, level);

        const pushSeg = (
          p1: { x: number; y: number },
          p2: { x: number; y: number },
        ) => {
          const sx1 = transform.toScreenX(p1.x).toFixed(1);
          const sy1 = transform.toScreenY(p1.y).toFixed(1);
          const sx2 = transform.toScreenX(p2.x).toFixed(1);
          const sy2 = transform.toScreenY(p2.y).toFixed(1);
          segs.push(`M ${sx1} ${sy1} L ${sx2} ${sy2}`);
        };

        switch (code) {
          case 1:
          case 14:
            pushSeg(e3(), e0());
            break;
          case 2:
          case 13:
            pushSeg(e0(), e1());
            break;
          case 3:
          case 12:
            pushSeg(e3(), e1());
            break;
          case 4:
          case 11:
            pushSeg(e1(), e2());
            break;
          case 5: {
            const vMid = (v00 + v10 + v11 + v01) / 4;
            if (vMid >= level) {
              pushSeg(e3(), e2());
              pushSeg(e0(), e1());
            } else {
              pushSeg(e3(), e0());
              pushSeg(e2(), e1());
            }
            break;
          }
          case 6:
          case 9:
            pushSeg(e0(), e2());
            break;
          case 7:
          case 8:
            pushSeg(e3(), e2());
            break;
          case 10: {
            const vMid = (v00 + v10 + v11 + v01) / 4;
            if (vMid >= level) {
              pushSeg(e3(), e0());
              pushSeg(e1(), e2());
            } else {
              pushSeg(e3(), e2());
              pushSeg(e0(), e1());
            }
            break;
          }
        }
      }
    }

    return { level, path: segs.join(' ') };
  });
}
