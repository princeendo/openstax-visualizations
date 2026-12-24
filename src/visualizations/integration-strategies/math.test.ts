import { describe, expect, test } from 'bun:test';
import { carry, integrate, looksEqual, PROBLEMS, STRIPS, type Move } from './math';

const problems = Object.values(PROBLEMS);
const sent = problems.flatMap((p) => Object.values(p.moves).filter((m): m is Move => typeof m !== 'string').map((move) => ({ p, move })));

describe('integration strategies', () => {
  test('areas match the values in the text', () => {
    const area = (id: keyof typeof PROBLEMS) => integrate(PROBLEMS[id].f, 0, PROBLEMS[id].b);
    expect(area('plain')).toBeCloseTo(Math.PI / 4, 6);
    expect(area('withX')).toBeCloseTo(Math.log(2) / 2, 6);
    expect(area('minus')).toBeCloseTo(Math.log(3) / 2, 6);
    expect(area('stretchExp')).toBeCloseTo((1 - 1 / Math.E) / 2, 6);
    expect(area('partsExp')).toBeCloseTo(1 - 2 / Math.E, 6);
    expect(area('bell')).toBeCloseTo(0.746824, 6);
  });

  test('the pieces add up to f, and every strip keeps its area on the way', () => {
    for (const { p, move } of sent) {
      const x = 0.37 * p.b;
      expect(move.pieces.reduce((sum, { part }) => sum + part(x), 0)).toBeCloseTo(p.f(x), 9);
      for (let k = 0; k < STRIPS; k += 1) {
        const whole = integrate(p.f, (k * p.b) / STRIPS, ((k + 1) * p.b) / STRIPS);
        for (const t of [0, 0.4, 1]) expect(carry(p, move.pieces, k, t).reduce((sum, r) => sum + r.w * r.h, 0)).toBeCloseTo(whole, 9);
      }
    }
  });

  test('the strips arrive under the graph that is drawn', () => {
    for (const { p, move } of sent) {
      for (const { part, to } of move.pieces) {
        for (const x of [0.2 * p.b, 0.9 * p.b]) {
          const rate = Math.abs(to(x + 1e-5) - to(x - 1e-5)) / 2e-5;
          expect(move.shape(to(x)) * rate).toBeCloseTo(part(x), 5);
        }
      }
    }
  });

  test('each wrong answer has the slope that is drawn, and it is not f', () => {
    for (const { f, b, wrong } of problems) {
      const x = 0.8 * b;
      expect((wrong.G(x + 1e-5) - wrong.G(x - 1e-5)) / 2e-5).toBeCloseTo(wrong.slope(x), 6);
      expect(Math.abs(wrong.slope(x) - f(x))).toBeGreaterThan(0.05);
    }
  });

  test('a wrong answer can agree with f at one strip, but not at every strip', () => {
    const agrees = ({ f, b, wrong }: (typeof problems)[number], k: number) => looksEqual(wrong.slope(((k + 0.5) * b) / STRIPS), f(((k + 0.5) * b) / STRIPS));
    expect(agrees(PROBLEMS.minus, 0)).toBe(true);
    expect(agrees(PROBLEMS.partsExp, 5)).toBe(true);
    for (const p of problems) expect(Array.from({ length: STRIPS }, (_, k) => agrees(p, k))).toContain(false);
  });

  test('parts: the box and the signed level strips give the area', () => {
    for (const p of problems) {
      const move = p.moves.parts;
      if (typeof move === 'string') continue;
      const v = move.pieces[0].to;
      const u = (x: number) => move.shape(v(x));
      const slope = (x: number) => (u(x + 1e-5) - u(x - 1e-5)) / 2e-5;
      const other = integrate((x) => v(x) * slope(x), 1e-4, p.b - 1e-4);
      expect(u(p.b) * v(p.b) - other).toBeCloseTo(integrate(p.f, 0, p.b), 3);
      expect(move.shapeTex.startsWith('-')).toBe(other < 0);
    }
  });
});
