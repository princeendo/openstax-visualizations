import { describe, expect, test } from 'bun:test';
import {
  CHAIN_PRESETS,
  evaluateChain,
  lineToDomain,
  mapToLine,
  sampleComposedCurve,
} from './math';

describe('chain-rule-gears math', () => {
  test('chain derivative equals f\'(g(x)) * g\'(x) and matches finite-difference limit', () => {
    const cases: Array<{ id: 'sin-square' | 'double-linear-pow' | 'exp-trig'; x: number }> = [
      { id: 'sin-square', x: 1.1 },
      { id: 'sin-square', x: -1.65 },
      { id: 'double-linear-pow', x: 0.9 },
      { id: 'exp-trig', x: 1.0 },
    ];

    for (const c of cases) {
      const coarse = evaluateChain(c.id, c.x, 0.25);
      const fine = evaluateChain(c.id, c.x, 0.0005);
      expect(fine.totalDeriv).toBeCloseTo(fine.outerDeriv * fine.innerDeriv, 12);
      expect(Math.abs(fine.totalSecant - fine.totalDeriv)).toBeLessThan(0.01);
      expect(Math.abs(fine.totalSecant - fine.totalDeriv)).toBeLessThan(
        Math.abs(coarse.totalSecant - coarse.totalDeriv) + 1e-6,
      );
    }
  });

  test('zero inner derivative stalls the entire chain at x = 0 on sin(x^2)', () => {
    const res = evaluateChain('sin-square', 0, 0.05);
    expect(res.innerDeriv).toBe(0);
    expect(res.outerDeriv).toBeCloseTo(1, 10);
    expect(res.totalDeriv).toBe(0);
    expect(Math.abs(res.du)).toBeCloseTo(0.0025, 8);
    expect(Math.abs(res.totalSecant)).toBeLessThan(0.06);
  });

  test('two negative stretch factors multiply to a positive overall derivative', () => {
    // At x = -1.65 on sin(x^2), g'(-1.65) = -3.3 < 0 and cos((-1.65)^2) < 0
    const res = evaluateChain('sin-square', -1.65, 0.05);
    expect(res.innerDeriv).toBeLessThan(0);
    expect(res.outerDeriv).toBeLessThan(0);
    expect(res.totalDeriv).toBeGreaterThan(0);
    expect(res.du).toBeLessThan(0);
    expect(res.dy).toBeGreaterThan(0);
  });

  test('constant inner stretch g\'(x) = 2 holds on double-linear-pow', () => {
    const res = evaluateChain('double-linear-pow', 0.4, 0.2);
    expect(res.innerDeriv).toBe(2);
    expect(res.innerSecant).toBeCloseTo(2, 10);
    expect(res.du).toBeCloseTo(0.4, 10);
  });

  test('mapToLine and lineToDomain are exact inverses', () => {
    const domain: [number, number] = [-2.4, 2.6];
    const left = 80;
    const right = 540;
    for (const val of [-2.4, -1.1, 0, 1.35, 2.6]) {
      const sx = mapToLine(val, domain, left, right);
      expect(lineToDomain(sx, domain, left, right)).toBeCloseTo(val, 10);
    }
  });

  test('sampleComposedCurve returns finite points for all presets', () => {
    for (const preset of CHAIN_PRESETS) {
      const pts = sampleComposedCurve(preset.id, preset.xDragMin, preset.xDragMax, 40);
      expect(pts.length).toBe(41);
      for (const p of pts) {
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
      }
    }
  });
});
