export type Solid = 'cone' | 'ball';

/** Both solids are turned about the x-axis. The cone is y = ¾x, so its slant triangle is 3, 4, 5. The ball has radius 2. */
export const SOLIDS = {
  cone: { from: 0, to: 4, radius: 3 },
  ball: { from: -2, to: 2, radius: 2 },
};

export interface Band {
  x0: number;
  x1: number;
  r0: number;
  r1: number;
  /** The true width of the band, measured along the surface. */
  ds: number;
  /** The painted surface of the band. */
  area: number;
  /** The unrolled band is a sheet `length` by `ds`. This is 2π times the mean radius along the slant. */
  length: number;
  /** How fast the radius grows along the slant, dr/ds. The flat strip of a cone band bends through 2π times this. */
  lean: number;
  volume: number;
  /** The volume of a flat slab with the radius at the middle of the slice. */
  slab: number;
}

export const radiusAt = (solid: Solid, x: number) => (solid === 'cone' ? 0.75 * x : Math.sqrt(Math.max(0, 4 - x * x)));

/** Paint for each unit of x: 2πr·ds/dx. On the ball ds/dx = 2/r, so r cancels. */
export const paintRate = (solid: Solid, x: number) => (solid === 'cone' ? 2 * Math.PI * radiusAt('cone', x) * 1.25 : 4 * Math.PI);

/** Angle of a point of the ball, measured from the top. */
const ballAngle = (x: number) => Math.asin(Math.min(1, Math.max(-1, x / 2)));

export function makeBand(solid: Solid, x0: number, x1: number): Band {
  const dx = x1 - x0;
  const r0 = radiusAt(solid, x0);
  const r1 = radiusAt(solid, x1);
  const cubes = (x1 ** 3 - x0 ** 3) / 3;
  const ds = solid === 'cone' ? 1.25 * dx : 2 * (ballAngle(x1) - ballAngle(x0));
  const area = solid === 'cone' ? Math.PI * (r0 + r1) * ds : 4 * Math.PI * dx;
  return {
    x0, x1, r0, r1, ds, area,
    length: area / ds,
    lean: solid === 'cone' ? 0.6 : -Math.sin((ballAngle(x0) + ballAngle(x1)) / 2),
    volume: Math.PI * (solid === 'cone' ? 0.5625 * cubes : 4 * dx - cubes),
    slab: Math.PI * radiusAt(solid, (x0 + x1) / 2) ** 2 * dx,
  };
}

export function cut(solid: Solid, n: number): Band[] {
  const { from, to } = SOLIDS[solid];
  const at = (i: number) => from + ((to - from) * i) / n;
  return Array.from({ length: n }, (_, i) => makeBand(solid, at(i), at(i + 1)));
}

/** The end of the spoke at the middle of a ball band's arc. The slope there is −x/r, so ds/dx = 2/r. */
export const spokeEnd = (band: Band) => ({ x: -2 * band.lean, r: 2 * Math.sqrt(1 - band.lean ** 2) });

/**
 * A point of a band that is cut along its slant and unrolled. `s` runs along the middle circle from the
 * cut (−length/2) to the cut, and `w` runs across the band. The result is measured from the middle of the
 * strip: right, up, and toward the viewer.
 * t = 0: a closed band around a level axis. t = ½: flat on the page with its true bend. t = 1: straight.
 * Only the two curvatures change, so the strip never stretches.
 */
export function unrollPoint({ length, lean }: Band, s: number, w: number, t: number): [number, number, number] {
  const roll = 1 - Math.min(1, 2 * t);
  const bend = Math.min(1, 2 - 2 * t);
  const inPage = (bend * lean * 2 * Math.PI) / length;
  const outOfPage = (roll * Math.sqrt(1 - lean ** 2) * 2 * Math.PI) / length;
  const k = Math.max(1e-6, Math.hypot(inPage, outOfPage));
  const [sin, cos] = [inPage / k, outOfPage / k];
  const back = 1 - Math.cos(k * s);
  // The point in the frame of the strip's middle: across it, along it, and out of its painted side.
  const across = w * (1 - sin * sin * back) - (sin * back) / k;
  const along = (1 / k + w * sin) * Math.sin(k * s);
  const out = -cos * back * (1 / k + w * sin);
  // Turn that frame from the bottom of the solid until the painted side faces the viewer.
  const tilt = -Math.asin(lean) * roll;
  const turn = (roll * Math.PI) / 2;
  const down = along * Math.cos(turn) + out * Math.sin(turn);
  return [
    across * Math.cos(tilt) + down * Math.sin(tilt),
    across * Math.sin(tilt) - down * Math.cos(tilt),
    out * Math.cos(turn) - along * Math.sin(turn),
  ];
}

export const sum = (bands: Band[], of: (band: Band) => number) => bands.reduce((total, band) => total + of(band), 0);
