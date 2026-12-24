/** y' = f(x)g(y), on the increasing branch through (0, 1). */
export const models = [
  {
    equation: 'y′ = y',
    f: '1',
    reciprocal: '1/y',
    integral: String.raw`\int_0^x 1\,dt = \int_1^y \frac{du}{u}`,
    result:
      'x = ln y. Each doubling adds the same area under 1/y, so the two horizontal steps are equal.',
  },
  {
    equation: 'y′ = y²',
    f: '1',
    reciprocal: '1/y²',
    integral: String.raw`\int_0^x 1\,dt = \int_1^y \frac{du}{u^2}`,
    result:
      'x = 1 − 1/y. Each doubling adds half as much area as the last. Even all the way to infinity, the area is only 1. The solution grows without bound as x approaches 1 from below.',
  },
  {
    equation: 'y′ = xy',
    f: 'x',
    reciprocal: '1/y',
    integral: String.raw`\int_0^x t\,dt = \int_1^y \frac{du}{u}`,
    result:
      'x²/2 = ln y. The doublings still need equal areas, but the triangle grows taller. It needs less extra width for the second doubling.',
  },
] as const;

export type Model = (typeof models)[number];

export function xForY(m: Model, y: number) {
  if (m.f === 'x') return Math.sqrt(2 * Math.log(y));
  return m.reciprocal === '1/y' ? Math.log(y) : 1 - 1 / y;
}

export function yForX(m: Model, x: number) {
  if (m.f === 'x') return Math.exp((x * x) / 2);
  return m.reciprocal === '1/y' ? Math.exp(x) : 1 / (1 - x);
}
