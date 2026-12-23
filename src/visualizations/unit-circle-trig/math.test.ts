import { describe, expect, test } from 'bun:test';
import { TAU, THETA_LIMIT, formatAngle, lapStart, snapAngle, spreadLabels, stopAtLap, threadPoint, unwrapAngle, windowStart } from './math';

describe('unit-circle-trig math', () => {
  test('dragging continues across ±π into another lap and stops at two laps', () => {
    expect(unwrapAngle(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(Math.PI + 0.1, 10);
    expect(unwrapAngle(TAU - 0.05, 0.2)).toBeCloseTo(TAU + 0.2, 10);
    expect(unwrapAngle(-0.1, -0.3)).toBeCloseTo(-0.3, 10);
    expect(unwrapAngle(THETA_LIMIT - 0.05, 0.2)).toBe(THETA_LIMIT);
    expect(unwrapAngle(-THETA_LIMIT + 0.05, -0.2)).toBe(-THETA_LIMIT);
  });

  test('snaps to and names multiples of π/6 and π/4, but leaves one radian alone', () => {
    expect(snapAngle(Math.PI / 4 + 0.02)).toBeCloseTo(Math.PI / 4, 12);
    expect(snapAngle(1)).toBe(1);
    expect(formatAngle(1)).toBe('1.00');
    expect([0, 1 / 6, 1 / 2, 2 / 3, 5 / 4, 1, -1 / 3, -4, 9 / 4].map((k) => formatAngle(k * Math.PI))).toEqual([
      '0', 'π/6', 'π/2', '2π/3', '5π/4', 'π', '−π/3', '−4π', '9π/4',
    ]);
  });

  test('the thread starts on the circle, ends on the axis and keeps its length', () => {
    for (const s of [-2, 0.7, 5]) {
      expect(threadPoint(s, 0, s).x).toBeCloseTo(Math.cos(s) - 1, 10);
      expect(threadPoint(s, 0, s).y).toBeCloseTo(Math.sin(s), 10);
      expect(threadPoint(s, 1, s)).toEqual({ x: s, y: 0, heading: 0 });
      for (const flat of [0, 0.4, 0.9, 1]) {
        let length = 0;
        for (let i = 1; i <= 2000; i += 1) {
          const a = threadPoint((s * (i - 1)) / 2000, flat, s);
          const b = threadPoint((s * i) / 2000, flat, s);
          length += Math.hypot(b.x - a.x, b.y - a.y);
        }
        expect(length).toBeCloseTo(Math.abs(s), 5);
      }
    }
  });

  test('one lap of thread stays outside the circle and inside the frame while it unrolls', () => {
    for (const length of [1, 4, TAU]) {
      for (let flat = 0.05; flat < 1; flat += 0.05) {
        for (let i = 0; i <= 100; i += 1) {
          const p = threadPoint((length * i) / 100, flat, length);
          expect(Math.hypot(1 + p.x, p.y)).toBeGreaterThan(1 - 1e-9);
          expect(Math.abs(p.y)).toBeLessThan(1.56);
        }
      }
    }
  });

  test('the window follows θ only when it leaves the first turn', () => {
    expect(windowStart(3, TAU)).toBe(0);
    expect(windowStart(TAU + 1, TAU)).toBeCloseTo(1, 10);
    expect(windowStart(-1, TAU)).toBeCloseTo(-1.4, 10);
    expect(windowStart(-0.001, TAU)).toBeCloseTo(-0.002, 10);
  });

  test('a finished turn belongs to its own lap', () => {
    expect([1, TAU, TAU + 0.1, 2 * TAU].map((t) => lapStart(t) / TAU)).toEqual([0, 0, 1, 1]);
    expect(lapStart(-TAU - 0.1)).toBe(-TAU);
    expect(lapStart(-TAU)).toBeCloseTo(0, 12);
  });

  test('a move stops at the end of its lap', () => {
    expect(stopAtLap(1, 2)).toBe(2);
    expect(stopAtLap(6.2, 6.6)).toBe(TAU);
    expect(stopAtLap(TAU, 6.6)).toBe(TAU);
    expect(stopAtLap(7, 20)).toBe(2 * TAU);
    expect(stopAtLap(0.1, -0.2)).toBe(-0.2);
    expect(stopAtLap(-6.2, -6.6)).toBe(-TAU);
  });

  test('labels stay apart, in order and off the axis', () => {
    expect(spreadLabels([40, 80], 100)).toEqual([40, 80]);
    expect(spreadLabels([72, 68, 51], 100)).toEqual([72, 58, 44]);
    expect(spreadLabels([100, 101, 130, 132], 100)).toEqual([75, 89, 130, 144]);
  });
});
