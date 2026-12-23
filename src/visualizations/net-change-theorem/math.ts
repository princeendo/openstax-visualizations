export type StoryId = 'road' | 'tank' | 'turns';

export interface Story {
  label: string;
  /** The last time shown. */
  end: number;
  /** Times where the rate is zero and changes sign. */
  turns: number[];
  rate: (t: number) => number;
  /** The integral of the rate from 0 to t. */
  change: (t: number) => number;
  unit: string;
  rateTex: string;
  amountTex: string;
}

const LINE = {
  end: 3,
  turns: [1],
  rate: (t: number) => t - 1,
  change: (t: number) => (t * t) / 2 - t,
  rateTex: 'v = t - 1',
  amountTex: String.raw`s = s(0) + \tfrac{1}{2}t^2 - t`,
};

export const STORIES: Record<StoryId, Story> = {
  road: { ...LINE, label: 'Road', unit: 'm' },
  tank: { ...LINE, label: 'Tank', unit: 'L' },
  turns: {
    label: 'Two turns',
    end: 6,
    turns: [3 - Math.sqrt(2.6), 3 + Math.sqrt(2.6)],
    rate: (t) => 0.25 * t * t - 1.5 * t + 1.6,
    change: (t) => t ** 3 / 12 - 0.75 * t * t + 1.6 * t,
    unit: 'm',
    rateTex: 'v = 0.25t^2 - 1.5t + 1.6',
    amountTex: String.raw`s = s(0) + \tfrac{1}{12}t^3 - 0.75t^2 + 1.6t`,
  },
};

/** When the tank runs dry. The level falls by 0.5 before it rises, so from 0.5 or more it never does. */
export const dryTime = (start: number) => (start < 0.5 ? 1 - Math.sqrt(1 - 2 * start) : null);

export interface Piece {
  from: number;
  to: number;
  change: number;
}

/** Cuts [0, T] at the given times. No piece may contain a turn if its change is to be all of one sign. */
export function cut(story: Story, T: number, times: number[]): Piece[] {
  const inside = [...new Set(times)].filter((time) => time > 1e-9 && time < T - 1e-9).sort((a, b) => a - b);
  const cuts = [0, ...inside, T];
  return T <= 1e-9
    ? []
    : cuts.slice(1).map((to, i) => ({ from: cuts[i], to, change: story.change(to) - story.change(cuts[i]) }));
}

/** One leg for each stretch between turns. */
export const legsOf = (story: Story, T: number) => cut(story, T, story.turns);

/** One strip for each second, split again at the turns. */
export const stripsOf = (story: Story, T: number) =>
  cut(story, T, [...story.turns, ...Array.from({ length: story.end }, (_, i) => i)]);

export const distanceOf = (story: Story, T: number) =>
  legsOf(story, T).reduce((sum, leg) => sum + Math.abs(leg.change), 0);

/** The change up to t, rounded. Labels are differences of these, so the printed numbers always add up. */
const shownAt = (story: Story, t: number) => Math.round(story.change(t) * 100) / 100;

export const shownChange = (story: Story, from: number, to: number) => shownAt(story, to) - shownAt(story, from);

export const shownDistance = (story: Story, T: number) =>
  legsOf(story, T).reduce((sum, leg) => sum + Math.abs(shownChange(story, leg.from, leg.to)), 0);

export interface RulerLeg extends Piece {
  /** Where the leg starts, measured from the start of the ruler. */
  x: number;
  y: number;
  endX: number;
  endY: number;
}

/** The trip as a ruler with a hinge at each turn. Backward legs have swung through `angle`: 0 points back, π points forward. */
export function ruler(story: Story, T: number, angle: number): RulerLeg[] {
  let x = 0;
  let y = 0;
  return legsOf(story, T).map((leg) => {
    const start = { x, y };
    if (leg.change < 0) {
      x -= leg.change * Math.sin(angle);
      y += leg.change * Math.cos(angle);
    } else y += leg.change;
    return { ...leg, ...start, endX: x, endY: y };
  });
}

/** Step of the time slider. */
export const TIME_STEP = 0.05;

/** Moves a time onto a whole second, a turn or the dry time when it is close to one. */
export function snapTime(story: Story, t: number, reach: number, dry: number | null = null): number {
  const time = Math.min(story.end, Math.max(0, t));
  // The slider rounds the dry time to its nearest step. Only that step may mean dry, or an arrow key could not leave it.
  if (dry !== null && Math.abs(time - dry) <= TIME_STEP / 2) return dry;
  return [...story.turns, Math.round(time)].find((mark) => Math.abs(mark - time) <= reach) ?? time;
}
