import { describe, expect, test } from 'bun:test';
import {
  computeWorkIntegralSummary,
  evalOrientedBezier,
  evalWorkField,
  integrateWorkInterval,
} from './math';

describe('line-integrals-work math', () => {
  test('quadratic Bezier interpolates A, M, B at t = 0, 0.5, 1 and flips under reversal', () => {
    const a = { x: -2, y: -1 };
    const m = { x: 0.4, y: 1.7 };
    const b = { x: 2.2, y: 0.5 };

    const p0 = evalOrientedBezier(a, m, b, 0, false).pos;
    const pMid = evalOrientedBezier(a, m, b, 0.5, false).pos;
    const p1 = evalOrientedBezier(a, m, b, 1, false).pos;
    expect(p0.x).toBeCloseTo(a.x, 8);
    expect(p0.y).toBeCloseTo(a.y, 8);
    expect(pMid.x).toBeCloseTo(m.x, 8);
    expect(pMid.y).toBeCloseTo(m.y, 8);
    expect(p1.x).toBeCloseTo(b.x, 8);
    expect(p1.y).toBeCloseTo(b.y, 8);

    const rev0 = evalOrientedBezier(a, m, b, 0, true).pos;
    const rev1 = evalOrientedBezier(a, m, b, 1, true).pos;
    expect(rev0.x).toBeCloseTo(b.x, 8);
    expect(rev0.y).toBeCloseTo(b.y, 8);
    expect(rev1.x).toBeCloseTo(a.x, 8);
    expect(rev1.y).toBeCloseTo(a.y, 8);
  });

  test('constant wind work equals F · (B - A) and vanishes on perpendicular path', () => {
    const a = { x: -1.0, y: 1.8 };
    const b = { x: 0.0, y: -0.6 }; // B - A = <1.0, -2.4>, dot <1.2, 0.5> = 0
    const m = { x: -0.5, y: 0.6 };
    const perpSummary = computeWorkIntegralSummary('constant', a, m, b, 0.5, false);
    expect(perpSummary.totalWork).toBeCloseTo(0, 6);
    expect(perpSummary.particle.fDotT).toBeCloseTo(0, 6);

    const b2 = { x: 2.0, y: 1.0 };
    const mBent = { x: 0.2, y: -2.0 };
    const f = evalWorkField('constant', 0, 0);
    const expected = f.x * (b2.x - a.x) + f.y * (b2.y - a.y);
    const bentSummary = computeWorkIntegralSummary('constant', a, mBent, b2, 0.4, false);
    expect(bentSummary.totalWork).toBeCloseTo(expected, 6);
  });

  test('reversing orientation negates totalWork, fDotT, and swaps tailwind/headwind', () => {
    const a = { x: -2.1, y: -0.8 };
    const m = { x: 0.3, y: 1.6 };
    const b = { x: 2.0, y: 0.9 };

    const fwd = computeWorkIntegralSummary('vortex', a, m, b, 0.35, false);
    const rev = computeWorkIntegralSummary('vortex', a, m, b, 0.65, true);

    expect(rev.totalWork).toBeCloseTo(-fwd.totalWork, 6);
    expect(rev.positiveWork).toBeCloseTo(-fwd.negativeWork, 5);
    expect(rev.negativeWork).toBeCloseTo(-fwd.positiveWork, 5);
    expect(rev.particle.fDotT).toBeCloseTo(-fwd.particle.fDotT, 6);
    expect(rev.segments.length).toBe(36);
  });

  test('vortex gives positive work on counterclockwise arc and radial matches potential difference', () => {
    // Counterclockwise quarter-circle approximation of radius 2
    const a = { x: 2, y: 0 };
    const m = { x: Math.SQRT2, y: Math.SQRT2 };
    const b = { x: 0, y: 2 };
    const ccw = computeWorkIntegralSummary('vortex', a, m, b, 0.5, false);
    expect(ccw.totalWork).toBeGreaterThan(5.8);
    expect(ccw.totalWork).toBeLessThan(6.6);

    // Radial potential phi(x,y) = 0.25 (x^2 + y^2)
    const ra = { x: -1.2, y: 0.5 };
    const rm = { x: 0.7, y: -1.4 };
    const rb = { x: 2.0, y: 1.5 };
    const radial = computeWorkIntegralSummary('radial', ra, rm, rb, 1.0, false);
    const phiA = 0.25 * (ra.x * ra.x + ra.y * ra.y);
    const phiB = 0.25 * (rb.x * rb.x + rb.y * rb.y);
    expect(radial.totalWork).toBeCloseTo(phiB - phiA, 6);
    expect(radial.particle.cumulativeWork).toBeCloseTo(radial.totalWork, 6);

    const atZero = integrateWorkInterval('radial', ra, rm, rb, 0, 0, false);
    expect(atZero.work).toBe(0);
  });
});

test('density integrates against unsigned length on reversal', () => {
  const a = { x: 2, y: 0 },
    m = { x: 0, y: 2 },
    b = { x: -1, y: 0 };
  const f = computeWorkIntegralSummary('vortex', a, m, b, 0.5);
  const r = computeWorkIntegralSummary('vortex', a, m, b, 0.5, true);
  expect(f.totalMass).toBeCloseTo(r.totalMass, 10);
  expect(f.totalWork).toBeCloseTo(-r.totalWork, 10);
  expect(f.particle.cumulativeMass + r.particle.cumulativeMass).toBeCloseTo(f.totalMass, 10);
  const line = computeWorkIntegralSummary('constant', a, { x: 0.5, y: 0 }, b, 1);
  expect(line.totalMass).toBeCloseTo(3.3, 10);
  expect(line.particle.cumulativeMass).toBeCloseTo(line.totalMass, 10);
  expect(computeWorkIntegralSummary('vortex', a, a, a, 0.5).totalMass).toBe(0);
});
