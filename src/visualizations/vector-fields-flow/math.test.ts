import { describe, expect, test } from 'bun:test';
import {
  VECTOR_FIELD_BOUNDS,
  advanceTracers,
  buildFieldArrowGrid,
  buildPresetHintCurves,
  createSeedTracers,
  evalDivergenceAndCurl,
  evalVectorField,
  isInsideFieldBounds,
  stepTracerRK4,
} from './math';

describe('vector-fields-flow math', () => {
  test('evaluates all five canonical OpenStax §6.1 vector fields accurately', () => {
    expect(evalVectorField('source', 2, -1)).toEqual({ x: 2, y: -1 });
    expect(evalVectorField('vortex', 2, -1)).toEqual({ x: 1, y: 2 });
    expect(evalVectorField('saddle', 2, -1)).toEqual({ x: 2, y: 1 });
    const swirl = evalVectorField('swirl', 1, 2);
    expect(swirl.x).toBeCloseTo(-2.4, 8);
    expect(swirl.y).toBeCloseTo(0.2, 8);
    const shear = evalVectorField('shear', Math.PI / 2, 1.5);
    expect(shear.x).toBeCloseTo(1.5, 8);
    expect(shear.y).toBeCloseTo(0.25, 8);
  });

  test('computes analytical divergence and scalar curl for each preset', () => {
    expect(evalDivergenceAndCurl('source', 1, 1)).toEqual({ div: 2, curl: 0 });
    expect(evalDivergenceAndCurl('vortex', 1, 1)).toEqual({ div: 0, curl: 2 });
    expect(evalDivergenceAndCurl('saddle', 1, 1)).toEqual({ div: 0, curl: 0 });
    expect(evalDivergenceAndCurl('swirl', 1, 1)).toEqual({ div: -0.8, curl: 2 });
    const shearDC = evalDivergenceAndCurl('shear', 0, 2);
    expect(shearDC.div).toBe(0);
    expect(shearDC.curl).toBeCloseTo(-0.75, 8);
  });

  test('RK4 preserves radius on pure rotation vortex and contracts radius on swirling sink', () => {
    let vx = 2.0;
    let vy = 0.0;
    const r0 = Math.hypot(vx, vy);
    for (let i = 0; i < 100; i += 1) {
      const next = stepTracerRK4('vortex', vx, vy, 0.03);
      vx = next.x;
      vy = next.y;
    }
    expect(Math.hypot(vx, vy)).toBeCloseTo(r0, 5);

    let sx = 2.0;
    let sy = 0.0;
    for (let i = 0; i < 60; i += 1) {
      const next = stepTracerRK4('swirl', sx, sy, 0.03);
      sx = next.x;
      sy = next.y;
    }
    expect(Math.hypot(sx, sy)).toBeLessThan(r0 * 0.6);
  });

  test('RK4 saddle stretches x while compressing y and preserves xy invariant', () => {
    let x = 0.8;
    let y = 2.0;
    const xy0 = x * y;
    for (let i = 0; i < 20; i += 1) {
      const next = stepTracerRK4('saddle', x, y, 0.025);
      x = next.x;
      y = next.y;
    }
    expect(x).toBeGreaterThan(0.8);
    expect(y).toBeLessThan(2.0);
    expect(x * y).toBeCloseTo(xy0, 5);
  });

  test('buildFieldArrowGrid builds 13x11 non-zero arrows and skips exact fixed points', () => {
    const arrows = buildFieldArrowGrid('source', 13, 11, 1, VECTOR_FIELD_BOUNDS);
    // (0, 0) is the center cell of 13x11 symmetric bounds so 143 - 1 = 142 arrows
    expect(arrows.length).toBe(142);
    for (const arrow of arrows) {
      expect(arrow.mag).toBeGreaterThan(0);
      expect(Number.isFinite(arrow.endX)).toBe(true);
      expect(Number.isFinite(arrow.endY)).toBe(true);
    }
  });

  test('createSeedTracers creates 6 tracers and advanceTracers respawns out-of-bounds particles', () => {
    const seeds = createSeedTracers('source');
    expect(seeds.length).toBe(6);
    const outParticle = {
      id: 99,
      x: 3.49,
      y: 0.1,
      seedX: 0.5,
      seedY: 0.1,
      trail: [{ x: 3.49, y: 0.1 }],
      isUser: true,
      stepsAlive: 12,
    };
    const advanced = advanceTracers([outParticle], 'source', 0.05);
    expect(advanced[0].x).toBeCloseTo(0.5, 8);
    expect(advanced[0].y).toBeCloseTo(0.1, 8);
    expect(advanced[0].stepsAlive).toBe(0);
    expect(isInsideFieldBounds(0, 0)).toBe(true);
    expect(isInsideFieldBounds(4, 0)).toBe(false);
  });

  test('buildPresetHintCurves generates non-empty hints for every preset', () => {
    for (const id of ['source', 'vortex', 'saddle', 'swirl', 'shear'] as const) {
      const hints = buildPresetHintCurves(id, VECTOR_FIELD_BOUNDS);
      const count = hints.polylines.length + hints.segments.length;
      expect(count).toBeGreaterThan(0);
    }
  });
});

import { timedTrail } from './math';
test('vortex equal clock marks have equal angles and radii scale travel', () => {
  const a = timedTrail('vortex', { x: 1, y: 0 }, 128),
    b = timedTrail('vortex', { x: 2, y: 0 }, 128);
  expect(a.marks.length).toBe(17);
  expect(b.distance / a.distance).toBeCloseTo(2, 10);
  a.marks.forEach((p, i) => {
    expect(p.x).toBeCloseTo(Math.cos((i * Math.PI) / 8), 5);
    expect(p.y).toBeCloseTo(Math.sin((i * Math.PI) / 8), 5);
  });
  expect(timedTrail('source', { x: 1, y: 0 }, 128).exited).toBe(true);
  expect(timedTrail('vortex', { x: 0, y: 0 }, 128).distance).toBe(0);
});
