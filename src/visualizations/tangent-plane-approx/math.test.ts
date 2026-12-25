import { describe, expect, test } from 'bun:test';
import {
  TANGENT_PLANE_PRESETS,
  buildLocalSurfaceAndPlaneQuads,
  directionPair,
  clampTangentPlaneInputs,
  evaluateTangentPlane,
  worldToZoomedLocal,
} from './math';

describe('tangent-plane-approx math', () => {
  test('analytical partial derivatives match central differences across all presets', () => {
    const h = 1e-5;
    for (const preset of TANGENT_PLANE_PRESETS) {
      for (const [x, y] of [
        [0.4, -0.3],
        [-0.8, 0.7],
        [0.9, 0.5],
      ]) {
        const numFx = (preset.fn(x + h, y) - preset.fn(x - h, y)) / (2 * h);
        const numFy = (preset.fn(x, y + h) - preset.fn(x, y - h)) / (2 * h);
        expect(preset.fx(x, y)).toBeCloseTo(numFx, 5);
        expect(preset.fy(x, y)).toBeCloseTo(numFy, 5);
      }
    }
  });

  test('quadratic surface error matches exact second-order remainder and scales as O(r^2)', () => {
    const full = evaluateTangentPlane('elliptic-hill', 0.8, 0.6, 0.6, 0.4);
    expect(full.z0).toBeCloseTo(2.4 - 0.35 * 0.64 - 0.25 * 0.36, 10);
    expect(full.dz).toBeCloseTo(-0.56 * 0.6 - 0.3 * 0.4, 10);
    expect(full.error).toBeCloseTo(0.35 * 0.36 + 0.25 * 0.16, 10);

    const halved = evaluateTangentPlane('elliptic-hill', 0.8, 0.6, 0.3, 0.2);
    expect(full.error / halved.error).toBeCloseTo(4, 8);
  });

  test('moving orthogonal to grad f gives dz = 0 while true deltaZ reflects curvature', () => {
    // Saddle sheet: f(x,y) = 0.45(x^2 - y^2) at (1.0, 0.5) => fx = 0.9, fy = -0.45.
    // Step (0.3, 0.6) satisfies 0.9*0.3 - 0.45*0.6 = 0.
    const ev = evaluateTangentPlane('saddle-sheet', 1.0, 0.5, 0.3, 0.6);
    expect(ev.dz).toBeCloseTo(0, 10);
    expect(Math.abs(ev.deltaZ)).toBeGreaterThan(0.05);
    expect(ev.error).toBeCloseTo(Math.abs(ev.deltaZ), 10);
  });

  test('zoomed local coordinates preserve tangent plane slope while flattening surface curvature', () => {
    const base = { x: 0.4, y: 0.3, z: 1.0 };
    const p1 = worldToZoomedLocal({ x: 0.5, y: 0.4, z: 1.2 }, base, 1);
    const p4 = worldToZoomedLocal({ x: 0.5, y: 0.4, z: 1.2 }, base, 4);
    expect(p4.x).toBeCloseTo(p1.x * 4, 10);
    expect(p4.y).toBeCloseTo(p1.y * 4, 10);
    expect(p4.z).toBeCloseTo(p1.z * 4, 10);

    // At fixed local screen displacement (u, v) = (1, 1), zoomed deviation |w_surface - w_plane| shrinks as 1/zoom
    const preset = TANGENT_PLANE_PRESETS[2]; // sine-wave
    const x0 = 0.4;
    const y0 = 0.3;
    const z0 = preset.fn(x0, y0);
    const fx0 = preset.fx(x0, y0);
    const fy0 = preset.fy(x0, y0);

    const devAt1 = Math.abs((preset.fn(x0 + 1 / 1, y0 + 1 / 1) - z0) * 1 - (fx0 * 1 + fy0 * 1));
    const devAt4 = Math.abs((preset.fn(x0 + 1 / 4, y0 + 1 / 4) - z0) * 4 - (fx0 * 1 + fy0 * 1));
    expect(devAt4).toBeLessThan(devAt1 * 0.35);
  });

  test('clamping keeps inputs within valid bounds and quad builder returns depth-sorted quads', () => {
    const clamped = clampTangentPlaneInputs(5, -5, 2, -2, 10);
    expect(clamped.x0).toBe(1.4);
    expect(clamped.y0).toBe(-1.4);
    expect(clamped.dx).toBe(0.9);
    expect(clamped.dy).toBe(-0.9);
    expect(clamped.zoom).toBe(4);

    const quads = buildLocalSurfaceAndPlaneQuads('elliptic-hill', 0.8, 0.6, 1.5, {
      yaw: 0.65,
      pitch: 0.45,
      scale: 78,
      cx: 400,
      cy: 275,
    });
    expect(quads.length).toBeGreaterThan(200);
    expect(quads.some((q) => q.kind === 'surface')).toBe(true);
    expect(quads.some((q) => q.kind === 'plane')).toBe(true);
    for (let i = 1; i < quads.length; i += 1) {
      expect(quads[i].depth).toBeGreaterThanOrEqual(quads[i - 1].depth);
    }
  });
});

test('equal saddle steps can have quadratic error or no error at all', () => {
  for (const angle of [45, 135, 225, 315]) {
    const [axis, diagonal] = directionPair('saddle-sheet', 0.7, -0.5, 0.8, angle);
    expect(axis.full.stepLength).toBeCloseTo(diagonal.full.stepLength, 12);
    expect(axis.full.error).toBeCloseTo(0.45 * 0.8 ** 2, 12);
    expect(axis.full.error).toBeCloseTo(4 * axis.half.error, 12);
    expect(diagonal.full.error).toBeCloseTo(0, 12);
    expect(diagonal.half.error).toBeCloseTo(0, 12);
  }
});
test('sine at the origin has leading cubic error in the x direction', () => {
  const [axis] = directionPair('sine-wave', 0, 0, 0.1, 45);
  expect(axis.full.error / axis.half.error).toBeCloseTo(8, 2);
});
