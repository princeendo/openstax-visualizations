export type CaseId = 'sine' | 'tangent' | 'secant';

/** One turn of the spoke. Every state is a whole number of steps. */
export const STEP = Math.PI / 24;

export interface TrigCase {
  id: CaseId;
  /** The largest number of steps that the picture has room for. */
  kMax: number;
  /** The substitution, and its rate dx/dθ. */
  x: (theta: number) => number;
  rate: (theta: number) => number;
  angleAt: (x: number) => number;
  /** The integrand at x(θ). */
  height: (theta: number) => number;
  /** height · rate, simplified, so that it is finite where the height is not. */
  paid: (theta: number) => number;
  /** Area under the integrand from the start to x(θ). */
  area: (theta: number) => number;
  /** Total when dθ alone replaces dx. */
  unpaidArea: (theta: number) => number;
}

export const CASES: Record<CaseId, TrigCase> = {
  sine: {
    id: 'sine',
    kMax: 12,
    x: (a) => 2 * Math.sin(a),
    rate: (a) => 2 * Math.cos(a),
    angleAt: (x) => Math.asin(Math.min(1, Math.max(-1, x / 2))),
    height: (a) => 2 * Math.cos(a),
    paid: (a) => 4 * Math.cos(a) ** 2,
    area: (a) => 2 * a + Math.sin(2 * a),
    unpaidArea: (a) => 2 * Math.sin(a),
  },
  tangent: {
    id: 'tangent',
    kMax: 8,
    x: (a) => 2 * Math.tan(a),
    rate: (a) => 2 / Math.cos(a) ** 2,
    angleAt: (x) => Math.atan(x / 2),
    height: (a) => Math.cos(a) / 2,
    paid: (a) => 1 / Math.cos(a),
    area: (a) => Math.asinh(Math.tan(a)),
    unpaidArea: (a) => Math.sin(a) / 2,
  },
  secant: {
    id: 'secant',
    kMax: 8,
    x: (a) => 2 / Math.cos(a),
    rate: (a) => (2 * Math.tan(a)) / Math.cos(a),
    angleAt: (x) => Math.acos(2 / Math.max(2, x)),
    height: (a) => Math.cos(a) / (4 * Math.tan(a)),
    paid: () => 0.5,
    area: (a) => a / 2,
    unpaidArea: () => Infinity,
  },
};

/**
 * Top edge of the area at θ, part of the way from the x-axis (t = 0) to the θ-axis (t = 1),
 * whose zero is at `zero` on the x-axis. When `pays` is true, the height keeps every area fixed.
 */
export function carry(c: TrigCase, theta: number, t: number, zero: number, pays: boolean) {
  const at = (1 - t) * c.x(theta) + t * (zero + theta);
  const height = pays && t > 0 ? c.paid(theta) / ((1 - t) * c.rate(theta) + t) : c.height(theta);
  return { at, height };
}
