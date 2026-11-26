import type { ViewportBounds } from '../shared/plot';

export type InfinityPresetId = 'horizontal' | 'slant' | 'arctan' | 'damped';

export interface InfinityPresetMeta {
  id: InfinityPresetId;
  label: string;
  tex: string;
  asymptoteTex: string;
  dominantTex: string;
  verticalAsymptoteX: number | null;
}

export const INFINITY_PRESETS: InfinityPresetMeta[] = [
  {
    id: 'horizontal',
    label: 'Rational (y = 2)',
    tex: String.raw`f(x) = \frac{2x^2 + 3x - 2}{x^2 + 1}`,
    asymptoteTex: String.raw`\lim_{x\to\pm\infty} f(x) = 2`,
    dominantTex: String.raw`\frac{2x^2 + 3x - 2}{x^2 + 1} \approx \frac{2x^2}{x^2} = 2`,
    verticalAsymptoteX: null,
  },
  {
    id: 'slant',
    label: 'Slant (y = x + 2.5)',
    tex: String.raw`f(x) = \frac{x^2 + x - 2}{x - 1.5}`,
    asymptoteTex: String.raw`y = x + 2.5,\ \text{VA } x = 1.5`,
    dominantTex: String.raw`f(x) = x + 2.5 + \frac{1.75}{x - 1.5}`,
    verticalAsymptoteX: 1.5,
  },
  {
    id: 'arctan',
    label: 'Two Limits (arctan)',
    tex: String.raw`f(x) = \arctan(x)`,
    asymptoteTex: String.raw`\lim_{x\to+\infty} = \frac{\pi}{2},\ \lim_{x\to-\infty} = -\frac{\pi}{2}`,
    dominantTex: String.raw`\pm\frac{\pi}{2} \approx \pm 1.5708`,
    verticalAsymptoteX: null,
  },
  {
    id: 'damped',
    label: 'Oscillating (sin x / x)',
    tex: String.raw`f(x) = 1.2 + \frac{2.5\sin(x)}{x}`,
    asymptoteTex: String.raw`\lim_{x\to\pm\infty} f(x) = 1.2`,
    dominantTex: String.raw`\left|\frac{2.5\sin(x)}{x}\right| \le \frac{2.5}{|x|} \to 0`,
    verticalAsymptoteX: null,
  },
];

export function getInfinityPreset(id: InfinityPresetId): InfinityPresetMeta {
  return INFINITY_PRESETS.find((item) => item.id === id) ?? INFINITY_PRESETS[0];
}

export function computeInfinityViewport(
  preset: InfinityPresetId,
  xSpan: number,
): ViewportBounds {
  const safeSpan = Math.max(4, Math.min(80, xSpan));
  switch (preset) {
    case 'horizontal':
      return { xMin: -safeSpan, xMax: safeSpan, yMin: -3.2, yMax: 3.6 };
    case 'slant':
      return {
        xMin: -safeSpan,
        xMax: safeSpan,
        yMin: -safeSpan * 1.15 - 1.5,
        yMax: safeSpan * 1.15 + 4.0,
      };
    case 'arctan':
      return { xMin: -safeSpan, xMax: safeSpan, yMin: -2.6, yMax: 2.6 };
    case 'damped':
      return { xMin: -safeSpan, xMax: safeSpan, yMin: -1.4, yMax: 4.4 };
  }
}

export function evaluateInfinityFunction(
  preset: InfinityPresetId,
  x: number,
): number | null {
  switch (preset) {
    case 'horizontal':
      return (2 * x * x + 3 * x - 2) / (x * x + 1);
    case 'slant': {
      const denom = x - 1.5;
      if (Math.abs(denom) < 1e-4) return null;
      return (x * x + x - 2) / denom;
    }
    case 'arctan':
      return Math.atan(x);
    case 'damped': {
      if (Math.abs(x) < 1e-6) {
        return 1.2 + 2.5 * (1 - (x * x) / 6);
      }
      return 1.2 + (2.5 * Math.sin(x)) / x;
    }
  }
}

export function evaluateAsymptote(preset: InfinityPresetId, x: number): number {
  switch (preset) {
    case 'horizontal':
      return 2;
    case 'slant':
      return x + 2.5;
    case 'arctan':
      return x >= 0 ? Math.PI / 2 : -Math.PI / 2;
    case 'damped':
      return 1.2;
  }
}

export interface InfinityProbeAnalysis {
  xProbe: number;
  fx: number | null;
  lx: number;
  error: number | null;
}

export function analyzeInfinityProbe(
  preset: InfinityPresetId,
  xProbe: number,
): InfinityProbeAnalysis {
  const fx = evaluateInfinityFunction(preset, xProbe);
  const lx = evaluateAsymptote(preset, xProbe);
  const error = fx === null ? null : Math.abs(fx - lx);
  return { xProbe, fx, lx, error };
}

export function sampleInfinityBranches(
  preset: InfinityPresetId,
  viewport: ViewportBounds,
  steps = 680,
): Array<Array<{ x: number; y: number }>> {
  const meta = getInfinityPreset(preset);
  const ySpan = viewport.yMax - viewport.yMin;
  const yClipLow = viewport.yMin - ySpan * 0.45;
  const yClipHigh = viewport.yMax + ySpan * 0.45;

  const sampleRange = (xStart: number, xEnd: number, count: number) => {
    const pts: Array<{ x: number; y: number }> = [];
    if (xEnd <= xStart) return pts;
    for (let i = 0; i <= count; i += 1) {
      const x = xStart + (i / count) * (xEnd - xStart);
      const y = evaluateInfinityFunction(preset, x);
      if (y === null || !Number.isFinite(y) || y < yClipLow || y > yClipHigh) {
        pts.push({ x, y: Number.NaN });
      } else {
        pts.push({ x, y });
      }
    }
    return pts;
  };

  if (meta.verticalAsymptoteX === null) {
    return [sampleRange(viewport.xMin, viewport.xMax, steps)];
  }

  const pole = meta.verticalAsymptoteX;
  const poleGap = 0.025;
  const leftEnd = pole - poleGap;
  const rightStart = pole + poleGap;
  const branches: Array<Array<{ x: number; y: number }>> = [];

  if (leftEnd > viewport.xMin) {
    // Combine coarse outer range + dense near-pole range so asymptote branch shoots cleanly off-screen
    const split = Math.max(viewport.xMin, pole - 2.4);
    const outer = split > viewport.xMin ? sampleRange(viewport.xMin, split, Math.floor(steps * 0.4)) : [];
    const inner = sampleRange(split, leftEnd, 140);
    branches.push([...outer, ...inner]);
  }

  if (rightStart < viewport.xMax) {
    const split = Math.min(viewport.xMax, pole + 2.4);
    const inner = sampleRange(rightStart, split, 140);
    const outer = split < viewport.xMax ? sampleRange(split, viewport.xMax, Math.floor(steps * 0.4)) : [];
    branches.push([...inner, ...outer]);
  }

  return branches;
}
