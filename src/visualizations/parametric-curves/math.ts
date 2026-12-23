import { clamp } from '../shared/plot';

export type CurveId = 'circle' | 'pace' | 'waves' | 'wheel' | 'graph' | 'loop';

export interface Point {
  x: number;
  y: number;
}

/** The adjustable pair x = cos t, y = sin(speed * t + shift). */
export interface Waves {
  speed: number;
  shift: number;
}

export interface Curve {
  xTex: string;
  yTex: string;
  tMin: number;
  tMax: number;
  /** Time between the marks on the curve. */
  step: number;
  /** Spacing of the labelled times: whole numbers or multiples of pi. */
  tTick: number;
  tick: number;
  /** The plane is a square of this half-width around the center, so both axes share one scale. */
  center: Point;
  half: number;
  /** Exact times when the curve passes through a point it also visits at another time. */
  crossings: number[];
  at: (t: number) => Point;
}

export const CURVE_LABELS: Record<CurveId, string> = {
  circle: 'Unit circle',
  pace: 'Speeding up',
  waves: 'Two waves',
  wheel: 'Rolling wheel',
  graph: 'y = f(x)',
  loop: 'Loop',
};

const { PI, cos, sin } = Math;

const TURN = {
  tMin: 0,
  tMax: 2 * PI,
  step: PI / 12,
  tTick: PI,
  tick: 1,
  center: { x: 0, y: 0 },
  half: 1.35,
  crossings: [],
};

const LOOP_CROSSING_T = Math.sqrt(2.2);
const CUBIC = {
  yTex: 't^3 - 2.2t',
  tMin: -1.8,
  tMax: 1.8,
  step: 0.2,
  tTick: 1,
  tick: 1,
  center: { x: 0, y: 0 },
  half: 2.4,
};

/** sin(speed * t + shift), with the shift as a fraction of pi in 24ths. */
export function wavesTex({ speed, shift }: Waves): string {
  const angle = speed === 1 ? 't' : `${speed}t`;
  const n = Math.round((shift / PI) * 24);
  if (n === 0) return String.raw`\sin ${angle}`;
  const factor = [24, 12, 8, 6, 4, 3, 2, 1].find((d) => n % d === 0) ?? 1;
  const top = `${n === factor ? '' : n / factor}\\pi`;
  const tex = String.raw`\sin\left(${angle} + ${factor === 24 ? top : String.raw`\tfrac{${top}}{${24 / factor}}`}\right)`;
  return speed === 1 && n === 12 ? String.raw`${tex} = \cos t` : tex;
}

export function getCurve(id: CurveId, { speed, shift }: Waves): Curve {
  switch (id) {
    case 'circle':
      return { ...TURN, xTex: String.raw`\cos t`, yTex: String.raw`\sin t`, at: (t) => ({ x: cos(t), y: sin(t) }) };
    case 'pace':
      return {
        ...TURN,
        xTex: String.raw`\cos\frac{t^2}{2\pi}`,
        yTex: String.raw`\sin\frac{t^2}{2\pi}`,
        at: (t) => ({ x: cos((t * t) / (2 * PI)), y: sin((t * t) / (2 * PI)) }),
      };
    case 'waves':
      return {
        ...TURN,
        xTex: String.raw`\cos t`,
        yTex: wavesTex({ speed, shift }),
        // x repeats at 2 pi - t. When cos(shift) = 0 the whole curve retraces itself, so no crossing stands out.
        crossings:
          Math.abs(cos(shift)) < 1e-9
            ? []
            : Array.from({ length: 2 * speed - 1 }, (_, i) => ((i + 1) * PI) / speed).filter((_, i) => i + 1 !== speed),
        at: (t) => ({ x: cos(t), y: sin(speed * t + shift) }),
      };
    case 'wheel':
      return {
        xTex: String.raw`t - \sin t`,
        yTex: String.raw`1 - \cos t`,
        tMin: 0,
        tMax: 3 * PI,
        step: PI / 8,
        tTick: PI,
        tick: 2,
        center: { x: 1.5 * PI, y: 1 },
        half: 5.9,
        crossings: [],
        at: (t) => ({ x: t - sin(t), y: 1 - cos(t) }),
      };
    case 'graph':
      return { ...CUBIC, xTex: 't', crossings: [], at: (t) => ({ x: t, y: t ** 3 - 2.2 * t }) };
    case 'loop':
      return {
        ...CUBIC,
        xTex: 't^2 - 1.8',
        crossings: [-LOOP_CROSSING_T, LOOP_CROSSING_T],
        at: (t) => ({ x: t * t - 1.8, y: t ** 3 - 2.2 * t }),
      };
  }
}

/** Moves t onto a crossing when it is within reach, a fraction of the whole time span. */
export function snapToCrossing(curve: Curve, t: number, reach: number): number {
  return curve.crossings.find((c) => Math.abs(c - t) <= reach * (curve.tMax - curve.tMin)) ?? t;
}

export function sampleCurve(curve: Curve, count = 360, tEnd = curve.tMax): Array<Point & { t: number }> {
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = curve.tMin + ((tEnd - curve.tMin) * i) / count;
    return { t, ...curve.at(t) };
  });
}

/** The time whose point is nearest to (x, y), favoring times near currentT where branches meet. */
export function findNearestT(curve: Curve, { x, y }: Point, currentT: number): number {
  let bestT = currentT;
  let bestScore = Infinity;
  for (const p of sampleCurve(curve)) {
    const jump = (p.t - currentT) / (curve.tMax - curve.tMin);
    const score = ((p.x - x) ** 2 + (p.y - y) ** 2) / curve.half ** 2 + 0.01 * jump * jump;
    if (score < bestScore) {
      bestScore = score;
      bestT = p.t;
    }
  }
  return bestT;
}

/**
 * Other times, strictly between the endpoints, when the curve comes back to its point at time t.
 * Lingering near the point (a cusp, a turnaround) is not a return: the curve must leave first.
 */
export function findOtherVisits(curve: Curve, t: number): number[] {
  const here = curve.at(t);
  const distance = (s: number) => Math.hypot(curve.at(s).x - here.x, curve.at(s).y - here.y);
  const tolerance = curve.half * 0.002;
  const away = curve.half * 0.09;
  const samples = sampleCurve(curve).map((p) => ({ t: p.t, d: distance(p.t) }));
  const visits: number[] = [];

  for (let i = 1; i < samples.length - 1; i++) {
    if (samples[i].d > samples[i - 1].d || samples[i].d >= samples[i + 1].d) continue;
    let lo = samples[i - 1].t;
    let hi = samples[i + 1].t;
    for (let k = 0; k < 30; k++) {
      const third = (hi - lo) / 3;
      if (distance(lo + third) < distance(hi - third)) hi -= third;
      else lo += third;
    }
    const s = (lo + hi) / 2;
    if (distance(s) > tolerance) continue;
    const between = samples.filter((p) => (p.t - t) * (p.t - s) < 0);
    if (between.some((p) => p.d > away)) visits.push(clamp(s, curve.tMin, curve.tMax));
  }
  return visits;
}
