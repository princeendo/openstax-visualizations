import { describe, expect, test } from 'bun:test';
import { BOXES, DX_MAX, DX_MIN, areaAt, areaRate, growBox } from './math';

const cases = Object.values(BOXES).flatMap((box) => [box.xMin, box.start, box.xMax].map((x) => ({ box, x })));
const sum = ({ areas }: ReturnType<typeof growBox>) => areas.top + areas.side + areas.corner;

describe('growing box', () => {
  test('the three pieces add up to the change in area, at every enlargement', () => {
    for (const { box, x } of cases) {
      for (const dx of [DX_MIN, 0.3, DX_MAX]) {
        const change = areaAt(box, x + dx) - areaAt(box, x);
        expect(sum(growBox(box, x, dx, 0))).toBeCloseTo(change, 10);
        expect(sum(growBox(box, x, dx, 0.5))).toBeCloseTo(change / Math.sqrt(dx), 10);
        expect(sum(growBox(box, x, dx, 1))).toBeCloseTo(change / dx, 10);
      }
    }
  });

  test('after dividing, the strips go to the derivative and the corner goes to 0', () => {
    for (const { box, x } of cases) {
      const grown = growBox(box, x, 1e-6, 1);
      expect(grown.areas.corner).toBeCloseTo(0, 4);
      expect(grown.areas.top + grown.areas.side).toBeCloseTo(areaRate(box, x), 4);
    }
  });

  test('the rate of x² is 2x + Δx, and the reciprocal box never changes area', () => {
    expect(sum(growBox(BOXES.square, 1, 0.5, 1))).toBeCloseTo(2.5, 10);
    expect(sum(growBox(BOXES.reciprocal, 1.25, 0.5, 1))).toBeCloseTo(0, 10);
  });

  test('every picture fits, and a removed strip is never wider than the box', () => {
    for (const { box, x } of cases) {
      for (const dx of [DX_MIN, DX_MAX]) {
        const { u, v, side, top, areas } = growBox(box, x, dx, 1);
        expect(u + side).toBeLessThanOrEqual(box.max.u + 1e-9);
        expect(u + side).toBeGreaterThanOrEqual(0);
        expect(v + top).toBeLessThanOrEqual(box.max.v + 1e-9);
        expect(u * v + Math.max(areas.top, areas.top + areas.side + areas.corner)).toBeLessThanOrEqual(box.max.area);
      }
    }
  });
});
