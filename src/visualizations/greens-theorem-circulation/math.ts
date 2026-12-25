export type GreensRegionId = 'square' | 'quarter-disk';
export type GreensFieldId = 'rotation' | 'shear' | 'conservative';

export interface Vec2 {
  x: number;
  y: number;
}

export interface GreensFieldPreset {
  id: GreensFieldId;
  label: string;
  formulaTex: string;
  curlTex: string;
  evaluate: (x: number, y: number) => Vec2;
  curl: (x: number, y: number) => number;
}

export interface GreensRegionPreset {
  id: GreensRegionId;
  label: string;
  description: string;
  area: number;
}

export interface CellEdge {
  key: string;
  points: Vec2[];
  circulation: number;
  isBoundary: boolean;
}

export interface MicroCell {
  i: number;
  j: number;
  center: Vec2;
  area: number;
  curlAtCenter: number;
  doubleIntegral: number;
  circulation: number;
  polygon: Vec2[];
  edges: CellEdge[];
}

export interface InteriorEdgePair {
  id: string;
  points: Vec2[];
  mid: Vec2;
  tangent: Vec2;
  normal: Vec2;
  forwardCirculation: number;
  backwardCirculation: number;
  netSum: number;
}

export interface GreensEvaluation {
  region: GreensRegionId;
  field: GreensFieldId;
  n: number;
  cells: MicroCell[];
  interiorPairs: InteriorEdgePair[];
  boundaryEdges: CellEdge[];
  sumMicroCirculation: number;
  boundaryCirculation: number;
  doubleIntegralCurl: number;
  interiorCancellationSum: number;
  maxAbsCurl: number;
}

// 6-point Gauss-Legendre nodes and weights mapped to [0, 1]
const GL_NODES_01 = [
  0.03376524289842399, 0.16939530676686774, 0.38069040695840155, 0.6193095930415985,
  0.8306046932331323, 0.966234757101576,
];

const GL_WEIGHTS_01 = [
  0.08566224618958517, 0.1803807865240693, 0.23395696728634552, 0.23395696728634552,
  0.1803807865240693, 0.08566224618958517,
];

export const GREENS_REGIONS: GreensRegionPreset[] = [
  {
    id: 'square',
    label: 'Square [0, 2]²',
    description: 'Uniform square domain [0, 2] × [0, 2]',
    area: 4,
  },
  {
    id: 'quarter-disk',
    label: 'Quarter Disk',
    description: 'First-quadrant disk x² + y² ≤ 4',
    area: Math.PI,
  },
];

export const GREENS_FIELDS: GreensFieldPreset[] = [
  {
    id: 'rotation',
    label: 'Rigid Rotation ⟨−y, x⟩',
    formulaTex: String.raw`\vec{F} = \langle -y,\, x \rangle`,
    curlTex: String.raw`Q_x - P_y = 2`,
    evaluate: (x, y) => ({ x: -y, y: x }),
    curl: () => 2,
  },
  {
    id: 'shear',
    label: 'Shear ⟨0, 0.5x²⟩',
    formulaTex: String.raw`\vec{F} = \langle 0,\, 0.5x^2 \rangle`,
    curlTex: String.raw`Q_x - P_y = x`,
    evaluate: (x, _y) => ({ x: 0, y: 0.5 * x * x }),
    curl: (x, _y) => x,
  },
  {
    id: 'conservative',
    label: 'Conservative ⟨x, y⟩',
    formulaTex: String.raw`\vec{F} = \langle x,\, y \rangle`,
    curlTex: String.raw`Q_x - P_y = 0`,
    evaluate: (x, y) => ({ x, y }),
    curl: () => 0,
  },
];

export function getGreensField(id: GreensFieldId): GreensFieldPreset {
  return GREENS_FIELDS.find((f) => f.id === id) ?? GREENS_FIELDS[0];
}

export function getGreensRegion(id: GreensRegionId): GreensRegionPreset {
  return GREENS_REGIONS.find((r) => r.id === id) ?? GREENS_REGIONS[0];
}

/**
 * Integrate F · dr along a parametric curve gamma(t), t in [0, 1],
 * using composite 6-point Gauss-Legendre quadrature (4 sub-intervals).
 */
export function integrateLineSegment(
  field: GreensFieldPreset,
  gamma: (t: number) => Vec2,
  dGamma: (t: number) => Vec2,
  subIntervals = 4,
): number {
  let total = 0;
  const h = 1 / subIntervals;
  for (let s = 0; s < subIntervals; s += 1) {
    const t0 = s * h;
    for (let k = 0; k < GL_NODES_01.length; k += 1) {
      const t = t0 + GL_NODES_01[k] * h;
      const p = gamma(t);
      const dp = dGamma(t);
      const f = field.evaluate(p.x, p.y);
      total += GL_WEIGHTS_01[k] * h * (f.x * dp.x + f.y * dp.y);
    }
  }
  return total;
}

/**
 * Integrate scalar curl (Q_x - P_y) over parametric cell (u, v) in [0, 1]^2.
 */
function integrateCellDoubleCurl(
  field: GreensFieldPreset,
  mapPoint: (u: number, v: number) => Vec2,
  jacobianDet: (u: number, v: number) => number,
  subDiv = 2,
): { integral: number; area: number } {
  let integral = 0;
  let area = 0;
  const h = 1 / subDiv;
  for (let su = 0; su < subDiv; su += 1) {
    const u0 = su * h;
    for (let sv = 0; sv < subDiv; sv += 1) {
      const v0 = sv * h;
      for (let ku = 0; ku < GL_NODES_01.length; ku += 1) {
        const u = u0 + GL_NODES_01[ku] * h;
        const wu = GL_WEIGHTS_01[ku] * h;
        for (let kv = 0; kv < GL_NODES_01.length; kv += 1) {
          const v = v0 + GL_NODES_01[kv] * h;
          const wv = GL_WEIGHTS_01[kv] * h;
          const p = mapPoint(u, v);
          const jac = jacobianDet(u, v);
          const dA = wu * wv * jac;
          area += dA;
          integral += dA * field.curl(p.x, p.y);
        }
      }
    }
  }
  return { integral, area };
}

function sampleCurvePoints(gamma: (t: number) => Vec2, samples: number): Vec2[] {
  const pts: Vec2[] = [];
  for (let k = 0; k <= samples; k += 1) {
    pts.push(gamma(k / samples));
  }
  return pts;
}

function normalize2(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.y);
  if (len < 1e-12) return { x: 1, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

export function evaluateGreensTheorem(
  region: GreensRegionId,
  fieldId: GreensFieldId,
  nInput: number,
): GreensEvaluation {
  const n = Math.max(1, Math.min(8, Math.round(nInput)));
  const field = getGreensField(fieldId);
  const cells: MicroCell[] = [];
  const interiorPairs: InteriorEdgePair[] = [];
  const boundaryEdges: CellEdge[] = [];

  // Map keyed by shared interior edge id to pair opposite traversals
  const interiorMap = new Map<
    string,
    {
      points: Vec2[];
      mid: Vec2;
      tangent: Vec2;
      normal: Vec2;
      circA: number;
      circB?: number;
    }
  >();

  let maxAbsCurl = 0;

  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (region === 'square') {
        const x0 = (2 * i) / n;
        const x1 = (2 * (i + 1)) / n;
        const y0 = (2 * j) / n;
        const y1 = (2 * (j + 1)) / n;
        const dx = x1 - x0;
        const dy = y1 - y0;

        const mapPoint = (u: number, v: number): Vec2 => ({
          x: x0 + dx * u,
          y: y0 + dy * v,
        });
        const jac = () => dx * dy;
        const { integral, area } = integrateCellDoubleCurl(field, mapPoint, jac, 1);
        const center = mapPoint(0.5, 0.5);
        const curlAtCenter = field.curl(center.x, center.y);
        maxAbsCurl = Math.max(maxAbsCurl, Math.abs(curlAtCenter));

        const edgeDefs: Array<{
          key: string;
          canonicalForward: boolean;
          isBoundary: boolean;
          gamma: (t: number) => Vec2;
          dGamma: (t: number) => Vec2;
          samples: number;
        }> = [
          {
            key: `h-${i}-${j}`,
            canonicalForward: true,
            isBoundary: j === 0,
            gamma: (t) => ({ x: x0 + dx * t, y: y0 }),
            dGamma: () => ({ x: dx, y: 0 }),
            samples: 1,
          },
          {
            key: `v-${i + 1}-${j}`,
            canonicalForward: true,
            isBoundary: i === n - 1,
            gamma: (t) => ({ x: x1, y: y0 + dy * t }),
            dGamma: () => ({ x: 0, y: dy }),
            samples: 1,
          },
          {
            key: `h-${i}-${j + 1}`,
            canonicalForward: false,
            isBoundary: j === n - 1,
            gamma: (t) => ({ x: x1 - dx * t, y: y1 }),
            dGamma: () => ({ x: -dx, y: 0 }),
            samples: 1,
          },
          {
            key: `v-${i}-${j}`,
            canonicalForward: false,
            isBoundary: i === 0,
            gamma: (t) => ({ x: x0, y: y1 - dy * t }),
            dGamma: () => ({ x: 0, y: -dy }),
            samples: 1,
          },
        ];

        const edges: CellEdge[] = [];
        let cellCirc = 0;

        for (const def of edgeDefs) {
          const circ = integrateLineSegment(field, def.gamma, def.dGamma);
          const pts = sampleCurvePoints(def.gamma, def.samples);
          const edge: CellEdge = {
            key: def.key,
            points: pts,
            circulation: circ,
            isBoundary: def.isBoundary,
          };
          edges.push(edge);
          cellCirc += circ;

          if (def.isBoundary) {
            boundaryEdges.push(edge);
          } else {
            const existing = interiorMap.get(def.key);
            if (!existing) {
              const mid = def.gamma(0.5);
              const tan = normalize2(def.dGamma(0.5));
              const norm = { x: -tan.y, y: tan.x };
              interiorMap.set(def.key, {
                points: def.canonicalForward ? pts : [...pts].reverse(),
                mid,
                tangent: def.canonicalForward ? tan : { x: -tan.x, y: -tan.y },
                normal: def.canonicalForward ? norm : { x: -norm.x, y: -norm.y },
                circA: def.canonicalForward ? circ : -circ,
                circB: def.canonicalForward ? undefined : circ,
              });
            } else {
              if (def.canonicalForward) {
                existing.circA = circ;
              } else {
                existing.circB = circ;
              }
            }
          }
        }

        cells.push({
          i,
          j,
          center,
          area,
          curlAtCenter,
          doubleIntegral: integral,
          circulation: cellCirc,
          polygon: [
            { x: x0, y: y0 },
            { x: x1, y: y0 },
            { x: x1, y: y1 },
            { x: x0, y: y1 },
          ],
          edges,
        });
      } else {
        // Quarter Disk: r in [0, 2], theta in [0, pi/2]
        const R = 2;
        const r0 = (R * i) / n;
        const r1 = (R * (i + 1)) / n;
        const dr = r1 - r0;
        const th0 = (Math.PI / 2) * (j / n);
        const th1 = (Math.PI / 2) * ((j + 1) / n);
        const dth = th1 - th0;

        const mapPoint = (u: number, v: number): Vec2 => {
          const r = r0 + dr * u;
          const th = th0 + dth * v;
          return { x: r * Math.cos(th), y: r * Math.sin(th) };
        };
        const jac = (u: number) => (r0 + dr * u) * dr * dth;
        const { integral, area } = integrateCellDoubleCurl(field, mapPoint, jac, 2);
        const center = mapPoint(0.5, 0.5);
        const curlAtCenter = field.curl(center.x, center.y);
        maxAbsCurl = Math.max(maxAbsCurl, Math.abs(curlAtCenter));

        const edgeDefs: Array<{
          key: string;
          canonicalForward: boolean;
          isBoundary: boolean;
          isDegenerate: boolean;
          gamma: (t: number) => Vec2;
          dGamma: (t: number) => Vec2;
          samples: number;
        }> = [
          // Radial edge theta = th0, r: r0 -> r1
          {
            key: `rad-${i}-${j}`,
            canonicalForward: true,
            isBoundary: j === 0,
            isDegenerate: false,
            gamma: (t) => {
              const r = r0 + dr * t;
              return { x: r * Math.cos(th0), y: r * Math.sin(th0) };
            },
            dGamma: () => ({ x: dr * Math.cos(th0), y: dr * Math.sin(th0) }),
            samples: 2,
          },
          // Outer arc r = r1, theta: th0 -> th1
          {
            key: `arc-${i + 1}-${j}`,
            canonicalForward: true,
            isBoundary: i === n - 1,
            isDegenerate: false,
            gamma: (t) => {
              const th = th0 + dth * t;
              return { x: r1 * Math.cos(th), y: r1 * Math.sin(th) };
            },
            dGamma: (t) => {
              const th = th0 + dth * t;
              return { x: -r1 * dth * Math.sin(th), y: r1 * dth * Math.cos(th) };
            },
            samples: 8,
          },
          // Radial edge theta = th1, r: r1 -> r0
          {
            key: `rad-${i}-${j + 1}`,
            canonicalForward: false,
            isBoundary: j === n - 1,
            isDegenerate: false,
            gamma: (t) => {
              const r = r1 - dr * t;
              return { x: r * Math.cos(th1), y: r * Math.sin(th1) };
            },
            dGamma: () => ({ x: -dr * Math.cos(th1), y: -dr * Math.sin(th1) }),
            samples: 2,
          },
          // Inner arc r = r0, theta: th1 -> th0 (degenerate at r0 = 0)
          {
            key: `arc-${i}-${j}`,
            canonicalForward: false,
            isBoundary: i === 0,
            isDegenerate: i === 0,
            gamma: (t) => {
              const th = th1 - dth * t;
              return { x: r0 * Math.cos(th), y: r0 * Math.sin(th) };
            },
            dGamma: (t) => {
              const th = th1 - dth * t;
              return { x: r0 * dth * Math.sin(th), y: -r0 * dth * Math.cos(th) };
            },
            samples: i === 0 ? 1 : 8,
          },
        ];

        const edges: CellEdge[] = [];
        let cellCirc = 0;

        for (const def of edgeDefs) {
          const circ = def.isDegenerate ? 0 : integrateLineSegment(field, def.gamma, def.dGamma);
          const pts = sampleCurvePoints(def.gamma, def.samples);
          const edge: CellEdge = {
            key: def.key,
            points: pts,
            circulation: circ,
            isBoundary: def.isBoundary,
          };
          edges.push(edge);
          cellCirc += circ;

          if (def.isDegenerate) continue;

          if (def.isBoundary) {
            boundaryEdges.push(edge);
          } else {
            const existing = interiorMap.get(def.key);
            if (!existing) {
              const mid = def.gamma(0.5);
              const tan = normalize2(def.dGamma(0.5));
              const norm = { x: -tan.y, y: tan.x };
              interiorMap.set(def.key, {
                points: def.canonicalForward ? pts : [...pts].reverse(),
                mid,
                tangent: def.canonicalForward ? tan : { x: -tan.x, y: -tan.y },
                normal: def.canonicalForward ? norm : { x: -norm.x, y: -norm.y },
                circA: def.canonicalForward ? circ : -circ,
                circB: def.canonicalForward ? undefined : circ,
              });
            } else {
              if (def.canonicalForward) {
                existing.circA = circ;
              } else {
                existing.circB = circ;
              }
            }
          }
        }

        // Build smooth polygon for cell fill
        const polygon: Vec2[] = [
          ...edges[0].points.slice(0, -1),
          ...edges[1].points.slice(0, -1),
          ...edges[2].points.slice(0, -1),
          ...edges[3].points.slice(0, -1),
        ];

        cells.push({
          i,
          j,
          center,
          area,
          curlAtCenter,
          doubleIntegral: integral,
          circulation: cellCirc,
          polygon,
          edges,
        });
      }
    }
  }

  let interiorCancellationSum = 0;
  for (const [id, pair] of interiorMap.entries()) {
    const fwd = pair.circA;
    const bwd = pair.circB ?? -pair.circA;
    const net = fwd + bwd;
    interiorCancellationSum += net;
    interiorPairs.push({
      id,
      points: pair.points,
      mid: pair.mid,
      tangent: pair.tangent,
      normal: pair.normal,
      forwardCirculation: fwd,
      backwardCirculation: bwd,
      netSum: net,
    });
  }

  const sumMicroCirculation = cells.reduce((acc, c) => acc + c.circulation, 0);
  const doubleIntegralCurl = cells.reduce((acc, c) => acc + c.doubleIntegral, 0);
  const boundaryCirculation = boundaryEdges.reduce((acc, e) => acc + e.circulation, 0);

  return {
    region,
    field: fieldId,
    n,
    cells,
    interiorPairs,
    boundaryEdges,
    sumMicroCirculation,
    boundaryCirculation,
    doubleIntegralCurl,
    interiorCancellationSum,
    maxAbsCurl,
  };
}

export function sharedWall(a: MicroCell, b: MicroCell) {
  if (a === b) return null;
  for (const first of a.edges) {
    if (first.isBoundary) continue;
    const second = b.edges.find((edge) => edge.key === first.key);
    if (second) return { key: first.key, first: first.circulation, second: second.circulation };
  }
  return null;
}
