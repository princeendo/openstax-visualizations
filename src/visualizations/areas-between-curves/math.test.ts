import { describe, expect, test } from 'bun:test';
import { DX, cutOf, piecesOf, stripsOf } from './math';

const areas = (...args: Parameters<typeof cutOf>) => piecesOf(cutOf(...args)).map((piece) => piece.area);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe('areas between curves', () => {
  test('the parabola and the line enclose 4.5', () => {
    expect(areas('lens', false)).toHaveLength(1);
    expect(sum(areas('lens', false))).toBeCloseTo(4.5, 10);
  });

  test('the two parts of the crossing cancel, and add to 2.11 when both count as plus', () => {
    const [left, right] = areas('cross', false);
    expect(left).toBeGreaterThan(0);
    expect(left + right).toBeCloseTo(0, 10);
    expect(left - right).toBeCloseTo(2.1125, 3);
  });

  test('upright and level cuts of one region give the same area', () => {
    const [before, after] = areas('corner', false);
    expect(before).toBeCloseTo(1.886, 3);
    expect(after).toBeCloseTo(1.448, 3);
    expect(before + after).toBeCloseTo(10 / 3, 10);
    expect(areas('corner', true)).toHaveLength(1);
    expect(sum(areas('corner', true))).toBeCloseTo(10 / 3, 10);
  });

  test('the strips fill the cut and agree with the exact area', () => {
    for (const cut of [cutOf('lens', false), cutOf('cross', false), cutOf('corner', false), cutOf('corner', true)]) {
      const strips = stripsOf(cut);
      expect(strips[0].t - DX / 2).toBeCloseTo(cut.from, 10);
      expect(strips[strips.length - 1].t + DX / 2).toBeCloseTo(cut.to, 10);
      for (const { from, to, area } of piecesOf(cut)) {
        const inside = strips.filter(({ t }) => t > from && t < to);
        expect(Math.abs(sum(inside.map(({ size }) => size * DX)) - area)).toBeLessThan(0.03);
      }
    }
  });
});
