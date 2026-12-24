import { expect, test } from 'bun:test';
import { models, xForY, yForX } from './math';

for (const m of models) {
  test(m.equation + ' equal areas invert each other and yield the prescribed slope', () => {
    for (const y of [1, 1.5, 2, 3, 4]) {
      const x = xForY(m, y);
      expect(yForX(m, x)).toBeCloseTo(y, 10);
      const h = 1e-5;
      const slope = (yForX(m, x + h) - yForX(m, x - h)) / (2 * h);
      expect(slope).toBeCloseTo((m.f === 'x' ? x : 1) * (m.reciprocal === '1/y' ? y : y * y), 6);
    }
  });
}
test('successive doublings require equal widths, halved widths or equal triangular areas', () => {
  const [linear, square, variable] = models;
  expect(xForY(linear, 4)).toBeCloseTo(2 * xForY(linear, 2));
  expect(xForY(square, 4)).toBe(0.75);
  expect(xForY(square, Infinity)).toBe(1);
  expect(xForY(variable, 4) ** 2).toBeCloseTo(2 * xForY(variable, 2) ** 2);
});
