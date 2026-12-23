import { describe, expect, it } from 'bun:test';
import { cut, makeBand, paintRate, radiusAt, spokeEnd, sum, unrollPoint, type Band, type Solid } from './math';

/** Adds many thin frustums and thin slabs, without the closed forms. */
function measure(solid: Solid, x0: number, x1: number, steps = 20000) {
  let ds = 0, area = 0, volume = 0;
  for (let i = 0; i < steps; i++) {
    const [a, b] = [i, i + 1].map((k) => radiusAt(solid, x0 + ((x1 - x0) * k) / steps));
    const slant = Math.hypot((x1 - x0) / steps, b - a);
    ds += slant;
    area += Math.PI * (a + b) * slant;
    volume += (Math.PI * ((a + b) / 2) ** 2 * (x1 - x0)) / steps;
  }
  return { ds, area, volume };
}

const flat = (b: Band) => b.length * (b.x1 - b.x0);

describe('bands', () => {
  it('agree with thin frustums', () => {
    for (const [solid, x0, x1] of [['cone', 0, 1], ['cone', 2.5, 4], ['ball', -2, -1], ['ball', -0.3, 0.7]] as const) {
      const band = makeBand(solid, x0, x1);
      const thin = measure(solid, x0, x1);
      expect(band.ds).toBeCloseTo(thin.ds, 2);
      expect(band.area).toBeCloseTo(thin.area, 3);
      expect(band.volume).toBeCloseTo(thin.volume, 4);
    }
  });

  it('flat rings stay at 80% of the cone, flat slabs do not stay behind', () => {
    for (const n of [2, 4, 16]) expect(sum(cut('cone', n), flat) / sum(cut('cone', n), (b) => b.area)).toBeCloseTo(0.8);
    const share = (n: number) => sum(cut('cone', n), (b) => b.slab) / (12 * Math.PI);
    expect(share(2)).toBeCloseTo(0.9375);
    expect(share(4)).toBeCloseTo(0.984, 3);
  });

  it('gives every slice of the ball the same paint but not the same volume', () => {
    const [end, middle] = cut('ball', 4);
    expect(end.area).toBeCloseTo(4 * Math.PI);
    expect(middle.area).toBeCloseTo(4 * Math.PI);
    expect(middle.length / end.length).toBeCloseTo(2);
    expect(end.volume).toBeCloseTo((5 * Math.PI) / 3);
    expect(middle.volume).toBeCloseTo((11 * Math.PI) / 3);
    expect(paintRate('ball', 1.9)).toBe(paintRate('ball', 0));
  });

  it('has the slope of the spoke triangle', () => {
    for (const band of cut('ball', 5)) {
      const { x, r } = spokeEnd(band);
      const slope = (radiusAt('ball', x + 1e-5) - radiusAt('ball', x - 1e-5)) / 2e-5;
      expect(Math.sqrt(1 + slope ** 2)).toBeCloseTo(2 / r, 4);
    }
  });

  it('unrolls without a change of width, length or area', () => {
    const gap = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
    for (const band of [cut('cone', 4)[0], cut('cone', 4)[3], cut('ball', 4)[0], cut('ball', 3)[1], cut('ball', 4)[3]]) {
      for (const t of [0, 0.2, 0.5, 0.8, 1]) {
        const at = (i: number, w: number) => unrollPoint(band, (i / 400 - 0.5) * band.length, w * band.ds, t);
        let middle = 0, area = 0;
        for (let i = 0; i < 400; i++) {
          middle += gap(at(i, 0), at(i + 1, 0));
          area += ((gap(at(i, -0.5), at(i + 1, -0.5)) + gap(at(i, 0.5), at(i + 1, 0.5))) / 2) * band.ds;
          expect(gap(at(i, -0.5), at(i, 0.5))).toBeCloseTo(band.ds);
        }
        expect(middle).toBeCloseTo(band.length, 2);
        expect(area).toBeCloseTo(band.area, 2);
      }
      expect(gap(unrollPoint(band, -band.length / 2, 0, 0), unrollPoint(band, band.length / 2, 0, 0))).toBeCloseTo(0);
      expect(unrollPoint(band, -band.length / 2, 0, 1)[1]).toBeCloseTo(band.length / 2, 3);
    }
  });
});
