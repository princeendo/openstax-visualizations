/** Area under x^(−p) from 1 to 2^n. Here n does not have to be whole. */
export function tailArea(p: number, n: number): number {
  const q = 1 - p;
  return Math.abs(q) < 1e-9 ? n * Math.LN2 : Math.expm1(q * n * Math.LN2) / q;
}

/** The next tile is 2 times as wide and 2^p times as low, so its area is multiplied by this. */
export const factor = (p: number) => 2 ** (1 - p);

/** Area under x^(−p) from 2^n to 2^(n+1). */
export const tileArea = (p: number, n: number) => tailArea(p, 1) * factor(p) ** n;

/** The whole tail from 1 on, or Infinity. */
export const wholeTail = (p: number) => (p > 1 + 1e-9 ? 1 / (p - 1) : Infinity);

/** The number of doublings after which the tail fills `capacity`, or Infinity when it never does. */
export function doublingsToFill(p: number, capacity: number): number {
  const q = 1 - p;
  if (Math.abs(q) < 1e-9) return Math.ceil(capacity / Math.LN2 - 1e-9);
  const reach = 1 + capacity * q;
  return reach < 1e-9 ? Infinity : Math.ceil(Math.log2(reach) / q - 1e-9);
}

/** A tail that only closes on `capacity` never fills it, even when rounding hides what is left. */
export const isFull = (p: number, n: number, capacity: number) =>
  tailArea(p, n) >= capacity - 1e-9 && Number.isFinite(doublingsToFill(p, capacity));

/**
 * The doublings after which the picture can test an answer about the box: when it is full, or,
 * when no ruler shows that, when a tile has faded to a tenth of the first one.
 */
export function doublingsToTest(p: number, capacity: number): number {
  const need = doublingsToFill(p, capacity);
  return need <= 40 ? need : Math.min(36, Math.max(5, Math.ceil(-Math.log(10) / Math.log(factor(p)))));
}

/**
 * Cuts the spike x^(−p) on (0, 1] at the height 2^n, which it has at x = a.
 * The area below the cut is the strip from 0 to a, and the area under the curve from a to 1.
 */
export function cutSpike(p: number, n: number) {
  const strip = 2 ** (n * (1 - 1 / p));
  return { a: 2 ** (-n / p), strip, fromA: 1 + tailArea(1 / p, n) - strip };
}

/** The decimals (3 to 6) that show `value` as different from `limit`, or null when 6 are not enough. */
export const digitsApart = (value: number, limit: number) =>
  [3, 4, 5, 6].find((digits) => value.toFixed(digits) !== limit.toFixed(digits)) ?? null;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Packs areas into a unit square that stands for `capacity`. Each piece cuts the empty part, in turn from the left and from the bottom.
 * The piece that does not fit takes all that is left, and later pieces get no room.
 */
export function packBox(areas: number[], capacity: number): Rect[] {
  const rest = { x: 0, y: 0, w: 1, h: 1 };
  let empty = capacity;
  const rects: Rect[] = [];
  for (const [i, area] of areas.entries()) {
    if (empty <= 1e-9) break;
    const share = Math.min(1, area / empty);
    if (i % 2 === 0) {
      rects.push({ ...rest, w: rest.w * share });
      rest.x += rest.w * share;
      rest.w *= 1 - share;
    } else {
      rects.push({ ...rest, y: rest.y + rest.h * (1 - share), h: rest.h * share });
      rest.h *= 1 - share;
    }
    empty -= area;
  }
  return rects;
}
