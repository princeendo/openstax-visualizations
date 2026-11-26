export type TrigMode = 'sin' | 'cos';

export const TWO_PI = Math.PI * 2;

export interface CompassEvaluation {
  theta: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  dotProduct: number;
}

export interface TrigModeReading {
  mode: TrigMode;
  fnValue: number;
  derivValue: number;
  fnTex: string;
  derivTex: string;
  activeComponent: 'vertical' | 'horizontal';
}

export function normalizeAngle(theta: number): number {
  if (!Number.isFinite(theta)) return 0;
  const wrapped = ((theta % TWO_PI) + TWO_PI) % TWO_PI;
  return wrapped >= TWO_PI - 1e-12 ? 0 : wrapped;
}

export function evaluateTrigCompass(theta: number): CompassEvaluation {
  const norm = normalizeAngle(theta);
  const x = Math.cos(norm);
  const y = Math.sin(norm);
  const vx = -y;
  const vy = x;
  return {
    theta: norm,
    x,
    y,
    vx,
    vy,
    speed: Math.hypot(vx, vy),
    dotProduct: x * vx + y * vy,
  };
}

export function evaluateTrigMode(mode: TrigMode, theta: number): TrigModeReading {
  const compass = evaluateTrigCompass(theta);
  if (mode === 'sin') {
    return {
      mode,
      fnValue: compass.y,
      derivValue: compass.vy,
      fnTex: String.raw`\sin\theta`,
      derivTex: String.raw`(\sin\theta)' = \cos\theta`,
      activeComponent: 'vertical',
    };
  }
  return {
    mode,
    fnValue: compass.x,
    derivValue: compass.vx,
    fnTex: String.raw`\cos\theta`,
    derivTex: String.raw`(\cos\theta)' = -\sin\theta`,
    activeComponent: 'horizontal',
  };
}

export function angleFromVector(dx: number, dy: number): number {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return 0;
  if (Math.abs(dx) < 1e-12 && Math.abs(dy) < 1e-12) return 0;
  return normalizeAngle(Math.atan2(dy, dx));
}

export function sampleTrigWave(
  fn: (t: number) => number,
  tMin = 0,
  tMax = TWO_PI,
  steps = 180,
): Array<{ x: number; y: number }> {
  const count = Math.max(16, steps);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= count; i += 1) {
    const t = tMin + ((tMax - tMin) * i) / count;
    pts.push({ x: t, y: fn(t) });
  }
  return pts;
}

const NOTABLE_ANGLES: Array<{ value: number; label: string; tex: string }> = [
  { value: 0, label: '0', tex: '0' },
  { value: Math.PI / 6, label: 'π/6', tex: String.raw`\tfrac{\pi}{6}` },
  { value: Math.PI / 4, label: 'π/4', tex: String.raw`\tfrac{\pi}{4}` },
  { value: Math.PI / 3, label: 'π/3', tex: String.raw`\tfrac{\pi}{3}` },
  { value: Math.PI / 2, label: 'π/2', tex: String.raw`\tfrac{\pi}{2}` },
  { value: (2 * Math.PI) / 3, label: '2π/3', tex: String.raw`\tfrac{2\pi}{3}` },
  { value: (3 * Math.PI) / 4, label: '3π/4', tex: String.raw`\tfrac{3\pi}{4}` },
  { value: (5 * Math.PI) / 6, label: '5π/6', tex: String.raw`\tfrac{5\pi}{6}` },
  { value: Math.PI, label: 'π', tex: String.raw`\pi` },
  { value: (7 * Math.PI) / 6, label: '7π/6', tex: String.raw`\tfrac{7\pi}{6}` },
  { value: (5 * Math.PI) / 4, label: '5π/4', tex: String.raw`\tfrac{5\pi}{4}` },
  { value: (4 * Math.PI) / 3, label: '4π/3', tex: String.raw`\tfrac{4\pi}{3}` },
  { value: (3 * Math.PI) / 2, label: '3π/2', tex: String.raw`\tfrac{3\pi}{2}` },
  { value: (5 * Math.PI) / 3, label: '5π/3', tex: String.raw`\tfrac{5\pi}{3}` },
  { value: (7 * Math.PI) / 4, label: '7π/4', tex: String.raw`\tfrac{7\pi}{4}` },
  { value: (11 * Math.PI) / 6, label: '11π/6', tex: String.raw`\tfrac{11\pi}{6}` },
  { value: TWO_PI, label: '2π', tex: String.raw`2\pi` },
];

export function formatAngleLabel(theta: number, tolerance = 0.03): {
  text: string;
  tex: string;
} {
  const norm = normalizeAngle(theta);
  for (const item of NOTABLE_ANGLES) {
    if (Math.abs(norm - item.value) < tolerance) {
      return { text: item.label, tex: item.tex };
    }
  }
  const rad = `${norm.toFixed(2)} rad`;
  return { text: rad, tex: norm.toFixed(2) };
}
