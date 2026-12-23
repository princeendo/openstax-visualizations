import { clamp } from '../shared/plot';

export type ParentFunctionId = 'parabola' | 'abs' | 'sqrt' | 'sine';

/** The sheet lies at x = u/b + h and y = a·v + k, so its graph v = f(u) becomes y = a·f(b(x − h)) + k. */
export interface TransformParams {
  a: number;
  b: number;
  h: number;
  k: number;
}

export const PARENTS: Record<ParentFunctionId, { label: string; at: (u: number) => number; tex: (u: string) => string }> = {
  parabola: { label: 'x²', at: (u) => u * u, tex: (u) => (u.length === 1 ? `${u}^2` : `(${u})^2`) },
  abs: { label: '|x|', at: Math.abs, tex: (u) => `|${u}|` },
  sqrt: { label: '√x', at: Math.sqrt, tex: (u) => `\\sqrt{${u}}` },
  sine: { label: 'sin x', at: Math.sin, tex: (u) => `\\sin(${u})` },
};

export const IDENTITY: TransformParams = { a: 1, b: 1, h: 0, k: 0 };

/** Stretch factors in steps of 1/4. Those near zero are left out: they would flatten the sheet. */
export const SCALES = Array.from({ length: 17 }, (_, i) => i / 4 - 2).filter((s) => Math.abs(s) >= 0.5);

export function nearestScale(value: number): number {
  const target = clamp(value, -2, 2);
  return SCALES.reduce((best, s) => (Math.abs(s - target) < Math.abs(best - target) ? s : best));
}

/** g(x), or NaN where f has no output. */
export function evaluateTransformed(id: ParentFunctionId, { a, b, h, k }: TransformParams, x: number): number {
  return a * PARENTS[id].at(b * (x - h)) + k;
}

/** Points of the parent graph carried by the sheet, across xMin ≤ x ≤ xMax. */
export function sampleSheetCurve(id: ParentFunctionId, { a, b, h, k }: TransformParams, xMin: number, xMax: number, steps = 300) {
  const ends = [b * (xMin - h), b * (xMax - h)].sort((p, q) => p - q);
  const start = id === 'sqrt' ? Math.max(0, ends[0]) : ends[0];
  if (start > ends[1]) return [];
  const us = Array.from({ length: steps + 1 }, (_, i) => start + (ends[1] - start) * (i / steps) ** (id === 'sqrt' ? 2 : 1));
  // Keep the corner of |x| sharp.
  if (start < 0 && ends[1] > 0) us.push(0);
  return us.sort((p, q) => p - q).map((u) => ({ x: u / b + h, y: a * PARENTS[id].at(u) + k }));
}

/** Different placements can give one graph: turning x² over left to right changes nothing. */
export function sameGraph(id: ParentFunctionId, p: TransformParams, q: TransformParams): boolean {
  return Array.from({ length: 41 }, (_, i) => i / 4 - 5).every((x) => {
    const [y, z] = [evaluateTransformed(id, p, x), evaluateTransformed(id, q, x)];
    return Number.isNaN(y) ? Number.isNaN(z) : Math.abs(y - z) < 1e-9;
  });
}

/** Trimmed decimal, or a fraction of π when one fits. KaTeX reads π and − as they are. */
export function formatValue(value: number, pi = false, digits = 3): string {
  const sign = value < 0 ? '−' : '';
  const turns = Math.abs(value) / Math.PI;
  const d = pi && turns > 1e-9 ? [1, 2, 3, 4, 6, 8, 12, 16].find((n) => Math.abs(turns * n - Math.round(turns * n)) < 1e-9) : undefined;
  if (d) {
    const n = Math.round(turns * d);
    return `${sign}${n === 1 ? '' : n}π${d === 1 ? '' : `/${d}`}`;
  }
  const size = Number(Math.abs(value).toFixed(digits));
  return size === 0 ? '0' : `${sign}${size}`;
}

/** The value with = in front, or ≈ when two decimals round it. */
export function equalsValue(value: number, pi = false): string {
  const text = formatValue(value, pi, 2);
  return `${text.includes('π') || Math.abs(value * 100 - Math.round(value * 100)) < 1e-7 ? '=' : '≈'} ${text}`;
}

/** A size or turn of the sheet, in words that do not give away the factor in the formula. */
export function describeStretch(factor: number, wideOrTall: 'wide' | 'tall'): string {
  const size = Math.abs(factor);
  const words = size === 1 ? '' : size === 0.5 ? `half as ${wideOrTall}` : size === 2 ? `twice as ${wideOrTall}` : `${formatValue(size, false, 2)} times as ${wideOrTall}`;
  return [words, factor < 0 ? 'turned over' : ''].filter(Boolean).join(', ') || 'same';
}

/** m·name + c as a student would write it. */
export function linearTex(m: number, name: string, c: number, pi = false): string {
  const size = Math.abs(m);
  const term = `${size === 1 ? '' : formatValue(size)}${name}`;
  if (Math.abs(c) < 1e-9) return m < 0 ? `−${term}` : term;
  if (m < 0 && c > 0) return `${formatValue(c, pi)} − ${term}`;
  return `${m < 0 ? '−' : ''}${term} ${c < 0 ? '−' : '+'} ${formatValue(Math.abs(c), pi)}`;
}

export function formulaTex(id: ParentFunctionId, { a, b, h, k }: TransformParams): string {
  return linearTex(a, PARENTS[id].tex(linearTex(b, 'x', -b * h, id === 'sine')), k);
}

/** x = u/b + h, the inside rule solved for x. */
export function placementTex(b: number, h: number, pi = false): string {
  const whole = Number.isInteger(1 / b);
  return whole ? linearTex(1 / b, 'u', h, pi) : linearTex(Math.sign(b), `u/${formatValue(Math.abs(b))}`, h, pi);
}
