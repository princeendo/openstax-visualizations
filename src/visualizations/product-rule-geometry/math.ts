export type BoxId = 'square' | 'constant' | 'cube' | 'wave' | 'reciprocal';

/** A box u(x) wide and v(x) tall. The height is linear, so a level in the picture gives back one x. */
export interface Box {
  id: BoxId;
  label: string;
  areaLabel: string;
  /** The reciprocal box calls its unknown width q. */
  width: 'u' | 'q';
  u: (x: number) => number;
  du: (x: number) => number;
  v0: number;
  dv: number;
  xMin: number;
  xMax: number;
  start: number;
  /** Largest width, height and area drawn, with the border divided by Δx. */
  max: { u: number; v: number; area: number };
}

export const DX_MIN = 0.01;
export const DX_MAX = 0.6;

export const BOXES: Record<BoxId, Box> = {
  square: { id: 'square', label: 'x · x', areaLabel: 'x²', width: 'u', u: (x) => x, du: () => 1, v0: 0, dv: 1, xMin: 0.4, xMax: 1.5, start: 1, max: { u: 2.5, v: 2.5, area: 6 } },
  constant: { id: 'constant', label: '2 · x', areaLabel: '2x', width: 'u', u: () => 2, du: () => 0, v0: 0, dv: 1, xMin: 0.4, xMax: 1.5, start: 1, max: { u: 2.5, v: 2.5, area: 5.2 } },
  cube: { id: 'cube', label: 'x² · x', areaLabel: 'x³', width: 'u', u: (x) => x * x, du: (x) => 2 * x, v0: 0, dv: 1, xMin: 0.4, xMax: 1, start: 1, max: { u: 3.6, v: 2, area: 6.2 } },
  wave: { id: 'wave', label: '(1 + 0.8 sin x) · (1.2 + 0.4x)', areaLabel: 'u · v', width: 'u', u: (x) => 1 + 0.8 * Math.sin(x), du: (x) => 0.8 * Math.cos(x), v0: 1.2, dv: 0.4, xMin: 0.5, xMax: 2.4, start: 1.9, max: { u: 2.2, v: 2.6, area: 4.2 } },
  reciprocal: { id: 'reciprocal', label: '1/x · x', areaLabel: '1', width: 'q', u: (x) => 1 / x, du: (x) => -1 / (x * x), v0: 0, dv: 1, xMin: 1, xMax: 1.6, start: 1.25, max: { u: 1.6, v: 2.6, area: 2.2 } },
};

export const heightAt = (box: Box, x: number) => box.v0 + box.dv * x;
export const areaAt = (box: Box, x: number) => box.u(x) * heightAt(box, x);
export const areaRate = (box: Box, x: number) => box.u(x) * box.dv + heightAt(box, x) * box.du(x);

/**
 * One step Δx. `lens` runs from 0 (true size) to 1 (divided by Δx). Every area is multiplied by `scale`:
 * a strip in its thickness, and the corner in its width only, so its height stays Δv.
 */
export function growBox(box: Box, x: number, dx: number, lens: number) {
  const u = box.u(x);
  const v = heightAt(box, x);
  const scale = dx ** -lens;
  const cornerHeight = box.dv * dx;
  const side = (box.u(x + dx) - u) * scale;
  const top = cornerHeight * scale;
  return { u, v, scale, side, top, cornerHeight, areas: { top: u * top, side: v * side, corner: side * cornerHeight } };
}
