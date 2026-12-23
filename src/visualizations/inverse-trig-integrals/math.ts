export type Kind = 'rim' | 'wall';

const QUARTER = Math.PI / 2;
/** The wall never ends, so its top is out of reach. The rim's top is reached only as a limit. */
export const MAX_ANGLE: Record<Kind, number> = { rim: QUARTER, wall: 0.98 * QUARTER };

/** Height at angle θ, on a circle of radius a or on an upright wall at distance a. */
export const heightAt = (kind: Kind, theta: number, a: number) => a * (kind === 'rim' ? Math.sin(theta) : Math.tan(theta));

export const angleAt = (kind: Kind, x: number, a: number) =>
  Math.min(MAX_ANGLE[kind], Math.max(0, kind === 'rim' ? Math.asin(Math.min(1, x / a)) : Math.atan(x / a)));

/** The integrand: 1/√(a² − t²) or 1/(a² + t²). */
export const barLength = (kind: Kind, t: number, a: number) =>
  kind === 'rim' ? 1 / Math.sqrt(Math.max(0, a * a - t * t)) : 1 / (a * a + t * t);

/** The integral of the bars from 0 to x. */
export const areaTo = (kind: Kind, x: number, a: number) => angleAt(kind, x, a) / (kind === 'rim' ? 1 : a);

/** Edges of equal level slabs from 0 to x: a quarter of the radius, or half the distance to the wall. The last one can be thinner. */
export function slabEdges(kind: Kind, x: number, a: number): number[] {
  const thick = a / (kind === 'rim' ? 4 : 2);
  const count = Math.ceil(x / thick - 1e-9);
  return Array.from({ length: count + 1 }, (_, k) => Math.min(x, k * thick));
}

/** Where the enlarged step reaches the unit rim, as a part of its whole motion. */
export const AT_RIM = 0.5;

/**
 * The motion of a very short step at height x, enlarged so that its rise is 1, as seen from the center.
 * It starts on the circle or the wall and shrinks toward the center until it has the size it covers on the unit rim.
 * It is then laid level with its left end at graphX. A unit circle needs no shrinking.
 * lift keeps the step clear of the arc that it enlarges. Returns its middle, length and direction.
 */
export function carriedStep(kind: Kind, x: number, a: number, carry: number, graphX: number, lift = 0) {
  const theta = angleAt(kind, x, a);
  const far = kind === 'rim' ? a : Math.hypot(a, x);
  const full = kind === 'rim' ? 1 / Math.max(1e-3, Math.cos(theta)) : Math.cos(theta);
  const split = kind === 'wall' || a > 1 ? AT_RIM : 0;
  const shrink = split ? Math.min(1, carry / split) : 1;
  const lay = Math.max(0, (carry - split) / (1 - split));
  const distance = far + (1 - far) * shrink;
  const length = (full * distance) / far;
  const out = distance + lift * (kind === 'rim' ? 1 : shrink);
  const mix = (from: number, to: number) => from + (to - from) * lay;
  return {
    x: mix(out * Math.cos(theta), graphX + length / 2),
    y: mix(out * Math.sin(theta), x),
    length,
    direction: mix(theta + QUARTER, Math.PI),
  };
}
