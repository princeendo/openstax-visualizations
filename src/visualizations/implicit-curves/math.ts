export type CurveId = 'circle' | 'tilted' | 'folium';
export interface Point {
  x: number;
  y: number;
}

interface Curve {
  label: string;
  /** The expression keeps this value everywhere on the curve. */
  total: number;
  value: (x: number, y: number) => number;
  at: (theta: number) => Point;
  /** What one unit of dx, and one unit of dy, adds to the expression. */
  rates: (x: number, y: number) => Point;
  closed: boolean;
  /** Where P can go, and how much of the curve is drawn. */
  range: [number, number];
  drawn: [number, number];
  /** P snaps to these: level and vertical tangents, axis crossings, and points with simple coordinates. */
  landmarks: number[];
}

const TURN = 2 * Math.PI;
const FULL: [number, number] = [0, TURN];
/** The angle of (1.2, 1.6), a 3-4-5 triangle. */
export const SIMPLE = Math.atan2(1.6, 1.2);
const WING = Math.atan(0.4);

export const CURVES: Record<CurveId, Curve> = {
  circle: {
    label: 'Circle',
    total: 4,
    value: (x, y) => x * x + y * y,
    at: (t) => ({ x: 2 * Math.cos(t), y: 2 * Math.sin(t) }),
    rates: (x, y) => ({ x: 2 * x, y: 2 * y }),
    closed: true,
    range: FULL,
    drawn: FULL,
    landmarks: [0, SIMPLE, Math.PI / 2, Math.PI - SIMPLE, Math.PI, Math.PI + SIMPLE, 1.5 * Math.PI, TURN - SIMPLE],
  },
  tilted: {
    label: 'Tilted ellipse',
    total: 3,
    value: (x, y) => x * x - x * y + y * y,
    at: (t) => ({ x: Math.sqrt(3) * Math.cos(t) + Math.sin(t), y: Math.sqrt(3) * Math.cos(t) - Math.sin(t) }),
    rates: (x, y) => ({ x: 2 * x - y, y: 2 * y - x }),
    closed: true,
    range: FULL,
    drawn: FULL,
    landmarks: [1, 2, 4, 5, 7, 8, 10, 11].map((k) => (k * Math.PI) / 6),
  },
  folium: {
    label: 'Folium',
    total: 0,
    value: (x, y) => x ** 3 + y ** 3 - 3 * x * y,
    // Polar form: one smooth trip through the origin twice, along the x-axis and then along the y-axis.
    at: (t) => {
      const c = Math.cos(t);
      const s = Math.sin(t);
      const r = (3 * c * s) / (c ** 3 + s ** 3);
      return { x: r * c, y: r * s };
    },
    rates: (x, y) => ({ x: 3 * (x * x - y), y: 3 * (y * y - x) }),
    closed: false,
    range: [-WING, Math.PI / 2 + WING],
    drawn: [-0.62, Math.PI / 2 + 0.62],
    landmarks: [0, Math.atan(Math.cbrt(0.5)), Math.PI / 4, Math.atan(Math.cbrt(2)), Math.PI / 2],
  },
};

export function sampleCurve(id: CurveId, [from, to]: [number, number], count: number) {
  return Array.from({ length: count + 1 }, (_, i) => {
    const theta = from + ((to - from) * i) / count;
    return { theta, ...CURVES[id].at(theta) };
  });
}

/** Keeps theta on the curve and pulls it onto a landmark that is very close. */
export function snapTheta(id: CurveId, theta: number): number {
  const { closed, range, landmarks } = CURVES[id];
  const t = closed ? ((theta % TURN) + TURN) % TURN : Math.min(range[1], Math.max(range[0], theta));
  const near = landmarks.find((mark) => {
    const gap = Math.abs(mark - t);
    return Math.min(gap, closed ? TURN - gap : gap) < 0.028;
  });
  return near ?? t;
}

export function nearestTheta(id: CurveId, p: Point): number {
  const distance = (q: Point) => Math.hypot(q.x - p.x, q.y - p.y);
  const best = sampleCurve(id, CURVES[id].range, 1500).reduce((a, b) => (distance(b) < distance(a) ? b : a));
  return snapTheta(id, best.theta);
}

/** Direction of travel along the curve, whichever way is closer to `near`. It exists even where the curve crosses itself. */
export function tangentAngle(id: CurveId, theta: number, near: number): number {
  const a = CURVES[id].at(theta - 1e-4);
  const b = CURVES[id].at(theta + 1e-4);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  return near + Math.PI * Math.round((near - angle) / Math.PI) - (near - angle);
}

const isCrossing = (rates: Point) => Math.hypot(rates.x, rates.y) < 1e-6;

/** Pulls a turned arrow onto the balancing direction, or onto level or vertical. */
export function snapAngle(id: CurveId, theta: number, angle: number): number {
  const p = CURVES[id].at(theta);
  const right = Math.PI / 2;
  const targets = [Math.round(angle / right) * right];
  if (!isCrossing(CURVES[id].rates(p.x, p.y))) targets.unshift(tangentAngle(id, theta, angle));
  return targets.find((target) => Math.abs(target - angle) < 0.036) ?? angle;
}

/**
 * One step from P: what dx adds, what dy adds, and the rest, which shrinks faster than the step.
 * Where areas on the sides x and y are drawn, the step is cut so that it uses at most three quarters of a side.
 */
export function takeStep(id: CurveId, theta: number, angle: number, wanted: number) {
  const { at, rates, value } = CURVES[id];
  const p = at(theta);
  const rate = rates(p.x, p.y);
  const room = (side: number, direction: number) => (Math.abs(side) > 1e-9 && side * direction < 0 ? 0.75 * Math.abs(side / direction) : Infinity);
  const length = id === 'folium' ? wanted : Math.min(wanted, room(p.x, Math.cos(angle)), room(p.y, Math.sin(angle)));
  const dx = length * Math.cos(angle);
  const dy = length * Math.sin(angle);
  const xPart = rate.x * dx;
  const yPart = rate.y * dy;
  const crossing = isCrossing(rate);
  return {
    p,
    length,
    q: { x: p.x + dx, y: p.y + dy },
    dx,
    dy,
    /** The changes that must cancel. The product xy gives a share to dx and a share to dy. */
    parts: id === 'tilted' ? [2 * p.x * dx, -p.y * dx, 2 * p.y * dy, -p.x * dy] : [xPart, yPart],
    rest: value(p.x + dx, p.y + dy) - value(p.x, p.y) - xPart - yPart,
    crossing,
    /** Where the curve crosses itself every step balances, but only level and upright steps follow it. */
    onTangent: crossing ? Math.min(Math.abs(dx), Math.abs(dy)) < 1e-6 : Math.abs(xPart + yPart) < 0.002 * length * Math.hypot(rate.x, rate.y),
    /** null where the tangent is vertical, or where the balance does not choose a direction. */
    slope: Math.abs(rate.y) < 1e-6 ? null : -rate.x / rate.y,
  };
}
