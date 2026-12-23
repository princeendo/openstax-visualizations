/** The input where the hole and the jump are. */
export const BREAK_X = 0.8;
const EPS = 1e-9;
const same = (u: number, v: number) => Math.abs(u - v) < EPS;

export type CurveId = 'smooth' | 'hole' | 'jump' | 'overlap';

export interface Curve {
  id: CurveId;
  label: string;
  /** The formula, with the current height of the movable point. */
  tex: (value: number | null) => string;
  /** Rules to the left and to the right of BREAK_X. */
  left: (x: number) => number;
  right: (x: number) => number;
  /** Where the graph turns or breaks. Between these it only rises or only falls. */
  cuts: number[];
  /** Opening height of the movable point f(BREAK_X), or null when the curve has no break. */
  startValue: number | null;
}

const line = (x: number) => 0.3 * x + 1.2;
const cases = (...rows: string[]) => String.raw`f(x) = \begin{cases} ${rows.join(String.raw` \\ `)} \end{cases}`;
const pointRow = (value: number | null) => `${value?.toFixed(2)} & x = 0.8`;

/** A line plus bend · x(x² − 4). The extra term is 0 at x = ±2, so bending never moves those two ends. */
export function bentCurve(bend: number): Curve {
  const f = (x: number) => line(x) + bend * x * (x * x - 4);
  const turnSquared = bend === 0 ? 0 : (4 * bend - 0.3) / (3 * bend);
  const turn = Math.sqrt(Math.max(0, turnSquared));
  return {
    id: 'smooth',
    label: 'Continuous',
    tex: () => `f(x) = 0.3x + 1.2 ${bend < 0 ? '-' : '+'} ${Math.abs(bend).toFixed(2)}\\,x(x^2 - 4)`,
    left: f,
    right: f,
    cuts: turn > 0 ? [-turn, turn] : [],
    startValue: null,
  };
}

/** Every curve goes from f(−2) = 0.6 to f(2) = 1.8, so the ends alone cannot tell them apart. */
export const BROKEN: Record<Exclude<CurveId, 'smooth'>, Curve> = {
  hole: {
    id: 'hole',
    label: 'Hole',
    tex: (value) => cases(String.raw`0.3x + 1.2 & x \ne 0.8`, pointRow(value)),
    left: line,
    right: line,
    cuts: [BREAK_X],
    startValue: 2.1,
  },
  jump: {
    id: 'jump',
    label: 'Jump',
    tex: (value) => cases('0.1x + 0.8 & x < 0.8', pointRow(value), '0.25x + 1.3 & x > 0.8'),
    left: (x) => 0.1 * x + 0.8,
    right: (x) => 0.25 * x + 1.3,
    cuts: [BREAK_X],
    startValue: 1.5,
  },
  overlap: {
    id: 'overlap',
    label: 'Overlap',
    tex: (value) => cases('0.3x + 1.2 & x < 0.8', pointRow(value), '0.75x + 0.3 & x > 0.8'),
    left: line,
    right: (x) => 0.75 * x + 0.3,
    cuts: [BREAK_X],
    startValue: 1.44,
  },
};

/** f(x), where `value` is the current height of the movable point. */
export function valueAt(curve: Curve, value: number | null, x: number): number {
  if (value !== null && x === BREAK_X) return value;
  return x < BREAK_X ? curve.left(x) : curve.right(x);
}

export interface Piece {
  from: number;
  to: number;
  f: (x: number) => number;
}

/** Splits the graph over [a, b] into pieces that only rise or only fall. Pieces leave out a break. */
export function monotonePieces(curve: Curve, a: number, b: number): Piece[] {
  const edges = [a, ...curve.cuts.filter((x) => x > a && x < b), b];
  return edges.slice(1).map((to, i) => ({
    from: edges[i],
    to,
    f: edges[i] < BREAK_X ? curve.left : curve.right,
  }));
}

/** Every c in [a, b] with f(c) = L. */
export function findCrossings(curve: Curve, value: number | null, a: number, b: number, L: number): number[] {
  const found: number[] = [];
  for (const { from, to, f } of monotonePieces(curve, a, b)) {
    if (same(f(from), L)) found.push(from);
    else if (same(f(to), L)) found.push(to);
    else if (f(from) < L !== f(to) < L) {
      let [lo, hi] = [from, to];
      for (let i = 0; i < 45; i += 1) {
        const mid = (lo + hi) / 2;
        if (f(mid) < L === f(from) < L) lo = mid;
        else hi = mid;
      }
      found.push((lo + hi) / 2);
    }
  }
  // At a break the pieces only approach the height; the movable point decides the value.
  const hits = value === null ? found : found.filter((x) => x !== BREAK_X);
  if (value !== null && a <= BREAK_X && BREAK_X <= b && same(value, L)) hits.push(BREAK_X);
  return hits.sort((u, v) => u - v).filter((x, i, all) => i === 0 || x - all[i - 1] > 1e-6);
}

/** Continuous on the closed interval: at an end, only the side inside [a, b] has to agree. */
export function isContinuousOn(curve: Curve, value: number | null, a: number, b: number): boolean {
  if (value === null || BREAK_X < a || BREAK_X > b) return true;
  return (
    (a === BREAK_X || same(curve.left(BREAK_X), value)) && (b === BREAK_X || same(curve.right(BREAK_X), value))
  );
}

/** The heights [low, high] missing between the shadows of the two pieces, or null. A hole has low = high. */
export function shadowGap(curve: Curve, value: number | null, a: number, b: number): [number, number] | null {
  if (value === null || a >= BREAK_X || b <= BREAK_X || isContinuousOn(curve, value, a, b)) return null;
  // Both pieces of a broken curve rise.
  const [leftEnd, rightStart] = [curve.left(BREAK_X), curve.right(BREAK_X)];
  if (leftEnd <= rightStart + EPS) return [leftEnd, rightStart];
  const [fa, fb] = [curve.left(a), curve.right(b)];
  return fb < fa - EPS ? [fb, fa] : null;
}

export function isBetween(L: number, u: number, v: number): boolean {
  return L >= Math.min(u, v) - EPS && L <= Math.max(u, v) + EPS;
}
