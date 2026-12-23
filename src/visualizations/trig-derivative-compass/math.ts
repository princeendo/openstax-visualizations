const QUARTER = Math.PI / 2;

/** sin θ and its first three slopes. The n-th one is the height of a spoke n quarter turns ahead of P. */
export const WAVES = ['sin θ', 'cos θ', '−sin θ', '−cos θ'];

export const wrapOrder = (order: number) => order % WAVES.length;
export const spokeAngle = (theta: number, order: number) => theta + order * QUARTER;
export const height = (theta: number, order: number) => Math.sin(spokeAngle(theta, order));

/**
 * A step along the rim from angle phi, enlarged by 1/step so that its rim length is 1.
 * Returns the offset from its start at fraction u of the way. A step of 0 gives the limit, the unit tangent.
 * The y offset at u = 1 is the difference quotient of the height.
 */
export function enlargedStep(phi: number, step: number, u = 1): { x: number; y: number } {
  const chord = step === 0 ? u : (2 * Math.sin((step * u) / 2)) / step;
  const heading = phi + (step * u) / 2 + QUARTER;
  return { x: chord * Math.cos(heading), y: chord * Math.sin(heading) };
}

export const slope = (theta: number, order: number, step: number) => enlargedStep(spokeAngle(theta, order), step).y;
