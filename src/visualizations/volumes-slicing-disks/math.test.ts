import { describe, expect, test } from 'bun:test';
import {
  SOLIDS,
  LENGTH,
  faceArea,
  faceLoops,
  slabIndex,
  slabMiddle,
  slabSum,
  smoothVolume,
  type Point,
  type Shape,
  type SolidId,
} from './math';

const FULL: Shape = { turn: 1, round: 1 };
const ids = Object.keys(SOLIDS) as SolidId[];

const enclosed = (loops: Point[][]) =>
  loops.reduce(
    (sum, loop) =>
      sum + loop.reduce((s, [y, z], i) => s + (y * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * z) / 2, 0),
    0,
  );

describe('volumes-slicing-disks math', () => {
  test('the volumes named in the text', () => {
    expect(smoothVolume('root', 4, FULL)).toBeCloseTo(8 * Math.PI, 9);
    expect(smoothVolume('hollow', 4, FULL)).toBeCloseTo((8 * Math.PI) / 3, 9);
    expect(smoothVolume('ball', 2, FULL)).toBeCloseTo((32 * Math.PI) / 3, 9);
    expect(smoothVolume('ball', 2, { turn: 1, round: 0 })).toBeCloseTo(128 / 3, 9);
    expect(faceArea('hollow', 1, FULL).net).toBeCloseTo((3 * Math.PI) / 4, 9);
  });

  test('many thin slabs approach the smooth volume, for a part of the solid and a part of the shape too', () => {
    for (const id of ids) {
      for (const shape of [FULL, { turn: 0.4, round: 0.5 }]) {
        const { a } = SOLIDS[id];
        expect(slabSum(id, 2000, 1500, shape)).toBeCloseTo(smoothVolume(id, a + 0.75 * LENGTH, shape), 4);
      }
    }
  });

  test('the drawn face encloses the area on the graph', () => {
    for (const id of ids) {
      for (const shape of [FULL, { turn: 0.6, round: 0.5 }, { turn: 0, round: 0 }]) {
        expect(Math.abs(enclosed(faceLoops(id, 1.3, shape)) - faceArea(id, 1.3, shape).net)).toBeLessThan(0.06);
      }
    }
  });

  test('x = 1 is the middle of a slab for every count that the slider offers', () => {
    for (const id of ids) for (let n = 6; n <= 38; n += 4) expect(slabMiddle(id, n, slabIndex(id, n, 1))).toBeCloseTo(1, 9);
    expect(slabIndex('root', 10, 4)).toBe(9);
  });
});
