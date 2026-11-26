export interface ViewportBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface PlotTransform {
  bounds: ViewportBounds;
  width: number;
  height: number;
  toScreenX: (wx: number) => number;
  toScreenY: (wy: number) => number;
  toWorldX: (sx: number) => number;
  toWorldY: (sy: number) => number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatNum(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const fixed = value.toFixed(digits);
  return Object.is(Number(fixed), -0) ? (0).toFixed(digits) : fixed;
}

export function chooseGridStep(span: number): number {
  const safeSpan = Math.max(1e-6, Math.abs(span));
  const raw = safeSpan / 7;
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / magnitude;
  if (norm < 1.5) return magnitude;
  if (norm < 3.5) return 2 * magnitude;
  if (norm < 7.5) return 5 * magnitude;
  return 10 * magnitude;
}

export function formatTick(value: number, step: number): string {
  if (Math.abs(value) < step * 1e-4) return '0';
  const decimals = step < 0.099 ? 2 : step < 0.99 ? 1 : 0;
  const fixed = value.toFixed(decimals);
  return Object.is(Number(fixed), -0) ? '0' : fixed;
}

export function buildTicks(min: number, max: number, step: number): number[] {
  const ticks: number[] = [];
  const start = Math.ceil(min / step) * step;
  for (let v = start; v <= max + step * 1e-6; v += step) {
    ticks.push(v);
  }
  return ticks;
}

export function createPlotTransform(
  bounds: ViewportBounds,
  width = 800,
  height = 550,
): PlotTransform {
  const xSpan = Math.max(1e-9, bounds.xMax - bounds.xMin);
  const ySpan = Math.max(1e-9, bounds.yMax - bounds.yMin);

  return {
    bounds,
    width,
    height,
    toScreenX: (wx: number) => ((wx - bounds.xMin) / xSpan) * width,
    toScreenY: (wy: number) => height - ((wy - bounds.yMin) / ySpan) * height,
    toWorldX: (sx: number) => bounds.xMin + (sx / width) * xSpan,
    toWorldY: (sy: number) => bounds.yMin + ((height - sy) / height) * ySpan,
  };
}

export function buildPolylinePath(
  points: ReadonlyArray<{ x: number; y: number }>,
  transform: PlotTransform,
  maxScreenJump = transform.height * 1.6,
): string {
  const parts: string[] = [];
  let penDown = false;
  let prevSy = 0;

  for (const pt of points) {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
      penDown = false;
      continue;
    }
    const sx = transform.toScreenX(pt.x);
    const sy = transform.toScreenY(pt.y);
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) {
      penDown = false;
      continue;
    }
    if (penDown && Math.abs(sy - prevSy) > maxScreenJump) {
      penDown = false;
    }
    parts.push(`${penDown ? 'L' : 'M'} ${sx.toFixed(2)} ${sy.toFixed(2)}`);
    penDown = true;
    prevSy = sy;
  }

  return parts.join(' ');
}
