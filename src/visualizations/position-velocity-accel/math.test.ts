import { describe, expect, test } from 'bun:test';
import { MOTIONS, motionAt, signOf, snapTime, stretches, timeAtPosition } from './math';

const { ball, turnaround } = MOTIONS;

describe('position-velocity-accel math', () => {
  test('v and a are the slopes of s and v', () => {
    const h = 1e-5;
    for (const motion of [ball, turnaround]) {
      for (const t of [0.4, 1.5, 2.8, 4.3]) {
        const [before, now, after] = [t - h, t, t + h].map((time) => motionAt(motion, time));
        expect(now.v).toBeCloseTo((after.s - before.s) / (2 * h), 5);
        expect(now.a).toBeCloseTo((after.v - before.v) / (2 * h), 5);
      }
    }
  });

  test('listed zeros are zeros, and the ball ends on the ground', () => {
    for (const motion of [ball, turnaround]) {
      for (const t of motion.turns) expect(signOf(motionAt(motion, t).v)).toBe(0);
      for (const t of motion.bends) expect(signOf(motionAt(motion, t).a)).toBe(0);
    }
    expect(motionAt(ball, ball.end).s).toBeCloseTo(0, 9);
  });

  test('speed grows exactly on the stretches where v and a have the same sign', () => {
    for (const motion of [ball, turnaround]) {
      for (const { from, to, v, a } of stretches(motion)) {
        const speed = (t: number) => Math.abs(motionAt(motion, t).v);
        expect(Math.sign(speed(to) - speed(from))).toBe(v * a);
      }
    }
    expect(stretches(ball).map((x) => x.v * x.a)).toEqual([-1, 1]);
    expect(stretches(turnaround).map((x) => x.v * x.a)).toEqual([-1, 1, -1, 1]);
  });

  test('carrying the ball over the top moves on to the fall', () => {
    expect(timeAtPosition(ball, 2.5, 0.95)).toBeCloseTo(1, 1);
    expect(timeAtPosition(ball, 4, 2.3)).toBe(2.5);
    expect(timeAtPosition(ball, 3.5, 2.5)).toBeCloseTo(3, 1);
    expect(timeAtPosition(ball, -2, 5)).toBe(ball.end);
  });

  test('a drag never jumps over part of the motion', () => {
    expect(timeAtPosition(ball, 0, 0.05)).toBeCloseTo(0, 6);
    expect(timeAtPosition(turnaround, -0.3, 0)).toBeCloseTo(0, 6);
    expect(timeAtPosition(ball, 5, 4)).toBe(2.5);
    expect(timeAtPosition(ball, 5, 2.5)).toBe(2.5);
    expect(timeAtPosition(turnaround, -1, turnaround.turns[1])).toBe(turnaround.turns[1]);
    expect(timeAtPosition(turnaround, -1, 2)).toBe(turnaround.turns[1]);
    expect(timeAtPosition(turnaround, 0.5, turnaround.turns[1])).toBeGreaterThan(turnaround.turns[1]);
  });

  test('times snap to events only when close', () => {
    expect(snapTime(turnaround, 1.25, 0.03)).toBe(turnaround.turns[0]);
    expect(snapTime(turnaround, 1.3, 0.03)).toBe(1.3);
    expect(snapTime(ball, 9, 0.03)).toBe(ball.end);
  });
});
