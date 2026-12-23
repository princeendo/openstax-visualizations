export const TAU = 2 * Math.PI;
/** Two laps each way. */
export const THETA_LIMIT = 2 * TAU;

/** Continues prevTheta to the nearest angle that points the same way as rawAngle, within the two-lap limit. */
export function unwrapAngle(prevTheta: number, rawAngle: number): number {
  const next = rawAngle + TAU * Math.round((prevTheta - rawAngle) / TAU);
  return Math.min(THETA_LIMIT, Math.max(-THETA_LIMIT, next));
}

function nearestSpecialAngle(theta: number): { top: number; bottom: number; value: number } {
  const sixth = Math.round((6 * theta) / Math.PI);
  const quarter = Math.round((4 * theta) / Math.PI);
  const bySixth = Math.abs(theta - (sixth * Math.PI) / 6) <= Math.abs(theta - (quarter * Math.PI) / 4);
  let [top, bottom] = bySixth ? [sixth, 6] : [quarter, 4];
  for (const d of [2, 3]) {
    while (top % d === 0 && bottom % d === 0) [top, bottom] = [top / d, bottom / d];
  }
  return { top, bottom, value: (top * Math.PI) / bottom };
}

/** Snaps to a multiple of π/6 or π/4 when close to one. */
export function snapAngle(theta: number, tolerance = 0.04): number {
  const { value } = nearestSpecialAngle(theta);
  return Math.abs(theta - value) <= tolerance ? value : theta;
}

export function formatAngle(theta: number): string {
  const { top, bottom, value } = nearestSpecialAngle(theta);
  if (Math.abs(theta - value) > 1e-3) return theta.toFixed(2).replace('-', '−');
  if (top === 0) return '0';
  const size = Math.abs(top);
  return `${top < 0 ? '−' : ''}${size === 1 ? '' : size}π${bottom === 1 ? '' : `/${bottom}`}`;
}

/**
 * A thread of the given signed length, at distance s from its first end, as an offset from that end.
 * flat = 0 wraps it on the unit circle from (1, 0) and flat = 1 lays it along the axis. Its length never changes.
 * In between, a thread of at most one lap stays outside that circle and hangs at most 1.55 below the axis.
 */
export function threadPoint(s: number, flat: number, length: number): { x: number; y: number; heading: number } {
  const bend = 1 - flat;
  const drop = Math.min((bend * Math.abs(length)) / 2, Math.PI / 2, Math.acos(Math.max(-1, 1 - 1.55 * bend)));
  const start = flat === 0 ? Math.PI / 2 : -Math.sign(length) * drop;
  const heading = start + bend * s;
  if (bend < 1e-6) return { x: s, y: 0, heading: 0 };
  return {
    x: (Math.sin(heading) - Math.sin(start)) / bend,
    y: (Math.cos(start) - Math.cos(heading)) / bend,
    heading,
  };
}

/** First angle shown on the graph: 0 until θ leaves [0, visible], then the window follows θ. A negative θ keeps a small gap before it. */
export function windowStart(theta: number, visible: number): number {
  return theta > visible ? theta - visible : Math.min(0, Math.max(2 * theta, theta - 0.4));
}

/** Where the current lap began. A whole number of turns still belongs to the lap that finished it. */
export function lapStart(theta: number): number {
  return TAU * Math.trunc(theta / TAU - Math.sign(theta) * 1e-9);
}

/** Stops a move from theta to next at the end of the lap that theta is in. */
export function stopAtLap(theta: number, next: number): number {
  const lap = lapStart(theta);
  return Math.min(Math.max(lap, 0) + TAU, Math.max(Math.min(lap, 0) - TAU, next));
}

/** Moves label heights apart by at least gap, away from the axis, which stays clear. */
export function spreadLabels(ys: number[], axis: number, gap = 14): number[] {
  const out = [...ys];
  const order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]);
  let limit = axis - 11;
  for (const i of order.filter((k) => ys[k] < axis + 10).reverse()) {
    out[i] = Math.min(ys[i], limit);
    limit = out[i] - gap;
  }
  limit = axis + 10;
  for (const i of order.filter((k) => ys[k] >= axis + 10)) {
    out[i] = Math.max(ys[i], limit);
    limit = out[i] + gap;
  }
  return out;
}
