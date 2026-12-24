import { describe, expect, test } from 'bun:test';
import { CURVES, bendOf, chordAt, enclosed, marksBetween, parabolaAt, rules, sample, spread, trueArea } from './math';

const misses = (id: keyof typeof CURVES, count: number, a = CURVES[id].a) => {
  const r = rules(CURVES[id], a, count);
  const area = trueArea(CURVES[id], a);
  return { t: r.trapezoid - area, m: r.midpoint - area, s: r.simpson - area };
};

describe('numerical-integration math', () => {
  test('the true area matches the antiderivatives', () => {
    expect(trueArea(CURVES.sine, 0)).toBeCloseTo(1.6 * (1 - Math.cos(1.6)) + 1.8 * 1.6, 10);
    expect(trueArea(CURVES.cubic, -1.5)).toBeCloseTo(0.0875 * (2.5 ** 4 - 1.5 ** 4) - 0.4 * (2.5 ** 2 - 1.5 ** 2) + 8, 10);
    expect(trueArea(CURVES.bell, 0) + trueArea(CURVES.bell, 0.5)).toBeCloseTo(0.746824132812, 10);
  });

  test('the chord misses about twice as much as the tangent, on the other side', () => {
    const { t, m } = misses('sine', 1);
    expect(t).toBeLessThan(0);
    expect(t / m).toBeCloseTo(-1.93, 1);
    const cubic = misses('cubic', 1);
    expect(cubic.t / cubic.m).toBeCloseTo(-2, 9);
    expect(cubic.s).toBeCloseTo(0, 10);
  });

  test('doubling the panels divides the misses by about 4, 4 and 16', () => {
    const [one, two] = [misses('sine', 2), misses('sine', 4)];
    expect(one.t / two.t).toBeCloseTo(4, 0);
    expect(one.m / two.m).toBeCloseTo(4, 0);
    expect(one.s / two.s).toBeCloseTo(16, 0);
  });

  test('the parabola passes through three points and its area is the two-thirds mix', () => {
    const { panels: [p], simpson } = rules(CURVES.sine, 0, 1);
    for (const x of [p.x0, p.mid, p.x1]) expect(parabolaAt(p, x)).toBeCloseTo(CURVES.sine.f(x), 12);
    const n = 2000;
    const area = Array.from({ length: n }, (_, i) => parabolaAt(p, ((i + 0.5) * 1.6) / n) * (1.6 / n)).reduce((a, b) => a + b);
    expect(area).toBeCloseTo(simpson, 5);
    expect(chordAt(p, p.mid) + p.rise).toBeCloseTo(p.yMid, 12);
  });

  test('on the cubic, the two gaps at equal distances from the middle are opposite', () => {
    const { panels: [p] } = rules(CURVES.cubic, -1.5, 1);
    const gap = (x: number) => CURVES.cubic.f(x) - parabolaAt(p, x);
    expect(Math.abs(gap(p.mid + 1.2))).toBeGreaterThan(0.5);
    expect(gap(p.mid + 1.2)).toBeCloseTo(-gap(p.mid - 1.2), 12);
  });

  test('bend of the bell curve changes near 0.71', () => {
    expect([0, 0.5, 0.8].map((a) => bendOf(CURVES.bell, a))).toEqual(['down', 'mixed', 'up']);
    expect(bendOf(CURVES.sine, 0)).toBe('down');
  });

  test('T and M can miss on the same side only with one panel at 0.465', () => {
    const one = misses('bell', 1, 0.465);
    const two = misses('bell', 2, 0.465);
    expect(one.t * one.m).toBeGreaterThan(0);
    expect(two.t * two.m).toBeLessThan(0);
  });

  test('the bell curve can stay between its edges after the bend changes', () => {
    const inside = (a: number) => enclosed(CURVES.bell, rules(CURVES.bell, a, 1).panels);
    expect([0, 0.25, 0.465, 0.8].map(inside)).toEqual([true, true, false, true]);
  });

  test('the signs on the cubic mirror each other', () => {
    const { panels: [p] } = rules(CURVES.cubic, -1.5, 1);
    const [first, second, ...rest] = marksBetween(p, CURVES.cubic.f, (x) => parabolaAt(p, x), 0.1, 0.1, 0.1);
    expect(rest).toEqual([]);
    expect([first.sign, second.sign]).toEqual([1, -1]);
    expect(p.mid - first.x).toBeCloseTo(second.x - p.mid, 0);
  });

  test('every sign is inside its own region', () => {
    for (const curve of Object.values(CURVES)) for (const a of [curve.a, curve.aMax ?? curve.a]) for (const count of [1, 2, 4, 8]) {
      const { panels, trapezoid, midpoint } = rules(curve, a, count);
      const mean = (midpoint - trapezoid) / curve.width;
      for (const level of [0.1, 0.5, 2 / 3, 1]) for (const p of panels) {
        const over = (x: number) => curve.f(x) - chordAt(p, x);
        const w = (p.x1 - p.x0) / 12;
        for (const { x, y, sign } of marksBetween(p, over, () => level * mean, w, Math.abs(mean) / 10, w)) {
          for (const at of [x - w / 2, x, x + w / 2]) {
            expect((over(at) - y) * sign).toBeGreaterThan(0);
            expect((y - level * mean) * sign).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  test('a hill that is wholly below the level has a sign in each corner', () => {
    const { panels: [p], trapezoid, midpoint } = rules(CURVES.sine, 0, 2);
    const level = ((2 / 3) * (midpoint - trapezoid)) / CURVES.sine.width;
    const over = (x: number) => CURVES.sine.f(x) - chordAt(p, x);
    expect(Math.max(...sample(p).map(over))).toBeLessThan(level);
    const marks = marksBetween(p, over, () => level, 0.03, 0.005, 0.03);
    expect(marks.map((m) => [m.sign, m.x < p.mid])).toEqual([[-1, true], [-1, false]]);
  });

  test('the gap below the top of the parabola is the square of the distance', () => {
    const { panels: [p] } = rules(CURVES.sine, 0, 1);
    expect(chordAt(p, 1.2) + p.rise - parabolaAt(p, 1.2)).toBeCloseTo(p.rise / 4, 12);
  });

  test('spread keeps order and separates close labels', () => {
    expect(spread([10, 60], 14)).toEqual([10, 60]);
    expect(spread([20, 18], 14)).toEqual([26, 12]);
  });
});
