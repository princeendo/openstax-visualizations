import { describe, expect, test } from 'bun:test';
import { AT_RIM, MAX_ANGLE, angleAt, areaTo, barLength, carriedStep, heightAt, slabEdges, type Kind } from './math';

const KINDS: Kind[] = ['rim', 'wall'];

function integrate(f: (t: number) => number, to: number, n = 4000) {
  const dt = to / n;
  return Array.from({ length: n }, (_, i) => f((i + 0.5) * dt) * dt).reduce((sum, v) => sum + v, 0);
}

describe('inverse trig integrals', () => {
  test('the area of the bars is the angle on the rim and the angle over a on the wall', () => {
    for (const kind of KINDS) for (const a of [1, 1.5, 2]) {
      expect(areaTo(kind, 0.8, a)).toBeCloseTo(integrate((t) => barLength(kind, t, a), 0.8), 5);
    }
    expect(areaTo('rim', 1, 2)).toBeCloseTo(Math.PI / 6, 10);
    expect(areaTo('wall', 2, 2)).toBeCloseTo(Math.PI / 8, 10);
  });

  test('height and angle undo each other, and stay in reach', () => {
    for (const kind of KINDS) expect(angleAt(kind, heightAt(kind, 0.7, 2), 2)).toBeCloseTo(0.7, 10);
    expect(angleAt('rim', 5, 1)).toBe(MAX_ANGLE.rim);
    expect(angleAt('wall', 1e9, 1)).toBe(MAX_ANGLE.wall);
  });

  test('four equal slabs cut unequal arcs, the same ones for every radius', () => {
    for (const a of [1, 2]) {
      const angles = slabEdges('rim', a, a).map((t) => angleAt('rim', t, a));
      expect(angles.slice(1).map((v, k) => (v - angles[k]).toFixed(2))).toEqual(['0.25', '0.27', '0.32', '0.72']);
    }
    expect(slabEdges('rim', 0, 1)).toEqual([0]);
    expect(slabEdges('wall', 0.7, 1)).toEqual([0, 0.5, 0.7]);
  });

  test('the enlarged step rises 1 and lands on the graph with the length of the bar', () => {
    for (const a of [1, 1.6]) {
      const start = carriedStep('rim', 0.6, a, 0, 3);
      expect(start.length * Math.sin(start.direction)).toBeCloseTo(1, 10);
      const end = carriedStep('rim', 0.6, a, 1, 3);
      expect(end.length).toBeCloseTo(barLength('rim', 0.6, a), 10);
      expect(end.x - end.length / 2).toBeCloseTo(3, 10);
      expect(end.y).toBeCloseTo(0.6, 10);
      // On the wall the landed step is the angle, which is a times the bar.
      expect(carriedStep('wall', 0.6, a, 1, 3).length).toBeCloseTo(a * barLength('wall', 0.6, a), 10);
    }
  });

  test('the wall divides by the line of sight twice, and the circle divides its radius away', () => {
    const [x, a] = [1.5, 2];
    const sight = Math.hypot(a, x);
    expect(carriedStep('wall', x, a, 0, 3).length).toBeCloseTo(a / sight, 10);
    expect(carriedStep('wall', x, a, AT_RIM, 3).length).toBeCloseTo(a / sight / sight, 10);
    expect(carriedStep('rim', x, a, 0, 3).length).toBeCloseTo(a / Math.sqrt(a * a - x * x), 10);
    expect(carriedStep('rim', x, a, AT_RIM, 3).length).toBeCloseTo(barLength('rim', x, a), 10);
  });
});
