import { expect, test } from 'bun:test';
import { fitOrbit } from './fitOrbit';
import { project3D } from './projection3d';

test('orbit framing keeps both normal directions visible without moving on a swap', () => {
  const points = [
    { x: 0, y: 0, z: 0 },
    { x: 3, y: 3, z: 1 },
    { x: 0, y: 0, z: 18 },
    { x: 0, y: 0, z: -18 },
  ];
  for (const pitch of [0, 0.65, Math.PI / 2]) {
    const camera = fitOrbit(points, -1, pitch, 320, 255);
    expect(fitOrbit([...points].reverse(), -1, pitch, 320, 255)).toEqual(camera);
    for (const point of points) {
      const { x, y } = project3D(point, camera);
      expect(x).toBeGreaterThanOrEqual(23.999);
      expect(x).toBeLessThanOrEqual(296.001);
      expect(y).toBeGreaterThanOrEqual(23.999);
      expect(y).toBeLessThanOrEqual(231.001);
    }
  }
});
