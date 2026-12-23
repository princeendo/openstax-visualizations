import { clamp } from '../shared/plot';

export interface Point {
  x: number;
  y: number;
}

export const BASE_MIN = 0.3;
export const BASE_MAX = 3.5;
/** The square sheet runs from SHEET_MIN to SHEET_MAX on both axes, so turning it over keeps its outline. */
export const SHEET_MIN = -2.4;
export const SHEET_MAX = 4.6;
const TOP = 4.4;

/** The bases 1 and e are stops, so that the slider and the drag can land on them exactly. */
export function snapBase(raw: number): number {
  const b = clamp(raw, BASE_MIN, BASE_MAX);
  if (Math.abs(b - 1) < 0.025) return 1;
  if (Math.abs(b - Math.E) < 0.03) return Math.E;
  // Two decimals, so that the base on screen is the base in use.
  return Math.round(b * 100) / 100;
}

/** Exponents whose bars stay on the sheet. */
export function exponentRange(b: number): { lo: number; hi: number } {
  const edge = Math.log(TOP) / Math.log(b);
  return { lo: b < 1 ? Math.max(-2.3, edge) : -2.3, hi: b > 1 ? Math.min(3, edge) : 3 };
}

/** Clamp an exponent so that both it and its sum with `other` stay on the sheet. */
export function fitExponent(value: number, b: number, other = 0): number {
  const { lo, hi } = exponentRange(b);
  return clamp(value, Math.max(lo, lo - other), Math.min(hi, hi - other));
}

/** Turn the sheet about y = x. c = cos(angle): 1 is the front, 0 is edge-on, −1 is the back. */
export function turnPoint({ x, y }: Point, c: number): Point {
  const mid = (x + y) / 2;
  const off = ((x - y) / 2) * c;
  return { x: mid + off, y: mid - off };
}

/** The exponent whose point on the turned curve is closest to a pointer. */
export function nearestExponent(b: number, target: Point, c: number, lo: number, hi: number): number {
  let best = lo;
  let bestDistance = Infinity;
  for (let i = 0; i <= 400; i += 1) {
    const x = lo + ((hi - lo) * i) / 400;
    const p = turnPoint({ x, y: b ** x }, c);
    const distance = Math.hypot(p.x - target.x, p.y - target.y);
    if (distance < bestDistance) {
      best = x;
      bestDistance = distance;
    }
  }
  return best;
}

/** Cut a bar into copies of the bar before it. The last copy can be a part of one. */
export function copies(height: number, previous: number): Array<[number, number]> {
  return Array.from({ length: Math.ceil(height / previous - 1e-9) }, (_, i) => [
    i * previous,
    Math.min((i + 1) * previous, height),
  ]);
}

/** b^x as a fraction 1/n or a short decimal, or null when it is clearer as a power. */
export function powerLabel(b: number, x: number): string | null {
  const value = b ** x;
  const inverse = Math.round(1 / value);
  if (inverse > 1 && inverse <= 9999 && Math.abs(inverse * value - 1) < 1e-9) return `1/${inverse}`;
  if (value < 0.001 || value > 9999) return null;
  return String(Number(value < 0.1 ? value.toPrecision(2) : value.toFixed(value < 100 ? 2 : 0)));
}
