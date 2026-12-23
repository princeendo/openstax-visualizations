export type SolidId = 'root' | 'hollow' | 'ball';

export interface Solid {
  label: string;
  a: number;
  /** The outer radius, or half the side of the square. */
  outer: (x: number) => number;
  /** The radius of the hole. */
  inner: (x: number) => number;
  outlineTex: string;
  areaTex: string;
  /** Top of the area graph. */
  top: number;
}

/** Every solid is 4 long, and its largest radius is 2. */
export const LENGTH = 4;

export const SOLIDS: Record<SolidId, Solid> = {
  root: {
    label: 'Solid',
    a: 0,
    outer: Math.sqrt,
    inner: () => 0,
    outlineTex: String.raw`y=\sqrt{x}`,
    areaTex: String.raw`A(x)=\pi R^2`,
    top: 13.5,
  },
  hollow: {
    label: 'Hollow',
    a: 0,
    outer: Math.sqrt,
    inner: (x) => x / 2,
    outlineTex: String.raw`R=\sqrt{x},\ r=\tfrac{x}{2}`,
    areaTex: String.raw`A(x)=\pi R^2-\pi r^2`,
    top: 13.5,
  },
  ball: {
    label: 'Squares and ball',
    a: -2,
    outer: (x) => Math.sqrt(Math.max(0, 4 - x * x)),
    inner: () => 0,
    outlineTex: String.raw`y=\sqrt{4-x^2}`,
    areaTex: String.raw`\text{square } (2y)^2,\ \text{circle } \pi y^2`,
    top: 17,
  },
};

/** turn: part of a full turn about the axis. round: 0 is a square face, 1 is the circle that fits in it. */
export interface Shape {
  turn: number;
  round: number;
}

export function faceArea(id: SolidId, x: number, { turn, round }: Shape) {
  const R = SOLIDS[id].outer(x);
  const r = SOLIDS[id].inner(x);
  const gross = id === 'ball' ? 4 * R * R : turn * Math.PI * R * R;
  const removed = id === 'ball' ? (4 - Math.PI) * (round * R) ** 2 : turn * Math.PI * r * r;
  return { gross, removed, net: gross - removed };
}

export const slabWidth = (n: number) => LENGTH / n;
export const slabMiddle = (id: SolidId, n: number, i: number) => SOLIDS[id].a + (i + 0.5) * slabWidth(n);

/** The slab that contains x. A cut on a boundary belongs to the slab on its right. */
export function slabIndex(id: SolidId, n: number, x: number): number {
  return Math.min(n - 1, Math.max(0, Math.floor((x - SOLIDS[id].a) / slabWidth(n) + 1e-9)));
}

/** Volume of the first `count` slabs, each with the face at its middle. */
export function slabSum(id: SolidId, n: number, count: number, shape: Shape): number {
  let sum = 0;
  for (let i = 0; i < count; i += 1) sum += faceArea(id, slabMiddle(id, n, i), shape).net * slabWidth(n);
  return sum;
}

/** Volume of the smooth solid from its left end to x. */
export function smoothVolume(id: SolidId, x: number, { turn, round }: Shape): number {
  if (id === 'root') return (turn * Math.PI * x * x) / 2;
  if (id === 'hollow') return turn * Math.PI * ((x * x) / 2 - x ** 3 / 12);
  return (4 - (4 - Math.PI) * round * round) * (4 * x - x ** 3 / 3 + 16 / 3);
}

/** A point of a face: height y, and depth z away from the viewer. */
export type Point = [y: number, z: number];

/** Edges of the face at x. Outer edges run counterclockwise in (y, z), and a hole runs the other way. */
export function faceLoops(id: SolidId, x: number, { turn, round }: Shape): Point[][] {
  const R = SOLIDS[id].outer(x);
  const r = SOLIDS[id].inner(x);
  if (id === 'ball') {
    const c = round * R;
    return [
      [0, 1, 2, 3].flatMap((corner) => {
        const middle = (corner + 0.5) * (Math.PI / 2);
        return Array.from({ length: 13 }, (_, i): Point => {
          const angle = (corner + i / 12) * (Math.PI / 2);
          return [
            Math.SQRT2 * (R - c) * Math.cos(middle) + c * Math.cos(angle),
            Math.SQRT2 * (R - c) * Math.sin(middle) + c * Math.sin(angle),
          ];
        });
      }),
    ];
  }
  const arc = (radius: number) =>
    Array.from({ length: 97 }, (_, i): Point => {
      const angle = (i / 96) * turn * 2 * Math.PI;
      return [radius * Math.cos(angle), radius * Math.sin(angle)];
    });
  if (turn < 1) return [[...arc(R), ...(r > 0 ? arc(r).reverse() : [[0, 0] as Point])]];
  return r > 0 ? [arc(R), arc(r).reverse()] : [arc(R)];
}

/** Oblique view: depth moves a point right and up, so x stays exact for every point on the axis. */
export const DEPTH = { x: 0.3, y: 0.2 };

/** True if the wall that a face edge leaves behind it, when the face is pulled along x, turns toward the viewer. */
export const facesViewer = ([y0, z0]: Point, [y1, z1]: Point) => y1 - y0 + DEPTH.y * (z1 - z0) > 1e-9;
