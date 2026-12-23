import { describe, expect, test } from 'bun:test';
import {
  bendPoint,
  dragTheta,
  formatPi,
  otherNames,
  POLAR_PRESETS,
  pressTheta,
  splitBySign,
  type PolarPresetId,
} from './math';

const preset = (id: PolarPresetId) => POLAR_PRESETS.find((p) => p.id === id)!;
const UNIT = 0.9;

describe('polar-coordinates math', () => {
  test('bending starts at the graph, ends at the polar point and keeps every bar length', () => {
    for (const [theta, r] of [[0.7, 2], [Math.PI, -1], [5, 1.3]]) {
      const flat = bendPoint(theta, r, 0, UNIT);
      expect(flat.x).toBeCloseTo(r, 9);
      expect(flat.y).toBeCloseTo(UNIT * theta, 9);
      const polar = bendPoint(theta, r, 1, UNIT);
      expect(polar.x).toBeCloseTo(r * Math.cos(theta), 9);
      expect(polar.y).toBeCloseTo(r * Math.sin(theta), 9);
      const almostFlat = bendPoint(theta, r, 1e-5, UNIT);
      expect(almostFlat.x).toBeCloseTo(flat.x, 3);
      expect(almostFlat.y).toBeCloseTo(flat.y, 3);
      for (const s of [0.2, 0.5, 0.9]) {
        const base = bendPoint(theta, 0, s, UNIT);
        const tip = bendPoint(theta, r, s, UNIT);
        expect(Math.hypot(tip.x - base.x, tip.y - base.y)).toBeCloseTo(Math.abs(r), 9);
      }
    }
  });

  test('small drags follow the pointer from either end, at every bend', () => {
    for (const p of POLAR_PRESETS) {
      for (const s of [0, 0.2, 0.6, 1]) {
        for (const direction of [1, -1]) {
          const start = direction === 1 ? 0 : p.thetaMax;
          let theta = start;
          for (let i = 1; i <= 60; i++) {
            const target = start + direction * 0.1 * i;
            // A pointer on the bar's line, whatever the sign or size of r there.
            theta = dragTheta(bendPoint(target, 1, s, UNIT), s, UNIT, theta);
            expect(theta).toBeCloseTo(target, 6);
          }
        }
      }
    }
    // Past the end the angle keeps counting, so the drag does not jump to the opposite ray.
    expect(dragTheta({ x: -1, y: -0.1 }, 1, UNIT, -2.9)).toBeLessThan(-3);
  });

  test('a press finds the bar under the pointer and keeps the current theta on a tie', () => {
    const press = (id: PolarPresetId, theta: number, current: number, s = 1) =>
      pressTheta(bendPoint(theta, preset(id).r(theta), s, UNIT), preset(id), s, UNIT, current);
    for (const p of POLAR_PRESETS) {
      for (const s of [0, 0.2, 0.6, 1]) expect(press(p.id, 1.9, 1.7, s)).toBeCloseTo(1.9, 6);
    }
    // The inner loop is the negative bar, not the outer curve's ray.
    expect(press('limacon', 3, 0)).toBeCloseTo(3, 6);
    for (const end of [0, 2 * Math.PI]) {
      expect(press('limacon', end, end)).toBeCloseTo(end, 6);
      expect(pressTheta({ x: 2.98, y: -0.04 }, preset('limacon'), 1, UNIT, end)).toBeCloseTo(end, 1);
    }
  });

  test('cos 3θ names each point twice; sin 2θ and the spiral do not', () => {
    expect(otherNames(preset('rose-3'), 0.4)).toEqual([0.4 + Math.PI]);
    expect(otherNames(preset('rose-3'), 0.4 + Math.PI)[0]).toBeCloseTo(0.4, 9);
    expect(otherNames(preset('rose-4'), 0.4)).toEqual([]);
    expect(otherNames(preset('spiral'), 0.4)).toEqual([]);
  });

  test('at the pole, every other zero of r is the same point', () => {
    const others = (id: PolarPresetId, theta: number) => otherNames(preset(id), theta).map(formatPi);
    expect(others('rose-3', Math.PI / 6)).toEqual(['π/2', '5π/6', '7π/6', '3π/2', '11π/6']);
    expect(others('rose-4', 0)).toEqual(['π/2', 'π', '3π/2', '2π']);
    expect(others('limacon', (2 * Math.PI) / 3)).toEqual(['4π/3']);
    expect(others('limacon', (4 * Math.PI) / 3)).toEqual(['2π/3']);
    expect(others('cardioid', Math.PI)).toEqual([]);
    expect(others('spiral', 0)).toEqual([]);
  });

  test('the limaçon has one negative run, between 2π/3 and 4π/3', () => {
    const negative = splitBySign(preset('limacon'), 2 * Math.PI).filter((run) => run.negative);
    expect(negative.length).toBe(1);
    expect(negative[0].points[0].theta).toBeCloseTo((2 * Math.PI) / 3, 2);
    expect(negative[0].points.at(-1)!.theta).toBeCloseTo((4 * Math.PI) / 3, 2);
    expect(splitBySign(preset('cardioid'), 2 * Math.PI).some((run) => run.negative)).toBe(false);
  });

  test('formatPi reduces fractions', () => {
    expect([0, 1 / 24, 2 / 3, 1, 1.5, 4].map((m) => formatPi(m * Math.PI))).toEqual([
      '0', 'π/24', '2π/3', 'π', '3π/2', '4π',
    ]);
  });
});
