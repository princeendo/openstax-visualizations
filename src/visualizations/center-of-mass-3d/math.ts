import { clamp, type ViewportBounds } from '../shared/plot';

export type LaminaPreset = 'triangle' | 'semicircle' | 'l-bracket';

export interface HotspotConfig {
  x: number;
  y: number;
  weight: number;
}

export interface DensityParams {
  kx: number;
  ky: number;
  hotspot: HotspotConfig;
}

export interface LaminaCell {
  x: number;
  y: number;
  dx: number;
  dy: number;
  rho: number;
  normIntensity: number;
}

export interface LaminaProperties {
  area: number;
  centroidX: number;
  centroidY: number;
  mass: number;
  mx: number;
  my: number;
  xBar: number;
  yBar: number;
  ix: number;
  iy: number;
  i0: number;
  centerInsideLamina: boolean;
}

export const SEMICIRCLE_R = 2.2;
export const TRIANGLE_SIZE = 3.0;
export const L_OUTER = 3.0;
export const L_THICK = 1.0;

export function getLaminaViewport(preset: LaminaPreset): ViewportBounds {
  // 1:1 aspect ratio matching 800x550 (ratio 1.4545)
  if (preset === 'semicircle') {
    return {
      xMin: -2.7,
      xMax: 2.7,
      yMin: -0.65,
      yMax: 3.0625,
    };
  }
  return {
    xMin: -1.15,
    xMax: 4.35,
    yMin: -0.5,
    yMax: 3.28125,
  };
}

export function getLaminaBoundingBox(preset: LaminaPreset): ViewportBounds {
  switch (preset) {
    case 'triangle':
      return { xMin: 0, xMax: TRIANGLE_SIZE, yMin: 0, yMax: TRIANGLE_SIZE };
    case 'semicircle':
      return { xMin: -SEMICIRCLE_R, xMax: SEMICIRCLE_R, yMin: 0, yMax: SEMICIRCLE_R };
    case 'l-bracket':
      return { xMin: 0, xMax: L_OUTER, yMin: 0, yMax: L_OUTER };
  }
}

export function isInsideLamina(preset: LaminaPreset, x: number, y: number): boolean {
  switch (preset) {
    case 'triangle':
      return x >= 0 && y >= 0 && x + y <= TRIANGLE_SIZE + 1e-9;
    case 'semicircle':
      return y >= 0 && x * x + y * y <= SEMICIRCLE_R * SEMICIRCLE_R + 1e-9;
    case 'l-bracket':
      return (
        x >= 0 &&
        y >= 0 &&
        x <= L_OUTER + 1e-9 &&
        y <= L_OUTER + 1e-9 &&
        (x <= L_THICK + 1e-9 || y <= L_THICK + 1e-9)
      );
  }
}

export function evaluateDensity(x: number, y: number, params: DensityParams): number {
  const linear = 1 + params.kx * x + params.ky * y;
  let hotspotBump = 0;
  if (params.hotspot.weight > 0) {
    const dx = x - params.hotspot.x;
    const dy = y - params.hotspot.y;
    const sigma2 = 0.48 * 0.48;
    hotspotBump = params.hotspot.weight * Math.exp(-(dx * dx + dy * dy) / (2 * sigma2));
  }
  return Math.max(0.08, linear + hotspotBump);
}

export function getDefaultHotspot(preset: LaminaPreset): { x: number; y: number } {
  switch (preset) {
    case 'triangle':
      return { x: 2.1, y: 0.45 };
    case 'semicircle':
      return { x: 1.35, y: 0.85 };
    case 'l-bracket':
      return { x: 2.35, y: 0.5 };
  }
}

export function computeLaminaProperties(
  preset: LaminaPreset,
  params: DensityParams,
  resolution = 140,
): LaminaProperties {
  const box = getLaminaBoundingBox(preset);
  const nx = Math.max(12, Math.floor(resolution));
  const ny = preset === 'l-bracket' ? nx : nx + 1;
  const dx = (box.xMax - box.xMin) / nx;
  const dy = (box.yMax - box.yMin) / ny;
  const dA = dx * dy;

  let area = 0;
  let sumX = 0;
  let sumY = 0;
  let mass = 0;
  let mx = 0; // M_x = \iint y \rho dA
  let my = 0; // M_y = \iint x \rho dA
  let ix = 0; // I_x = \iint y^2 \rho dA
  let iy = 0; // I_y = \iint x^2 \rho dA

  for (let i = 0; i < nx; i += 1) {
    const x = box.xMin + (i + 0.5) * dx;
    for (let j = 0; j < ny; j += 1) {
      const y = box.yMin + (j + 0.5) * dy;
      if (!isInsideLamina(preset, x, y)) continue;
      const rho = evaluateDensity(x, y, params);
      const dm = rho * dA;
      area += dA;
      sumX += x * dA;
      sumY += y * dA;
      mass += dm;
      mx += y * dm;
      my += x * dm;
      ix += y * y * dm;
      iy += x * x * dm;
    }
  }

  const safeArea = Math.max(1e-9, area);
  const safeMass = Math.max(1e-9, mass);
  const xBar = my / safeMass;
  const yBar = mx / safeMass;

  return {
    area,
    centroidX: sumX / safeArea,
    centroidY: sumY / safeArea,
    mass,
    mx,
    my,
    xBar,
    yBar,
    ix,
    iy,
    i0: ix + iy,
    centerInsideLamina: isInsideLamina(preset, xBar, yBar),
  };
}

export function sampleLaminaDensityCells(
  preset: LaminaPreset,
  params: DensityParams,
  gridCount = 34,
): LaminaCell[] {
  const box = getLaminaBoundingBox(preset);
  const nx = gridCount;
  const ny = gridCount;
  const dx = (box.xMax - box.xMin) / nx;
  const dy = (box.yMax - box.yMin) / ny;

  const raw: Array<{ x: number; y: number; rho: number }> = [];
  let maxRho = 1.0;

  for (let i = 0; i < nx; i += 1) {
    const x = box.xMin + (i + 0.5) * dx;
    for (let j = 0; j < ny; j += 1) {
      const y = box.yMin + (j + 0.5) * dy;
      if (!isInsideLamina(preset, x, y)) continue;
      const rho = evaluateDensity(x, y, params);
      if (rho > maxRho) maxRho = rho;
      raw.push({ x, y, rho });
    }
  }

  const denom = Math.max(0.5, maxRho);
  return raw.map((cell) => ({
    x: cell.x,
    y: cell.y,
    dx,
    dy,
    rho: cell.rho,
    normIntensity: clamp(cell.rho / denom, 0.08, 1),
  }));
}

export function getLaminaBoundaryPolygon(
  preset: LaminaPreset,
  arcSteps = 48,
): Array<{ x: number; y: number }> {
  if (preset === 'triangle') {
    return [
      { x: 0, y: 0 },
      { x: TRIANGLE_SIZE, y: 0 },
      { x: 0, y: TRIANGLE_SIZE },
    ];
  }
  if (preset === 'l-bracket') {
    return [
      { x: 0, y: 0 },
      { x: L_OUTER, y: 0 },
      { x: L_OUTER, y: L_THICK },
      { x: L_THICK, y: L_THICK },
      { x: L_THICK, y: L_OUTER },
      { x: 0, y: L_OUTER },
    ];
  }
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= arcSteps; i += 1) {
    const th = (Math.PI * i) / arcSteps;
    pts.push({
      x: SEMICIRCLE_R * Math.cos(th),
      y: SEMICIRCLE_R * Math.sin(th),
    });
  }
  return pts;
}

// [-1,1]² × [0,3] with density one plus a half-unit layer of excess density four.
// Each horizontal section has mean x² = mean y² = 1/3.
export function layeredBox(height: number) {
  const center = clamp(height, 0.25, 2.75);
  const base = 12,
    extra = 2 * 2 * 0.5 * 4,
    mass = base + extra;
  const zBar = (1.5 * base + center * extra) / mass;
  const zSecond = base * 3 + extra * (center ** 2 + 0.5 ** 2 / 12);
  return { center, mass, zBar, ix: mass / 3 + zSecond, iz: (2 * mass) / 3 };
}
