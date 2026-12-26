import { expect, test } from 'bun:test';
import { cameraViews } from './cameraViews';
import { project3D } from './projection3d';

test('camera presets project onto xz, yz and xy with the second coordinate up', () => {
  const point = { x: 2, y: 3, z: 5 };
  for (const [name, x, y] of [['Front', 2, 5], ['Side', 3, 5], ['Top', 2, 3]] as const) {
    const p = project3D(point, { ...cameraViews[name], cx: 0, cy: 0, scale: 1, distance: Infinity });
    expect(p.x).toBeCloseTo(x, 12);
    expect(p.y).toBeCloseTo(-y, 12);
  }
});
