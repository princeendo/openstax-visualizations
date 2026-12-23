import { describe, expect, test } from 'bun:test';
import {
  CURVES,
  LOOP_CROSSING_T,
  accumulate,
  evaluate,
  formatRate,
  landmarks,
  nearestT,
  snapT,
  tangentDirection,
  tangentState,
  timeSlices,
  timeStep,
} from './math';

const PI = Math.PI;

describe('parametric-calculus math', () => {
  test('rates match finite differences on every curve', () => {
    const h = 1e-6;
    for (const { id, defaultT: t } of CURVES) {
      const p = evaluate(id, t);
      const a = evaluate(id, t - h);
      const b = evaluate(id, t + h);
      expect(p.dx).toBeCloseTo((b.x - a.x) / (2 * h), 6);
      expect(p.dy).toBeCloseTo((b.y - a.y) / (2 * h), 6);
    }
  });

  test('the loop visits (1, 0) twice with opposite slopes', () => {
    for (const sign of [-1, 1]) {
      const p = evaluate('loop', sign * LOOP_CROSSING_T);
      expect(p.x).toBeCloseTo(1, 12);
      expect(p.y).toBeCloseTo(0, 12);
      expect(p.dy / p.dx).toBeCloseTo((sign * Math.sqrt(3)) / 2, 10);
    }
    expect(nearestT('loop', 1, 0, -1.6, 0.07)).toBeLessThan(0);
    expect(nearestT('loop', 1, 0, 1.6, 0.07)).toBeGreaterThan(0);
  });

  test('landmarks are classified, and dragging can land on each one', () => {
    expect(landmarks('loop').map(tangentState)).toEqual(['horizontal', 'vertical', 'horizontal']);
    expect(landmarks('astroid').every((p) => tangentState(p) === 'stopped')).toBe(true);
    expect(landmarks('cycloid').map(tangentState)).toEqual(['stopped', 'horizontal', 'stopped']);
    for (const { id } of CURVES) {
      for (const p of landmarks(id)) expect(snapT(id, p.t + 0.003)).toBeCloseTo(p.t, 10);
    }
  });

  test('a gradual drag onto a stopping point lands on it', () => {
    const dragTo = (id: 'astroid' | 'cycloid', from: number, to: number) => {
      const a = evaluate(id, from);
      const b = evaluate(id, to);
      let t = from;
      for (let i = 1; i <= 40; i++) {
        t = nearestT(id, a.x + ((b.x - a.x) * i) / 40, a.y + ((b.y - a.y) * i) / 40, t, 0.07);
      }
      return t;
    };
    expect(dragTo('astroid', PI / 5, PI / 2)).toBeCloseTo(PI / 2, 10);
    expect(dragTo('cycloid', (2 * PI) / 3, 2 * PI)).toBeCloseTo(2 * PI, 10);
    // (2, 0) is both the start and the end of the astroid.
    expect(dragTo('astroid', 0.4, 0)).toBe(0);
    expect(dragTo('astroid', 5.9, 2 * PI)).toBeCloseTo(2 * PI, 10);
  });

  test('a small rate keeps its sign and digits; only zero prints as 0.00', () => {
    expect(formatRate(-0.00411)).toBe('−0.00411');
    expect(formatRate(-38.188)).toBe('−38.19');
    expect(formatRate(-1e-16)).toBe('0.00');
    expect(formatRate(1 - 1e-12)).toBe('1.00');
  });

  test('where the point stops, the tangent comes from the nearby slopes', () => {
    const vertical = (id: 'astroid' | 'cycloid', t: number) =>
      Math.abs(tangentDirection(id, evaluate(id, t)).y) === 1;
    expect(vertical('astroid', 0)).toBe(false);
    expect(vertical('astroid', PI / 2)).toBe(true);
    expect(vertical('cycloid', 0)).toBe(true);
    expect(vertical('cycloid', 2 * PI)).toBe(true);
  });

  test('accumulated length and signed area match the exact values', () => {
    expect(accumulate('cycloid', 'speed', 2 * PI)).toBeCloseTo(8, 6);
    expect(accumulate('astroid', 'speed', 2 * PI)).toBeCloseTo(12, 3);
    expect(accumulate('cycloid', 'areaRate', 2 * PI)).toBeCloseTo(3 * PI, 6);
    expect(accumulate('astroid', 'areaRate', 2 * PI)).toBeCloseTo(-1.5 * PI, 6);
    expect(accumulate('loop', 'areaRate', 2)).toBeCloseTo(-3.2, 6);
    expect(accumulate('loop', 'speed', -2)).toBe(0);
  });

  test('one time step is a slice wide and shortens at the end', () => {
    expect(timeStep('loop', 1)).toBeCloseTo(0.25, 12);
    expect(timeStep('loop', 1.9)).toBeCloseTo(0.1, 12);
    expect(timeStep('loop', 2)).toBe(0);
  });

  test('time slices cover the elapsed time and never mix signs', () => {
    expect(timeSlices('loop', -2)).toEqual([]);
    const slices = timeSlices('loop', 2);
    expect(slices.length).toBe(18);
    expect(slices[0].from).toBe(-2);
    expect(slices[17].to).toBe(2);
    for (const s of slices) {
      for (const f of [0.01, 0.99]) {
        const rate = evaluate('loop', s.from + f * (s.to - s.from)).areaRate;
        expect(rate < 0).toBe(s.negative);
      }
    }
  });
});
