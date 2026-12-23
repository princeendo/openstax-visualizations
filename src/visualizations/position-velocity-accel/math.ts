export type MotionId = 'ball' | 'turnaround';

export interface Motion {
  label: string;
  noun: string;
  /** s(t) = c₀ + c₁t + c₂t² + c₃t³ */
  c: [number, number, number, number];
  tex: [s: string, v: string, a: string];
  end: number;
  sRange: [number, number];
  vRange: [number, number];
  /** Times where v = 0. */
  turns: number[];
  /** Times where a = 0. */
  bends: number[];
}

const TURN_GAP = Math.sqrt(3.8 ** 2 - 4 * 0.75 * 3.6);

export const MOTIONS: Record<MotionId, Motion> = {
  ball: {
    label: 'Ball thrown up',
    noun: 'ball',
    c: [0.5, 2.5, -0.5, 0],
    tex: ['s = 0.5 + 2.5t - 0.5t^2', 'v = 2.5 - t', 'a = -1'],
    // It lands here, so the motion stops.
    end: 2.5 + Math.sqrt(7.25),
    sRange: [-3, 4.4],
    vRange: [-4, 3],
    turns: [2.5],
    bends: [],
  },
  turnaround: {
    label: 'Double turnaround',
    noun: 'object',
    c: [0, 3.6, -1.9, 0.25],
    tex: ['s = 3.6t - 1.9t^2 + 0.25t^3', 'v = 3.6 - 3.8t + 0.75t^2', 'a = -3.8 + 1.5t'],
    end: 4.6,
    sRange: [-1.2, 4.2],
    vRange: [-2.3, 5.3],
    turns: [(3.8 - TURN_GAP) / 1.5, (3.8 + TURN_GAP) / 1.5],
    bends: [3.8 / 1.5],
  },
};

export function motionAt({ c }: Motion, t: number) {
  return {
    s: c[0] + t * (c[1] + t * (c[2] + t * c[3])),
    v: c[1] + t * (2 * c[2] + 3 * c[3] * t),
    a: 2 * c[2] + 6 * c[3] * t,
  };
}

export const signOf = (value: number) => (Math.abs(value) < 1e-9 ? 0 : Math.sign(value));

/** The motion cut wherever v or a crosses zero, so both keep one sign on each stretch. */
export function stretches(motion: Motion) {
  const cuts = [0, ...[...motion.turns, ...motion.bends].sort((p, q) => p - q), motion.end];
  return cuts.slice(1).map((to, i) => {
    const { v, a } = motionAt(motion, (cuts[i] + to) / 2);
    return { from: cuts[i], to, v: signOf(v), a: signOf(a) };
  });
}

/** Lands exactly on a time where v or a is zero, or on the end, when t is close to it. */
export function snapTime({ turns, bends, end }: Motion, t: number, reach: number): number {
  const time = Math.min(end, Math.max(0, t));
  return [...turns, ...bends, end].find((event) => Math.abs(event - time) < reach) ?? time;
}

/**
 * The time at which the object, followed from the time it has now, gets to position s.
 * It goes no further than the next turning point, so a drag cannot jump over part of the motion.
 * At a turning point it goes on and does not rewind.
 */
export function timeAtPosition(motion: Motion, s: number, now: number): number {
  const here = motionAt(motion, now);
  const forward = signOf(here.v) || signOf(here.a);
  const ahead = (s - here.s) * forward >= 0;
  // Pulled past a turning point: hold there.
  if (!ahead && signOf(here.v) === 0) return now;
  const stops = [0, ...motion.turns, motion.end];
  let near = now;
  let far = ahead
    ? (stops.find((stop) => stop > now + 1e-9) ?? motion.end)
    : (stops.reverse().find((stop) => stop < now - 1e-9) ?? 0);
  for (let i = 0; i < 40; i += 1) {
    const mid = (near + far) / 2;
    if ((motionAt(motion, mid).s - s) * (here.s - s) > 0) near = mid;
    else far = mid;
  }
  return snapTime(motion, far, 0.06);
}
