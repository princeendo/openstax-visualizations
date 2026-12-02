import { describe, expect, test } from 'bun:test';
import {
  TRIG_SUB_PRESETS,
  evaluateTrigSub,
  evaluateTrigSubIntegrand,
  xFromTheta,
} from './math';

function simpsonIntegrate(fn: (t: number) => number, a: number, b: number, n = 600): number {
  const evenN = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / evenN;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < evenN; i += 1) {
    sum += (i % 2 === 0 ? 2 : 4) * fn(a + i * h);
  }
  return (h / 3) * sum;
}

describe('trig-substitution math', () => {
  test('Pythagorean identity adj^2 + opp^2 = hyp^2 holds for every preset across domain', () => {
    const samples: Record<string, number[]> = {
      'sqrt-a2-minus-x2': [-1.8, -0.7, 0, 1.0, 1.9],
      'inv-sqrt-a2-plus-x2': [-3.2, -1.1, 0, 2.0, 3.4],
      'inv-sqrt-x2-minus-a2': [2.1, 2.6, 3.3, 4.0, 4.9],
    };

    for (const preset of TRIG_SUB_PRESETS) {
      for (const x of samples[preset.id]) {
        const res = evaluateTrigSub(preset.id, x);
        expect(res.adj * res.adj + res.opp * res.opp).toBeCloseTo(res.hyp * res.hyp, 9);
      }
    }
  });

  test('closed-form integrals match numerical integration (and improper integral at t=2)', () => {
    for (const x of [-1.4, -0.5, 0.8, 1.6]) {
      const res = evaluateTrigSub('sqrt-a2-minus-x2', x);
      const num = simpsonIntegrate(
        (t) => evaluateTrigSubIntegrand('sqrt-a2-minus-x2', t) ?? 0,
        0,
        x,
      );
      expect(Math.abs(res.integral - num)).toBeLessThan(1e-6);
    }

    for (const x of [-3.0, -1.2, 1.5, 3.1]) {
      const res = evaluateTrigSub('inv-sqrt-a2-plus-x2', x);
      const num = simpsonIntegrate(
        (t) => evaluateTrigSubIntegrand('inv-sqrt-a2-plus-x2', t) ?? 0,
        0,
        x,
      );
      expect(Math.abs(res.integral - num)).toBeLessThan(1e-7);
    }

    // For 1/(t*sqrt(t^2-4)), integrate from 2.2 to x and compare difference F(x) - F(2.2)
    const base = evaluateTrigSub('inv-sqrt-x2-minus-a2', 2.2);
    for (const x of [2.8, 3.5, 4.4]) {
      const res = evaluateTrigSub('inv-sqrt-x2-minus-a2', x);
      const num = simpsonIntegrate(
        (t) => evaluateTrigSubIntegrand('inv-sqrt-x2-minus-a2', t) ?? 0,
        2.2,
        x,
      );
      expect(Math.abs(res.integral - base.integral - num)).toBeLessThan(1e-6);
    }
  });

  test('classic special angles produce exact reference triangles', () => {
    // x = 2 sin(pi/6) = 1
    const sinRes = evaluateTrigSub('sqrt-a2-minus-x2', 1.0);
    expect(sinRes.theta).toBeCloseTo(Math.PI / 6, 10);
    expect(sinRes.adj).toBeCloseTo(Math.sqrt(3), 10);
    expect(sinRes.opp).toBeCloseTo(1, 10);
    expect(sinRes.hyp).toBeCloseTo(2, 10);

    // x = 2 tan(pi/4) = 2
    const tanRes = evaluateTrigSub('inv-sqrt-a2-plus-x2', 2.0);
    expect(tanRes.theta).toBeCloseTo(Math.PI / 4, 10);
    expect(tanRes.hyp).toBeCloseTo(2 * Math.SQRT2, 10);

    // x = 2 sec(pi/3) = 4
    const secRes = evaluateTrigSub('inv-sqrt-x2-minus-a2', 4.0);
    expect(secRes.theta).toBeCloseTo(Math.PI / 3, 10);
    expect(secRes.opp).toBeCloseTo(2 * Math.sqrt(3), 10);
    expect(secRes.integral).toBeCloseTo(Math.PI / 6, 10);
  });

  test('xFromTheta inverts theta back to x cleanly', () => {
    for (const preset of TRIG_SUB_PRESETS) {
      const res = evaluateTrigSub(preset.id, preset.defaultX);
      expect(xFromTheta(preset.id, res.theta)).toBeCloseTo(res.x, 8);
    }
  });
});
