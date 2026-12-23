import { describe, expect, test } from 'bun:test';
import { SCENES, STRIPS, levelOfWall, nextLevel, strips, wallPower } from './math';

const areaOf = (list: ReturnType<typeof strips>) => list.reduce((sum, s) => sum + Math.log(s.to / s.from), 0);

describe('pouring area under 1/t', () => {
  test('the strips hold exactly the poured area, on both sides of 1', () => {
    for (const [base, n] of [[Math.E, 2], [Math.E, 1.3], [Math.E, -2], [Math.E, -0.4], [2, 2.5]]) {
      const list = strips(base, n);
      expect(areaOf(list)).toBeCloseTo(Math.abs(n) * Math.log(base), 10);
      expect(Math.min(...list.map((s) => s.from))).toBeCloseTo(Math.min(1, base ** n), 10);
    }
    expect(strips(2, 0)).toEqual([]);
  });

  test('a strip of the next tile is base times as wide and has the same area', () => {
    const list = strips(Math.E, 2);
    expect(list.length).toBe(2 * STRIPS);
    const [first, second] = [list[1], list[1 + STRIPS]];
    expect(second.to - second.from).toBeCloseTo(Math.E * (first.to - first.from), 10);
    expect(Math.log(second.to / second.from)).toBeCloseTo(Math.log(first.to / first.from), 10);
  });

  test('the button stops on whole steps and does not leave the range', () => {
    expect(nextLevel(SCENES.one, 0.4)).toBe(1);
    expect(nextLevel(SCENES.one, 1)).toBe(2);
    expect(nextLevel(SCENES.left, -1)).toBe(-2);
    expect(nextLevel(SCENES.two, 2)).toBe(2.5);
    expect(nextLevel(SCENES.little, Math.LN2)).toBeCloseTo(Math.LN2 + 0.1, 10);
    expect(nextLevel(SCENES.little, 1.95)).toBe(1.95);
    expect(nextLevel(SCENES.one, 2)).toBe(2);
  });

  test('a dragged wall catches on tiles and never leaves the range', () => {
    expect(levelOfWall(SCENES.one, 2.75, 0.1)).toBe(1);
    expect(levelOfWall(SCENES.little, 4.01, 0)).toBeCloseTo(Math.log(4), 10);
    expect(levelOfWall(SCENES.left, -3, 0.01)).toBe(-2.1);
    expect(levelOfWall(SCENES.left, 2, 0.01)).toBe(0);
  });

  test('the shown power gives the shown wall, wherever the wall is dragged', () => {
    expect(wallPower(Math.E, Math.log(3))).toEqual({ power: '1.099', wall: '3.00' });
    expect(wallPower(2, 2.5)).toEqual({ power: '2.5', wall: '5.657' });
    expect(wallPower(Math.E, -Math.LN2)).toEqual({ power: '-0.693', wall: '0.500' });
    for (const scene of Object.values(SCENES)) {
      for (let t = 0.01; t < scene.x; t += 0.01) {
        const { power, wall } = wallPower(scene.base, levelOfWall(scene, t, 0));
        expect((scene.base ** Number(power)).toFixed(wall.split('.')[1].length)).toBe(wall);
      }
    }
  });
});
