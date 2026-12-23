import { describe, expect, test } from 'bun:test';
import { STORIES, distanceOf, dryTime, legsOf, ruler, shownChange, shownDistance, snapTime, stripsOf, TIME_STEP } from './math';

const all = Object.values(STORIES);

describe('net-change-theorem math', () => {
  test('the change is the integral of the rate, and the rate is zero at each turn', () => {
    const h = 1e-5;
    for (const story of all) {
      for (const t of [0.5, 1.7, 2.9]) {
        expect((story.change(t + h) - story.change(t - h)) / (2 * h)).toBeCloseTo(story.rate(t), 8);
      }
      for (const turn of story.turns) expect(story.rate(turn)).toBeCloseTo(0, 10);
    }
  });

  test('one-second strips of t − 1 give −0.5, +0.5 and +1.5', () => {
    expect(stripsOf(STORIES.road, 3).map((strip) => strip.change)).toEqual([-0.5, 0.5, 1.5]);
    expect(distanceOf(STORIES.road, 3)).toBeCloseTo(2.5, 10);
    expect(STORIES.road.change(2)).toBe(0);
    expect(distanceOf(STORIES.road, 2)).toBeCloseTo(1, 10);
  });

  test('strips add up to the change, and no strip crosses a turn', () => {
    for (const story of all) {
      expect(stripsOf(story, 0)).toEqual([]);
      for (const T of [0.4, 1, 2.3, story.end]) {
        const strips = stripsOf(story, T);
        expect(strips.reduce((sum, strip) => sum + strip.change, 0)).toBeCloseTo(story.change(T), 10);
        expect(strips.reduce((sum, strip) => sum + Math.abs(strip.change), 0)).toBeCloseTo(distanceOf(story, T), 10);
      }
    }
  });

  test('the ruler ends at the change when folded back and at the distance when straight', () => {
    for (const story of all) {
      expect(ruler(story, story.end, 0).at(-1)!.endY).toBeCloseTo(story.change(story.end), 10);
      const straight = ruler(story, story.end, Math.PI).at(-1)!;
      expect(straight.endY).toBeCloseTo(distanceOf(story, story.end), 10);
      expect(straight.endX).toBeCloseTo(0, 10);
      for (const leg of ruler(story, story.end, 1)) {
        expect(Math.hypot(leg.endX - leg.x, leg.endY - leg.y)).toBeCloseTo(Math.abs(leg.change), 10);
      }
    }
  });

  test('two turns give three legs of about +1.0, −1.4 and +1.0', () => {
    expect(legsOf(STORIES.turns, 6).map((leg) => leg.change.toFixed(1))).toEqual(['1.0', '-1.4', '1.0']);
    expect(STORIES.turns.change(6)).toBeCloseTo(0.6, 10);
  });

  test('the printed strips add up to the printed change and distance, and stay within a rounding step', () => {
    for (const story of all) {
      for (let T = 0; T <= story.end; T += 0.05) {
        const printed = stripsOf(story, T).map((strip) => Number(shownChange(story, strip.from, strip.to).toFixed(2)));
        const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
        expect(sum(printed)).toBeCloseTo(Number(shownChange(story, 0, T).toFixed(2)), 8);
        expect(sum(printed.map(Math.abs))).toBeCloseTo(Number(shownDistance(story, T).toFixed(2)), 8);
        expect(Math.abs(shownChange(story, 0, T) - story.change(T))).toBeLessThan(0.00501);
      }
    }
  });

  test('a tank that starts below 0.5 is empty at its dry time', () => {
    expect(dryTime(0)).toBe(0);
    for (const start of [0.1, 0.3, 0.4]) expect(start + STORIES.tank.change(dryTime(start)!)).toBeCloseTo(0, 10);
    expect(dryTime(0.5)).toBeNull();
  });

  test('the slider keeps the dry time after rounding it, and one step back leaves it', () => {
    for (const start of [0.1, 0.2, 0.3, 0.4]) {
      const dry = dryTime(start)!;
      const rounded = Math.round(dry / TIME_STEP) * TIME_STEP;
      expect(snapTime(STORIES.tank, rounded, 0.03, dry)).toBe(dry);
      expect(snapTime(STORIES.tank, rounded - TIME_STEP, 0.03, dry)).toBeLessThan(dry);
    }
  });

  test('time snaps to whole seconds and turns, and stays in range', () => {
    expect(snapTime(STORIES.turns, 1.4, 0.03)).toBe(STORIES.turns.turns[0]);
    expect(snapTime(STORIES.road, 1.98, 0.03)).toBe(2);
    expect(snapTime(STORIES.road, 1.5, 0.03)).toBe(1.5);
    expect(snapTime(STORIES.road, 9, 0.03)).toBe(3);
  });
});
