import { describe, expect, test } from 'bun:test';
import {
  TAU,
  THETA_MAX,
  THETA_MIN,
  buildAngleSectorPath,
  evaluateTrig,
  formatAngleDisplay,
  sampleTrigWave,
  snapSpecialAngle,
  unwrapAngle,
} from './math';

describe('unit-circle-trig math', () => {
  test('evaluates Pythagorean identity and special angles', () => {
    const piOver4 = evaluateTrig(Math.PI / 4);
    expect(piOver4.sin).toBeCloseTo(Math.SQRT1_2, 10);
    expect(piOver4.cos).toBeCloseTo(Math.SQRT1_2, 10);
    expect(piOver4.tan).toBeCloseTo(1, 10);

    for (const theta of [-2.1, -0.7, 0, 1.05, 4.3]) {
      const ev = evaluateTrig(theta);
      expect(ev.sin * ev.sin + ev.cos * ev.cos).toBeCloseTo(1, 10);
    }
  });

  test('reports tan as null at vertical asymptotes where cos(θ) = 0', () => {
    expect(evaluateTrig(Math.PI / 2).tan).toBeNull();
    expect(evaluateTrig(-Math.PI / 2).tan).toBeNull();
    expect(evaluateTrig((3 * Math.PI) / 2).tan).toBeNull();
  });

  test('satisfies odd/even symmetry identities across quadrants', () => {
    const theta = 1.12;
    const pos = evaluateTrig(theta);
    const neg = evaluateTrig(-theta);
    expect(neg.sin).toBeCloseTo(-pos.sin, 10);
    expect(neg.cos).toBeCloseTo(pos.cos, 10);
    expect(neg.tan!).toBeCloseTo(-pos.tan!, 10);
  });

  test('unwraps continuous dragging across branch cut ±π within [-2π, 2π]', () => {
    // Crossing from just below +π to just above +π (raw atan2 jumps to -π + 0.1)
    const prev = Math.PI - 0.1;
    const raw = -Math.PI + 0.1;
    const unwrapped = unwrapAngle(prev, raw);
    expect(unwrapped).toBeCloseTo(Math.PI + 0.1, 8);

    // Clamps cleanly at THETA_MAX and THETA_MIN
    expect(unwrapAngle(TAU - 0.05, 0.2)).toBeCloseTo(THETA_MAX, 8);
    expect(unwrapAngle(-TAU + 0.05, -0.2)).toBeCloseTo(THETA_MIN, 8);
  });

  test('samples waves accurately across full range', () => {
    const sinSamples = sampleTrigWave('sin', -TAU, TAU, 100);
    expect(sinSamples.length).toBe(101);
    expect(sinSamples[0].theta).toBeCloseTo(-TAU, 8);
    expect(sinSamples[0].y).toBeCloseTo(0, 8);
    expect(sinSamples[50].theta).toBeCloseTo(0, 8);
    expect(sinSamples[50].y).toBeCloseTo(0, 8);

    const cosSamples = sampleTrigWave('cos', 0, Math.PI, 40);
    expect(cosSamples[0].y).toBeCloseTo(1, 8);
    expect(cosSamples[40].y).toBeCloseTo(-1, 8);
  });

  test('builds valid angle sector paths and snaps/formats special angles', () => {
    expect(buildAngleSectorPath(175, 230, 34, 0)).toBe('');
    expect(buildAngleSectorPath(175, 230, 34, Math.PI / 2)).toContain('A 34 34 0 0 0');
    expect(buildAngleSectorPath(175, 230, 34, -Math.PI / 3)).toContain('A 34 34 0 0 1');
    expect(buildAngleSectorPath(175, 230, 34, 1.4 * Math.PI)).toContain('M 175.00 230.00');

    expect(snapSpecialAngle(Math.PI / 4 + 0.02)).toBeCloseTo(Math.PI / 4, 10);
    expect(formatAngleDisplay(Math.PI / 2).label).toBe('π/2');
    expect(formatAngleDisplay(-Math.PI / 3).degrees).toBeCloseTo(-60, 6);
  });
});
