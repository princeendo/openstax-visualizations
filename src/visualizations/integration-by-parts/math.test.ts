import { describe, expect, test } from 'bun:test';
import { EXAMPLES, edges, nearest, piles, snap } from './math';

const all = Object.values(EXAMPLES);

/** Adds up f · Δg over many small steps. */
function pile(f: (x: number) => number, g: (x: number) => number, a: number, b: number, n = 4000): number {
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const x = a + ((b - a) * i) / n;
    const next = a + ((b - a) * (i + 1)) / n;
    sum += ((f(x) + f(next)) / 2) * (g(next) - g(x));
  }
  return sum;
}

describe('integration by parts', () => {
  test('the two piles match strips added up one by one', () => {
    for (const ex of all) {
      for (const [a, b] of [[ex.a, ex.b], [ex.a, ex.max], [ex.min + 0.3, ex.max]]) {
        const p = piles(ex, a, b);
        expect(p.wanted).toBeCloseTo(pile(ex.u, ex.v, a, b), 5);
        expect(p.other).toBeCloseTo(pile(ex.v, ex.u, a, b), 5);
        if (ex.graph) expect(p.wanted).toBeCloseTo(pile(ex.graph, (x) => x, a, b), 5);
      }
    }
  });

  test('the areas named in the text', () => {
    const { ln, lnLate, xcos, swap } = EXAMPLES;
    expect(piles(ln, 1, Math.E).other).toBeCloseTo(Math.E - 1, 10);
    expect(piles(ln, 1, Math.E).wanted).toBeCloseTo(1, 10);
    for (const x of [1, 1.5, 2]) expect(piles(ln, x, x + 0.5).other).toBeCloseTo(0.5, 10);
    const late = piles(lnLate, 2, 4);
    expect(late.last - late.other).toBeCloseTo(3.545, 3);
    expect(late.wanted).toBeCloseTo(2.159, 3);
    expect(piles(xcos, 0, Math.PI / 2).other).toBeCloseTo(1, 10);
    const exchanged = piles(swap, 0, Math.PI / 2);
    expect(exchanged.last).toBeCloseTo(0, 10);
    expect(exchanged.other).toBeCloseTo(1 - Math.PI / 2, 10);
    expect(exchanged.wanted).toBeCloseTo(piles(xcos, 0, Math.PI / 2).wanted, 10);
  });

  test('strips cover a to b, and the last one may be partial', () => {
    for (const ex of all) {
      const e = edges(ex, ex.a, ex.b);
      expect([e[0], e[e.length - 1]]).toEqual([ex.a, ex.b]);
      expect(e.every((x, i) => i === 0 || (x > e[i - 1] && x - e[i - 1] < ex.dx + 1e-6))).toBe(true);
    }
    expect(edges(EXAMPLES.xcos, 0, Math.PI / 2)).toHaveLength(11);
  });

  test('a dragged corner finds its x, and the end of the range is exact', () => {
    for (const ex of all) {
      expect(nearest(ex, ex.v(ex.b), ex.u(ex.b), ex.min, ex.max)).toBeCloseTo(ex.b, 2);
      expect(snap(ex, Number(ex.max.toFixed(2)))).toBe(ex.max);
      expect(snap(ex, ex.max - 0.012)).toBeLessThan(ex.max);
    }
  });
});
