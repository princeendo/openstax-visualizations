import { describe, expect, test } from 'bun:test';
import {
  DX_MAX,
  DX_MIN,
  PRODUCT_PRESETS,
  evaluateFactors,
  evaluateProductGeometry,
  fitDeltaXFromCorner,
} from './math';

describe('product-rule-geometry math', () => {
  test('factors remain strictly positive across domain and derivatives match finite differences', () => {
    const h = 1e-6;
    for (const preset of PRODUCT_PRESETS) {
      for (const x of [0, 0.5, 1.1, 1.57, 2.2, 3.4]) {
        const f = evaluateFactors(preset.id, x);
        expect(f.u).toBeGreaterThan(0);
        expect(f.v).toBeGreaterThan(0);

        const fPlus = evaluateFactors(preset.id, x + h);
        const fMinus = evaluateFactors(preset.id, x - h);
        expect(f.duDx).toBeCloseTo((fPlus.u - fMinus.u) / (2 * h), 5);
        expect(f.dvDx).toBeCloseTo((fPlus.v - fMinus.v) / (2 * h), 5);
      }
    }
  });

  test('geometric area decomposition exactly sums to Δ(u·v)', () => {
    for (const preset of PRODUCT_PRESETS) {
      for (const x of [0.2, 1.0, 1.8]) {
        for (const dx of [0.05, 0.4, 1.1]) {
          const g = evaluateProductGeometry(preset.id, x, dx);
          const sumStrips = g.rightStripArea + g.topStripArea + g.cornerArea;
          expect(g.totalDeltaArea).toBeCloseTo(sumStrips, 10);
          expect(g.totalRate).toBeCloseTo(g.vDuDx + g.uDvDx + g.cornerRate, 10);
        }
      }
    }
  });

  test('corner term (Δu·Δv)/Δx vanishes as Δx → 0 while total rate converges to u·v′ + v·u′', () => {
    const x = 0.9;
    const coarse = evaluateProductGeometry('linear', x, 1.0);
    const fine = evaluateProductGeometry('linear', x, 1e-4);

    expect(Math.abs(fine.cornerRate)).toBeLessThan(Math.abs(coarse.cornerRate));
    expect(Math.abs(fine.cornerRate)).toBeLessThan(1e-3);
    expect(fine.totalRate).toBeCloseTo(fine.exactDerivative, 3);
    // Naive u'v' trap does not equal (uv)'
    expect(Math.abs(fine.naiveExactTrap - fine.exactDerivative)).toBeGreaterThan(1.0);
  });

  test('one-flat preset has zero right strip and zero corner term', () => {
    const g = evaluateProductGeometry('one-flat', 1.0, 0.8);
    expect(g.du).toBeCloseTo(0, 10);
    expect(g.rightStripArea).toBeCloseTo(0, 10);
    expect(g.cornerArea).toBeCloseTo(0, 10);
    expect(g.totalRate).toBeCloseTo(g.u * g.dvDxExact, 8);
  });

  test('fitDeltaXFromCorner recovers Δx accurately from exact corner coordinates', () => {
    const x = 0.6;
    const trueDx = 0.73;
    const corner = evaluateFactors('linear', x + trueDx);
    const recovered = fitDeltaXFromCorner('linear', x, corner.u, corner.v);
    expect(recovered).toBeCloseTo(trueDx, 3);

    const flatCorner = evaluateFactors('one-flat', x + 0.55);
    const recoveredFlat = fitDeltaXFromCorner('one-flat', x, flatCorner.u, flatCorner.v);
    expect(recoveredFlat).toBeCloseTo(0.55, 3);

    // Clamps cleanly within [DX_MIN, DX_MAX]
    expect(fitDeltaXFromCorner('linear', x, 100, 100)).toBeCloseTo(DX_MAX, 3);
    expect(fitDeltaXFromCorner('linear', x, 0, 0)).toBeCloseTo(DX_MIN, 3);
  });
});
