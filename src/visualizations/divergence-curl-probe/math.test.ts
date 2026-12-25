import { describe, expect, test } from 'bun:test';
import { localFlow, getProbeField, PROBE_FIELDS, sampleRingFlux } from './math';

describe('divergence-curl-probe math', () => {
  test('analytical partial derivatives match central finite differences across all fields', () => {
    const h = 1e-5;
    const samplePts = [
      { x: -1.3, y: 0.4 },
      { x: 0.0, y: 0.0 },
      { x: 1.2, y: -0.7 },
      { x: -0.5, y: -1.1 },
    ];

    for (const preset of PROBE_FIELDS) {
      for (const pt of samplePts) {
        const ev = preset.evaluate(pt.x, pt.y);
        const fxPlus = preset.evaluate(pt.x + h, pt.y);
        const fxMinus = preset.evaluate(pt.x - h, pt.y);
        const fyPlus = preset.evaluate(pt.x, pt.y + h);
        const fyMinus = preset.evaluate(pt.x, pt.y - h);

        const numPx = (fxPlus.vx - fxMinus.vx) / (2 * h);
        const numPy = (fyPlus.vx - fyMinus.vx) / (2 * h);
        const numQx = (fxPlus.vy - fxMinus.vy) / (2 * h);
        const numQy = (fyPlus.vy - fyMinus.vy) / (2 * h);

        expect(ev.px).toBeCloseTo(numPx, 6);
        expect(ev.py).toBeCloseTo(numPy, 6);
        expect(ev.qx).toBeCloseTo(numQx, 6);
        expect(ev.qy).toBeCloseTo(numQy, 6);
        expect(ev.divergence).toBeCloseTo(numPx + numQy, 6);
        expect(ev.curl).toBeCloseTo(numQx - numPy, 6);
      }
    }
  });

  test('dipole has positive divergence at source, zero along x=0, negative at sink, and zero curl everywhere', () => {
    const dipole = getProbeField('dipole');
    const atSource = dipole.evaluate(-1.4, 0);
    const atMid = dipole.evaluate(0, 0.7);
    const atSink = dipole.evaluate(1.4, 0);

    expect(atSource.divergence).toBeGreaterThan(5);
    expect(atMid.divergence).toBeCloseTo(0, 12);
    expect(atSink.divergence).toBeLessThan(-5);
    expect(atSource.divergence).toBeCloseTo(-atSink.divergence, 10);

    expect(atSource.curl).toBeCloseTo(0, 12);
    expect(atMid.curl).toBeCloseTo(0, 12);
    expect(atSink.curl).toBeCloseTo(0, 12);
  });

  test('vortex, shear, and swirl-expansion have expected exact divergence and curl', () => {
    const vortex = getProbeField('vortex').evaluate(1.5, -0.8);
    expect(vortex.divergence).toBeCloseTo(0, 12);
    expect(vortex.curl).toBeCloseTo(2, 12);

    const shear = getProbeField('shear').evaluate(0.4, 1.7);
    expect(shear.divergence).toBeCloseTo(0, 12);
    expect(shear.curl).toBeCloseTo(-1, 12);

    const swirl = getProbeField('swirl-expansion').evaluate(-0.9, 1.1);
    expect(swirl.divergence).toBeCloseTo(0.7, 12);
    expect(swirl.curl).toBeCloseTo(2, 12);
  });

  test('ring boundary flux per unit area converges to local divergence', () => {
    for (const preset of PROBE_FIELDS) {
      const ev = preset.evaluate(-1.1, 0.5);
      const smallRing = sampleRingFlux(preset, -1.1, 0.5, 0.15, 24);
      expect(smallRing.averageNormalFluxDensity).toBeCloseTo(ev.divergence, 1);
    }
  });
});

test('local shear tilts a circle without area change and turns the wheel clockwise', () => {
  const f = localFlow(getProbeField('shear').evaluate(0, 1), 1);
  expect([f.xx, f.xy, f.yx, f.yy]).toEqual([1, 1, 0, 1]);
  expect(f.areaRatio).toBe(1);
  expect(f.wheelAngle).toBe(-0.5);
});
test('local ring area follows divergence in every field', () => {
  for (const m of PROBE_FIELDS) {
    const e = m.evaluate(m.defaultPos.x, m.defaultPos.y);
    const f = localFlow(e, 0.2);
    expect(f.xx * f.yy - f.xy * f.yx).toBeCloseTo(Math.exp(e.divergence * 0.2), 10);
  }
});
