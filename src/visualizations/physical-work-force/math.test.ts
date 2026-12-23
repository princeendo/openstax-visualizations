import { describe, expect, test } from 'bun:test';
import { REACH, WATER, amount, asOne, cut, halfWidth, rateAt, sizeAt, total, type Job } from './math';

const sumOf = (job: Job, s: number, thickness: number, f: typeof total) =>
  cut(s, thickness).reduce((sum, { from, to }) => sum + f(job, from, to), 0);

describe('physical-work-force math', () => {
  test('equal steps of the spring cost 1, 3, 5 parts, and one box is twice the work', () => {
    expect(cut(3, 1).map(({ from, to }) => total('spring', from, to))).toEqual([3, 9, 15]);
    expect(total('spring', 1.5, 3)).toBeCloseTo(20.25, 10);
    expect(asOne('spring', 0, 3)).toBe(54);
  });

  test('sizes match the drawn shapes', () => {
    for (const s of [0, 1, 2.5, 4]) {
      for (const job of ['cylinder', 'coneDown', 'coneUp'] as const) expect(sizeAt(job, s)).toBeCloseTo(WATER * Math.PI * halfWidth(job, s) ** 2, 9);
      for (const job of ['gateDown', 'gateUp'] as const) expect(sizeAt(job, s)).toBeCloseTo(WATER * 2 * halfWidth(job, s), 9);
    }
  });

  test('average lift is 2 m, 1 m and 3 m, and the cones cost 1/6 and 1/2 of the cylinder', () => {
    const work = (job: Job) => total(job, 0, REACH);
    expect(work('cylinder')).toBeCloseTo(554.18, 2);
    expect(work('coneDown')).toBeCloseTo(work('cylinder') / 6, 9);
    expect(work('coneUp')).toBeCloseTo(work('cylinder') / 2, 9);
    expect((['cylinder', 'coneDown', 'coneUp'] as const).map((job) => Number((work(job) / amount(job, 0, REACH)).toFixed(9)))).toEqual([2, 1, 3]);
  });

  test('with the point down, the curves turn back at 4/3 m (cone) and 2 m (gate)', () => {
    for (const [job, turn] of [['coneDown', REACH / 3], ['gateDown', REACH / 2]] as const) {
      expect(rateAt(job, turn)).toBeGreaterThan(rateAt(job, turn - 0.05));
      expect(rateAt(job, turn)).toBeGreaterThan(rateAt(job, turn + 0.05));
    }
  });

  test('gate forces, and the usual mistake', () => {
    expect(total('gateDown', 0, REACH)).toBeCloseTo(78.4, 9);
    expect(total('gateUp', 0, REACH)).toBeCloseTo(156.8, 9);
    expect(asOne('gateDown', 0, REACH)).toBeCloseTo(235.2, 9);
  });

  test('pieces cover the job once, and thin boxes close on the true total', () => {
    expect(cut(0, 1)).toEqual([]);
    expect(cut(4, 0.1)).toHaveLength(40);
    expect(cut(2, 1.5)).toEqual([{ from: 0, to: 1.5 }, { from: 1.5, to: 2 }]);
    for (const job of ['spring', 'cylinder', 'coneDown', 'coneUp', 'gateDown', 'gateUp'] as const) {
      const exact = total(job, 0, 3.3);
      expect(sumOf(job, 3.3, 0.5, total)).toBeCloseTo(exact, 9);
      expect(cut(3.3, 0.001).reduce((sum, { from, to }) => sum + rateAt(job, (from + to) / 2) * (to - from), 0)).toBeCloseTo(exact, 3);
      expect(sumOf(job, 3.3, 1, asOne)).toBeGreaterThan(sumOf(job, 3.3, 0.5, asOne));
      expect(sumOf(job, 3.3, 0.5, asOne)).toBeGreaterThan(exact);
    }
  });
});
