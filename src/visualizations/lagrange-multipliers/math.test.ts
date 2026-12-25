import { describe, expect, test } from 'bun:test';
import {
  LAGRANGE_PRESETS,
  LAGRANGE_VIEWPORT,
  TANGENCY_THRESHOLD,
  computeContourSegments,
  evalConstraint,
  evalObjective,
  traceSlope,
  evaluateLagrangeAtParam,
  pointOnConstraint,
  projectWorldToConstraintParam,
} from './math';

describe('lagrange-multipliers math', () => {
  test('pointOnConstraint stays strictly on g(x, y) = k across all presets', () => {
    const expectedK = {
      'circle-linear': 4,
      'ellipse-product': 1,
      'line-distance': 2,
    } as const;

    for (const preset of LAGRANGE_PRESETS) {
      for (let i = 0; i <= 16; i += 1) {
        const param = preset.paramMin + ((preset.paramMax - preset.paramMin) * i) / 16;
        const pt = pointOnConstraint(preset.id, param);
        const g = evalConstraint(preset.id, pt.x, pt.y);
        expect(g).toBeCloseTo(expectedK[preset.id], 8);
      }
    }
  });

  test('exact Lagrange extrema satisfy grad f = lambda grad g and zero tangent push', () => {
    for (const preset of LAGRANGE_PRESETS) {
      for (const ex of preset.extrema) {
        const ev = evaluateLagrangeAtParam(preset.id, ex.param);
        expect(ev.x).toBeCloseTo(ex.x, 8);
        expect(ev.y).toBeCloseTo(ex.y, 8);
        expect(ev.fVal).toBeCloseTo(ex.value, 8);
        expect(Math.abs(ev.tangentComp)).toBeLessThan(1e-9);
        expect(ev.collinearity).toBeCloseTo(1, 8);
        expect(ev.lambdaProj).toBeCloseTo(ex.lambda, 8);
        expect(ev.isExtremum).toBe(true);
        expect(ev.nearestKind).toBe(ex.kind);

        // Verify grad f == lambda * grad g component-wise
        expect(ev.gradF.x).toBeCloseTo(ex.lambda * ev.gradG.x, 8);
        expect(ev.gradF.y).toBeCloseTo(ex.lambda * ev.gradG.y, 8);
      }
    }
  });

  test('default starting points are non-optimal with |tangentComp| > threshold', () => {
    for (const preset of LAGRANGE_PRESETS) {
      const ev = evaluateLagrangeAtParam(preset.id, preset.defaultParam);
      expect(Math.abs(ev.tangentComp)).toBeGreaterThan(TANGENCY_THRESHOLD);
      expect(ev.isExtremum).toBe(false);
    }
  });

  test('orthogonal decomposition gradF = normalVec + tangentVec holds everywhere', () => {
    const samples = [-2.3, -0.7, 0.4, 1.8];
    for (const preset of LAGRANGE_PRESETS) {
      for (const param of samples) {
        const ev = evaluateLagrangeAtParam(preset.id, param);
        expect(ev.normalVec.x + ev.tangentVec.x).toBeCloseTo(ev.gradF.x, 8);
        expect(ev.normalVec.y + ev.tangentVec.y).toBeCloseTo(ev.gradF.y, 8);
        const orthoDot = ev.normalVec.x * ev.tangentVec.x + ev.normalVec.y * ev.tangentVec.y;
        expect(orthoDot).toBeCloseTo(0, 8);
      }
    }
  });

  test('projectWorldToConstraintParam recovers point on constraint', () => {
    const circleParam = projectWorldToConstraintParam('circle-linear', 3, 3);
    const circlePt = pointOnConstraint('circle-linear', circleParam);
    expect(circlePt.x).toBeCloseTo(Math.SQRT2, 8);
    expect(circlePt.y).toBeCloseTo(Math.SQRT2, 8);

    const ellipseParam = projectWorldToConstraintParam('ellipse-product', 2, Math.SQRT2);
    const ellipsePt = pointOnConstraint('ellipse-product', ellipseParam);
    expect(evalConstraint('ellipse-product', ellipsePt.x, ellipsePt.y)).toBeCloseTo(1, 8);

    const lineParam = projectWorldToConstraintParam('line-distance', 2, 0);
    expect(lineParam).toBeCloseTo(1, 8);
    const linePt = pointOnConstraint('line-distance', lineParam);
    expect(linePt.x + linePt.y).toBeCloseTo(2, 8);
  });

  test('contour extractor captures exact level curves for objective functions', () => {
    const segs = computeContourSegments(
      (x, y) => evalObjective('line-distance', x, y),
      LAGRANGE_VIEWPORT,
      4,
      40,
      30,
    );
    expect(segs.length).toBeGreaterThan(16);
    for (const [p] of segs) {
      expect(Math.hypot(p.x, p.y)).toBeCloseTo(2, 1);
    }
  });
});

test('the trace turns at every candidate and follows increasing parameter on the line', () => {
  for (const m of LAGRANGE_PRESETS) {
    const height = (t: number) => evaluateLagrangeAtParam(m.id, t).fVal;
    for (const p of m.extrema) {
      expect(traceSlope(m.id, p.param)).toBeCloseTo(0, 10);
      for (const h of [-0.01, 0.01])
        expect(height(p.param + h) > height(p.param)).toBe(p.kind === 'min');
    }
    for (const t of [-1, 0.2, 1])
      expect(traceSlope(m.id, t)).toBeCloseTo(
        (height(t + 0.00001) - height(t - 0.00001)) / 0.00002,
        7,
      );
  }
});
