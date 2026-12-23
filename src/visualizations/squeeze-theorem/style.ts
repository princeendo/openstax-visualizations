import { formatNum } from '../shared/plot';

export const HALO = { paintOrder: 'stroke', stroke: 'var(--math-canvas-bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;
export const KNOB = { stroke: 'var(--math-handle-ring)', strokeWidth: 2 };

/** Two decimals, or two significant digits when the number is small. */
export function show(value: number, digits = 2): string {
  const size = Math.abs(value);
  if (size > 0 && size < 1e-6) return '≈ 0';
  return (size > 0 && size < 0.1 && digits === 2 ? String(Number(value.toPrecision(2))) : formatNum(value, digits)).replace('-', '−');
}
