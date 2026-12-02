import { describe, expect, test } from 'bun:test';
import {
  IBP_PRESETS,
  evaluateIbp,
  evaluateUV,
  projectPointToT,
  samplePhaseCurve,
} from './math';

function simpsonIntegrate(fn: (t: number) => number, a: number, b: number, n = 400): number {
  const evenN = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / evenN;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < evenN; i += 1) {
    const coeff = i % 2 === 0 ? 2 : 4;
    sum += coeff * fn(a + i * h);
  }
  return (h / 3) * sum;
}

describe('integration-by-parts math', () => {
  test('all presets satisfy exact uv rectangle tiling identity against numerical integration', () => {
    for (const preset of IBP_PRESETS) {
      const a = preset.defaultA + 0.15;
      const b = preset.defaultB;
      const res = evaluateIbp(preset.id, a, b);

      const numUdv = simpsonIntegrate(
        (t) => {
          const p = evaluateUV(preset.id, t);
          return p.u * p.dv;
        },
        res.a,
        res.b,
      );
      const numVdu = simpsonIntegrate(
        (t) => {
          const p = evaluateUV(preset.id, t);
          return p.v * p.du;
        },
        res.a,
        res.b,
      );

      expect(Math.abs(res.intUdv - numUdv)).toBeLessThan(1e-6);
      expect(Math.abs(res.intVdu - numVdu)).toBeLessThan(1e-6);
      expect(Math.abs(res.intUdv + res.intVdu - res.rectDelta)).toBeLessThan(1e-10);
      expect(Math.abs(res.tileBalanceResidual)).toBeLessThan(1e-10);
    }
  });

  test('all presets are strictly positive and monotonically increasing on their domains', () => {
    for (const preset of IBP_PRESETS) {
      const pts = samplePhaseCurve(preset.id, preset.tMin, preset.tMax, 80);
      for (let i = 0; i < pts.length; i += 1) {
        expect(pts[i].u).toBeGreaterThanOrEqual(0);
        expect(pts[i].v).toBeGreaterThanOrEqual(0);
        expect(pts[i].du).toBeGreaterThan(0);
        expect(pts[i].dv).toBeGreaterThan(0);
        if (i > 0) {
          expect(pts[i].u).toBeGreaterThan(pts[i - 1].u);
          expect(pts[i].v).toBeGreaterThan(pts[i - 1].v);
        }
      }
    }
  });

  test('ln(t) geometric decomposition gives exact b ln(b) - b + 1 from a = 1', () => {
    const b = 3.5;
    const res = evaluateIbp('ln-t', 1, b);
    expect(res.innerRect).toBeCloseTo(0, 10);
    expect(res.intVdu).toBeCloseTo(b - 1, 10);
    expect(res.intUdv).toBeCloseTo(b * Math.log(b) - b + 1, 10);
    expect(res.outerRect).toBeCloseTo(b * Math.log(b), 10);
  });

  test('symmetric diagonal preset equalizes both complementary tiles for any [a, b]', () => {
    const res = evaluateIbp('diagonal', 0.4, 2.5);
    expect(res.intUdv).toBeCloseTo(res.intVdu, 10);
    expect(res.intUdv).toBeCloseTo(0.5 * (2.5 * 2.5 - 0.4 * 0.4), 10);
  });

  test('projectPointToT recovers parameter t accurately from points on the curve', () => {
    const targetT = 2.4;
    const pt = evaluateUV('ln-t', targetT);
    const recovered = projectPointToT('ln-t', pt.v, pt.u, 1.1, 4.5);
    expect(recovered).toBeCloseTo(targetT, 3);
  });
});
