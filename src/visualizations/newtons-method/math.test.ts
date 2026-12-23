import { describe, expect, test } from 'bun:test';
import { CUBIC, MAX_STEPS, SQUARE, ending, endings, gapAtRoot, guesses, lens, nextGuess, zoomBetween } from './math';

describe('newtons-method math', () => {
  test('on x² − 2 the gap is the miss squared, and gap ÷ slope is the next miss', () => {
    const root = Math.SQRT2;
    for (const x of guesses(SQUARE, 2.6, 3)) {
      const gap = gapAtRoot(SQUARE, x, root);
      expect(gap).toBeCloseTo((x - root) ** 2, 12);
      expect(nextGuess(SQUARE, x)! - root).toBeCloseTo(gap / SQUARE.df(x), 12);
    }
    expect(guesses(SQUARE, 2.6, 3)[3] - root).toBeCloseTo(0.000164, 6);
  });

  test('the farther start reaches the cubic root and the nearer one does not', () => {
    const [root] = CUBIC.roots;
    expect(CUBIC.f(root)).toBeCloseTo(0, 12);
    expect(Math.abs(guesses(CUBIC, -2.5, 3)[3] - root)).toBeLessThan(0.001);
    expect(ending(0.5)).toEqual({ kind: 'root', steps: 7 });
    expect(ending(0).kind).toBe('cycle');
    expect(guesses(CUBIC, 0, 4)).toEqual([0, 1, 0, 1, 0]);
  });

  test('the edge of the safe part settles before the exhibit stops', () => {
    const path = guesses(CUBIC, -0.83, MAX_STEPS);
    expect(path.some((x) => Math.abs(x - CUBIC.roots[0]) < 1e-6)).toBe(true);
  });

  test('a level tangent has no next guess', () => {
    expect(nextGuess(SQUARE, 0)).toBeNull();
    expect(guesses(CUBIC, Math.sqrt(2 / 3), 5)).toHaveLength(1);
    for (const flat of CUBIC.flat) expect(ending(flat).kind).toBe('level');
  });

  test('a path long enough for rounding to change its ending is not given one', () => {
    for (const start of [1.61, 1.04, 0.14, 1.6]) expect(ending(start).kind).toBe('long');
  });

  test('the pieces cover the range; the first one reaches the root and the ones at 0 and 1 cycle', () => {
    const pieces = endings();
    const at = (x: number) => pieces.find((p) => p.from <= x && x < p.to)!;
    expect(pieces[0].kind).toBe('root');
    expect(pieces[0].to).toBeCloseTo(-0.82, 1);
    expect(at(0).kind).toBe('cycle');
    expect(at(1).kind).toBe('cycle');
    expect(pieces[pieces.length - 1].to).toBeCloseTo(CUBIC.range[1], 9);
  });

  test('the zoom starts and ends on its two frames, and the lens keeps the shape of the frame', () => {
    const near = lens(SQUARE, 1.4359, Math.SQRT2);
    const { home } = SQUARE;
    expect(zoomBetween(home, near, 0)).toEqual(home);
    expect(zoomBetween(home, near, 1).xMin).toBeCloseTo(near.xMin, 9);
    expect((near.yMax - near.yMin) / (near.xMax - near.xMin)).toBeCloseTo((home.yMax - home.yMin) / (home.xMax - home.xMin), 9);
    expect(lens(SQUARE, 2.6, Math.SQRT2)).toBe(home);
  });
});
