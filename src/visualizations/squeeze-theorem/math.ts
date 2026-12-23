export type AId = 'line' | 'corner' | 'square';
export type BId = 'line' | 'wave';

interface Factor {
  label: string;
  f: (x: number) => number;
  /** Limit at 0, or null when there is none. */
  limit: number | null;
}

// 0.5 differs from 0 and 1, so the product's limit is neither 0 nor B's own limit.
// 3 and 10 make the other factors about 1 tall at the edge of the view, so all three strips can share one vertical scale.
export const A: Record<AId, Factor> = {
  line: { label: '0.5 + x', f: (x) => 0.5 + x, limit: 0.5 },
  corner: { label: '3|x|', f: (x) => 3 * Math.abs(x), limit: 0 },
  // The interface font turns 0x² into 0×². A hair space stops that.
  square: { label: '10\u200ax²', f: (x) => 10 * x * x, limit: 0 },
};

export const B: Record<BId, Factor> = {
  line: { label: '2 + x', f: (x) => 2 + x, limit: 2 },
  wave: { label: 'sin(1/x)', f: (x) => Math.sin(1 / x), limit: null },
};

/** Lowest and highest output for 0 < |x| ≤ r. */
export function shadow(f: (x: number) => number, r: number): [number, number] {
  let [low, high] = [Infinity, -Infinity];
  const n = 400;
  for (let i = 0; i <= n; i += 1) {
    // One full cycle of sin(1/x) from the edge inward holds the wave's largest swings. The even steps cover the smooth factors.
    for (const t of [1 / (1 / r + (2 * Math.PI * i) / n), (r * (i + 1)) / (n + 1)]) {
      for (const y of [f(t), f(-t)]) {
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    }
  }
  return [low, high];
}

/** Inputs from `from` down to `to`, evenly spaced along the cycles of sin(1/x). */
export function waveInputs(from: number, to: number, perCycle = 48): number[] {
  const step = (2 * Math.PI) / perCycle;
  const count = Math.ceil((1 / to - 1 / from) / step);
  return Array.from({ length: count + 1 }, (_, i) => 1 / Math.min(1 / to, 1 / from + i * step));
}

/** Heights on the unit circle after enlarging by 1/θ. k = 0 is the true size and k = 1 is fully divided by θ. */
export function sineHeights(theta: number, k: number) {
  const scale = 1 - k + k / theta;
  return {
    scale,
    low: theta * Math.cos(theta) * scale,
    sine: Math.sin(theta) * scale,
    arc: theta * scale,
    tan: Math.tan(theta) * scale,
  };
}
