/** k/(x − c)^m */
export interface Piece {
  c: number;
  k: number;
  m: 1 | 2;
}

export interface Fraction {
  id: 'split' | 'cancel' | 'repeated';
  tex: string;
  /** The pieces that a student can take away. They add up to R(x). */
  pieces: Piece[];
  /** Bounds for the area view, on the right of every wall. */
  bounds: [number, number];
}

export const FRACTIONS: Fraction[] = [
  { id: 'split', tex: String.raw`\frac{3x-1}{(x+1)(x-2)}`, pieces: [{ c: -1, k: 4 / 3, m: 1 }, { c: 2, k: 5 / 3, m: 1 }], bounds: [3, 5] },
  { id: 'cancel', tex: String.raw`\frac{4}{x^2-1}`, pieces: [{ c: -1, k: -2, m: 1 }, { c: 1, k: 2, m: 1 }], bounds: [2, 4] },
  { id: 'repeated', tex: String.raw`\frac{x+3}{(x-1)^2}`, pieces: [{ c: 1, k: 1, m: 1 }, { c: 1, k: 4, m: 2 }], bounds: [2, 4] },
];

export const valueAt = (pieces: Piece[], x: number) => pieces.reduce((sum, { c, k, m }) => sum + k / (x - c) ** m, 0);

export const takeAway = (pieces: Piece[], piece: Piece): Piece[] => [...pieces, { ...piece, k: -piece.k }];

export const wallsOf = (pieces: Piece[]) => [...new Set(pieces.map((p) => p.c))].sort((a, b) => a - b);

/** The total size of the pieces of order m at a wall. */
export const strength = (pieces: Piece[], c: number, m: number) =>
  pieces.reduce((sum, p) => sum + (p.c === c && p.m === m ? p.k : 0), 0);

export const isWall = (pieces: Piece[], c: number) => [1, 2].some((m) => Math.abs(strength(pieces, c, m)) > 1e-9);

/** Signed area from a to b, with both bounds on the right of the wall. */
export const areaOf = ({ c, k, m }: Piece, a: number, b: number) =>
  m === 1 ? k * Math.log((b - c) / (a - c)) : k * (1 / (a - c) - 1 / (b - c));

/** Sizes move in twelfths, so 4/3 and 5/3 are exact stops. */
export const snapSize = (size: number) => Math.min(5, Math.max(-5, Math.round(size * 12) / 12));

/** Distances move in steps of 0.05. A distance is never 0, because x cannot be on the wall: an exact 0 steps across it. */
export function snapDistance(raw: number, from: number, reach: number) {
  const step = Math.round(raw * 20) / 20;
  if (step === 0) return 0.05 * (Math.abs(raw) < 1e-9 ? -Math.sign(from) : Math.sign(raw));
  return Math.min(reach, Math.max(-reach, step));
}

/** Moves the outer two of three label heights away from the middle one, so that equal heights stay readable. The order is kept. */
export function spread(ys: number[], gap: number): number[] {
  const order = ys.map((_, i) => i).sort((i, j) => ys[i] - ys[j]);
  const middle = ys[order[1]];
  const out = [...ys];
  out[order[0]] = Math.min(ys[order[0]], middle - gap);
  out[order[2]] = Math.max(ys[order[2]], middle + gap);
  return out;
}

/** Inputs for each branch between the walls, crowded near the walls so that a thin spike is not missed. */
export function branches(min: number, max: number, walls: number[], count = 240): number[][] {
  const ends = [min, ...walls, max];
  const near = Array.from({ length: 30 }, (_, i) => 0.001 * 1.3 ** i);
  const grid = Array.from({ length: count + 1 }, (_, i) => min + ((max - min) * i) / count);
  const all = [...grid, ...walls.flatMap((c) => near.flatMap((d) => [c - d, c + d]))].sort((a, b) => a - b);
  return ends.slice(1).map((end, i) => all.filter((x) => x >= ends[i] && x <= end && walls.every((c) => Math.abs(x - c) > 0.0009)));
}
