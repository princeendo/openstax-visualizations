import {
  sampleHeightSurface,
  sampleParametricSurface,
  sortByDepth,
  type Camera3D,
  type SurfaceQuad,
  type Vec3,
} from '../shared/projection3d';

export type QuadricId =
  | 'ellipsoid'
  | 'elliptic-paraboloid'
  | 'hyperbolic-paraboloid'
  | 'elliptic-cone'
  | 'hyperboloid-one'
  | 'hyperboloid-two';

export type SliceAxis = 'z' | 'x';

export type TraceConicKind =
  | 'ellipse'
  | 'circle'
  | 'parabola'
  | 'hyperbola'
  | 'lines'
  | 'point'
  | 'empty';

export interface QuadricPreset {
  id: QuadricId;
  label: string;
  equationTex: string;
  b: number;
  c: number;
}

export const QUADRIC_PRESETS: QuadricPreset[] = [
  {
    id: 'ellipsoid',
    label: 'Ellipsoid',
    equationTex: String.raw`\frac{x^2}{a^2} + \frac{y^2}{b^2} + \frac{z^2}{c^2} = 1`,
    b: 1.6,
    c: 1.5,
  },
  {
    id: 'elliptic-paraboloid',
    label: 'Elliptic Paraboloid',
    equationTex: String.raw`z = \frac{x^2}{a^2} + \frac{y^2}{b^2}`,
    b: 1.5,
    c: 1.0,
  },
  {
    id: 'hyperbolic-paraboloid',
    label: 'Hyperbolic Paraboloid',
    equationTex: String.raw`z = \frac{y^2}{b^2} - \frac{x^2}{a^2}`,
    b: 1.4,
    c: 1.0,
  },
  {
    id: 'elliptic-cone',
    label: 'Elliptic Cone',
    equationTex: String.raw`z^2 = \frac{x^2}{a^2} + \frac{y^2}{b^2}`,
    b: 1.5,
    c: 1.0,
  },
  {
    id: 'hyperboloid-one',
    label: 'Hyperboloid (1 Sheet)',
    equationTex: String.raw`\frac{x^2}{a^2} + \frac{y^2}{b^2} - \frac{z^2}{c^2} = 1`,
    b: 1.5,
    c: 1.3,
  },
  {
    id: 'hyperboloid-two',
    label: 'Hyperboloid (2 Sheets)',
    equationTex: String.raw`\frac{z^2}{c^2} - \frac{x^2}{a^2} - \frac{y^2}{b^2} = 1`,
    b: 1.4,
    c: 1.0,
  },
];

export function getQuadricPreset(id: QuadricId): QuadricPreset {
  return QUADRIC_PRESETS.find((q) => q.id === id) ?? QUADRIC_PRESETS[0];
}

export interface SceneQuad extends SurfaceQuad {
  role: 'surface' | 'plane';
}

export interface TraceEvaluation {
  kind: TraceConicKind;
  label: string;
  branches2D: Array<Array<{ x: number; y: number }>>;
  branches3D: Array<Vec3[]>;
  pointMarker2D: { x: number; y: number } | null;
  pointMarker3D: Vec3 | null;
}

export function buildQuadricSurfaceQuads(
  id: QuadricId,
  a: number,
  camera: Camera3D,
): SurfaceQuad[] {
  const { b, c } = getQuadricPreset(id);

  switch (id) {
    case 'ellipsoid':
      return sampleParametricSurface(
        (u, v) => ({
          x: a * Math.sin(u) * Math.cos(v),
          y: b * Math.sin(u) * Math.sin(v),
          z: c * Math.cos(u),
        }),
        [0, Math.PI],
        [0, Math.PI * 2],
        18,
        28,
        camera,
      );

    case 'elliptic-paraboloid':
      return sampleParametricSurface(
        (r, theta) => ({
          x: a * r * Math.cos(theta),
          y: b * r * Math.sin(theta),
          z: r * r,
        }),
        [0, 1.58],
        [0, Math.PI * 2],
        14,
        28,
        camera,
      );

    case 'hyperbolic-paraboloid':
      return sampleHeightSurface(
        (x, y) => (y * y) / (b * b) - (x * x) / (a * a),
        [-2.1, 2.1],
        [-2.1, 2.1],
        24,
        24,
        camera,
        [-2.5, 2.5],
      );

    case 'elliptic-cone': {
      const upper = sampleParametricSurface(
        (r, theta) => ({
          x: a * r * Math.cos(theta),
          y: b * r * Math.sin(theta),
          z: r,
        }),
        [0, 2.1],
        [0, Math.PI * 2],
        10,
        28,
        camera,
      );
      const lower = sampleParametricSurface(
        (r, theta) => ({
          x: a * r * Math.cos(theta),
          y: b * r * Math.sin(theta),
          z: -r,
        }),
        [0, 2.1],
        [0, Math.PI * 2],
        10,
        28,
        camera,
      );
      return sortByDepth([...upper, ...lower]);
    }

    case 'hyperboloid-one':
      return sampleParametricSurface(
        (u, theta) => ({
          x: a * Math.cosh(u) * Math.cos(theta),
          y: b * Math.cosh(u) * Math.sin(theta),
          z: c * Math.sinh(u),
        }),
        [-1.25, 1.25],
        [0, Math.PI * 2],
        16,
        28,
        camera,
      );

    case 'hyperboloid-two': {
      const upper = sampleParametricSurface(
        (u, theta) => ({
          x: a * Math.sinh(u) * Math.cos(theta),
          y: b * Math.sinh(u) * Math.sin(theta),
          z: c * Math.cosh(u),
        }),
        [0, 1.45],
        [0, Math.PI * 2],
        12,
        26,
        camera,
      );
      const lower = sampleParametricSurface(
        (u, theta) => ({
          x: a * Math.sinh(u) * Math.cos(theta),
          y: b * Math.sinh(u) * Math.sin(theta),
          z: -c * Math.cosh(u),
        }),
        [0, 1.45],
        [0, Math.PI * 2],
        12,
        26,
        camera,
      );
      return sortByDepth([...upper, ...lower]);
    }
  }
}

export function buildCuttingPlaneQuads(
  sliceAxis: SliceAxis,
  cSlice: number,
  camera: Camera3D,
  extent = 2.7,
): SurfaceQuad[] {
  return sampleParametricSurface(
    (u, v) =>
      sliceAxis === 'z'
        ? { x: u, y: v, z: cSlice }
        : { x: cSlice, y: u, z: v },
    [-extent, extent],
    [-extent, extent],
    6,
    6,
    camera,
  );
}

export function buildQuadricSceneQuads(
  id: QuadricId,
  a: number,
  sliceAxis: SliceAxis,
  cSlice: number,
  camera: Camera3D,
): SceneQuad[] {
  const surface = buildQuadricSurfaceQuads(id, a, camera).map((q) => ({
    ...q,
    role: 'surface' as const,
  }));
  const plane = buildCuttingPlaneQuads(sliceAxis, cSlice, camera).map((q) => ({
    ...q,
    role: 'plane' as const,
  }));
  return sortByDepth([...surface, ...plane]);
}

function sampleEllipse(
  rx: number,
  ry: number,
  sliceAxis: SliceAxis,
  cSlice: number,
  steps = 96,
): { b2D: Array<{ x: number; y: number }>; b3D: Vec3[] } {
  const b2D: Array<{ x: number; y: number }> = [];
  const b3D: Vec3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = (Math.PI * 2 * i) / steps;
    const p1 = rx * Math.cos(t);
    const p2 = ry * Math.sin(t);
    b2D.push({ x: p1, y: p2 });
    b3D.push(
      sliceAxis === 'z'
        ? { x: p1, y: p2, z: cSlice }
        : { x: cSlice, y: p1, z: p2 },
    );
  }
  return { b2D, b3D };
}

function sampleHyperbola(
  semiPrimary: number,
  semiSecondary: number,
  opensAlongFirstAxis: boolean,
  sliceAxis: SliceAxis,
  cSlice: number,
  limit = 2.75,
  steps = 72,
): { branches2D: Array<Array<{ x: number; y: number }>>; branches3D: Array<Vec3[]> } {
  const maxArg = opensAlongFirstAxis
    ? limit / Math.max(0.15, semiPrimary)
    : limit / Math.max(0.15, semiSecondary);
  const uMax = Math.min(2.2, Math.acosh(Math.max(1.05, maxArg)));

  const branches2D: Array<Array<{ x: number; y: number }>> = [];
  const branches3D: Array<Vec3[]> = [];

  for (const sign of [-1, 1] as const) {
    const b2D: Array<{ x: number; y: number }> = [];
    const b3D: Vec3[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const u = -uMax + (2 * uMax * i) / steps;
      const p1 = opensAlongFirstAxis
        ? sign * semiPrimary * Math.cosh(u)
        : semiPrimary * Math.sinh(u);
      const p2 = opensAlongFirstAxis
        ? semiSecondary * Math.sinh(u)
        : sign * semiSecondary * Math.cosh(u);

      if (Math.abs(p1) <= limit + 0.5 && Math.abs(p2) <= limit + 0.5) {
        b2D.push({ x: p1, y: p2 });
        b3D.push(
          sliceAxis === 'z'
            ? { x: p1, y: p2, z: cSlice }
            : { x: cSlice, y: p1, z: p2 },
        );
      }
    }
    if (b2D.length >= 2) {
      branches2D.push(b2D);
      branches3D.push(b3D);
    }
  }

  return { branches2D, branches3D };
}

function sampleCrossingLines(
  slope: number,
  sliceAxis: SliceAxis,
  cSlice: number,
  limit = 2.4,
): { branches2D: Array<Array<{ x: number; y: number }>>; branches3D: Array<Vec3[]> } {
  const branches2D: Array<Array<{ x: number; y: number }>> = [];
  const branches3D: Array<Vec3[]> = [];

  for (const sign of [-1, 1] as const) {
    const m = sign * slope;
    const xBound = Math.abs(m) > 1 ? limit / Math.abs(m) : limit;
    const pts2D = [
      { x: -xBound, y: -m * xBound },
      { x: xBound, y: m * xBound },
    ];
    branches2D.push(pts2D);
    branches3D.push(
      pts2D.map((pt) =>
        sliceAxis === 'z'
          ? { x: pt.x, y: pt.y, z: cSlice }
          : { x: cSlice, y: pt.x, z: pt.y },
      ),
    );
  }
  return { branches2D, branches3D };
}

function sampleParabola(
  vertexY: number,
  curvature: number,
  sliceAxis: SliceAxis,
  cSlice: number,
  xLimit = 2.35,
  yLimit = 2.8,
  steps = 72,
): { branches2D: Array<Array<{ x: number; y: number }>>; branches3D: Array<Vec3[]> } {
  const b2D: Array<{ x: number; y: number }> = [];
  const b3D: Vec3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const p1 = -xLimit + (2 * xLimit * i) / steps;
    const p2 = vertexY + curvature * p1 * p1;
    if (Math.abs(p2) <= yLimit) {
      b2D.push({ x: p1, y: p2 });
      b3D.push(
        sliceAxis === 'z'
          ? { x: p1, y: p2, z: cSlice }
          : { x: cSlice, y: p1, z: p2 },
      );
    }
  }
  return {
    branches2D: b2D.length >= 2 ? [b2D] : [],
    branches3D: b3D.length >= 2 ? [b3D] : [],
  };
}

export function evaluateQuadricTrace(
  id: QuadricId,
  a: number,
  sliceAxis: SliceAxis,
  cSlice: number,
): TraceEvaluation {
  const { b, c } = getQuadricPreset(id);
  const eps = 1e-3;

  if (sliceAxis === 'z') {
    switch (id) {
      case 'ellipsoid': {
        const rhs = 1 - (cSlice * cSlice) / (c * c);
        if (rhs < -eps) {
          return {
            kind: 'empty',
            label: 'Empty (plane misses ellipsoid)',
            branches2D: [],
            branches3D: [],
            pointMarker2D: null,
            pointMarker3D: null,
          };
        }
        if (rhs <= eps) {
          return {
            kind: 'point',
            label: 'Single tangent point',
            branches2D: [],
            branches3D: [],
            pointMarker2D: { x: 0, y: 0 },
            pointMarker3D: { x: 0, y: 0, z: cSlice },
          };
        }
        const rx = a * Math.sqrt(rhs);
        const ry = b * Math.sqrt(rhs);
        const { b2D, b3D } = sampleEllipse(rx, ry, 'z', cSlice);
        const isCircle = Math.abs(rx - ry) < 0.02;
        return {
          kind: isCircle ? 'circle' : 'ellipse',
          label: isCircle ? 'Circle' : 'Ellipse',
          branches2D: [b2D],
          branches3D: [b3D],
          pointMarker2D: null,
          pointMarker3D: null,
        };
      }

      case 'elliptic-paraboloid': {
        if (cSlice < -eps) {
          return {
            kind: 'empty',
            label: 'Empty (z < 0 below vertex)',
            branches2D: [],
            branches3D: [],
            pointMarker2D: null,
            pointMarker3D: null,
          };
        }
        if (cSlice <= eps) {
          return {
            kind: 'point',
            label: 'Point at origin (vertex)',
            branches2D: [],
            branches3D: [],
            pointMarker2D: { x: 0, y: 0 },
            pointMarker3D: { x: 0, y: 0, z: 0 },
          };
        }
        const rx = a * Math.sqrt(cSlice);
        const ry = b * Math.sqrt(cSlice);
        const { b2D, b3D } = sampleEllipse(rx, ry, 'z', cSlice);
        const isCircle = Math.abs(rx - ry) < 0.02;
        return {
          kind: isCircle ? 'circle' : 'ellipse',
          label: isCircle ? 'Circle' : 'Ellipse',
          branches2D: [b2D],
          branches3D: [b3D],
          pointMarker2D: null,
          pointMarker3D: null,
        };
      }

      case 'hyperbolic-paraboloid': {
        if (Math.abs(cSlice) <= 0.03) {
          const { branches2D, branches3D } = sampleCrossingLines(b / a, 'z', cSlice, 2.1);
          return {
            kind: 'lines',
            label: 'Two intersecting lines (y = ±(b/a)x)',
            branches2D,
            branches3D,
            pointMarker2D: null,
            pointMarker3D: null,
          };
        }
        if (cSlice > 0) {
          const { branches2D, branches3D } = sampleHyperbola(
            a * Math.sqrt(cSlice),
            b * Math.sqrt(cSlice),
            false,
            'z',
            cSlice,
            2.3,
          );
          return {
            kind: 'hyperbola',
            label: 'Hyperbola (opens along y)',
            branches2D,
            branches3D,
            pointMarker2D: null,
            pointMarker3D: null,
          };
        }
        const { branches2D, branches3D } = sampleHyperbola(
          a * Math.sqrt(-cSlice),
          b * Math.sqrt(-cSlice),
          true,
          'z',
          cSlice,
          2.3,
        );
        return {
          kind: 'hyperbola',
          label: 'Hyperbola (opens along x)',
          branches2D,
          branches3D,
          pointMarker2D: null,
          pointMarker3D: null,
        };
      }

      case 'elliptic-cone': {
        if (Math.abs(cSlice) <= 0.03) {
          return {
            kind: 'point',
            label: 'Pinched point at origin',
            branches2D: [],
            branches3D: [],
            pointMarker2D: { x: 0, y: 0 },
            pointMarker3D: { x: 0, y: 0, z: 0 },
          };
        }
        const rx = a * Math.abs(cSlice);
        const ry = b * Math.abs(cSlice);
        const { b2D, b3D } = sampleEllipse(rx, ry, 'z', cSlice);
        const isCircle = Math.abs(rx - ry) < 0.02;
        return {
          kind: isCircle ? 'circle' : 'ellipse',
          label: isCircle ? 'Circle' : 'Ellipse',
          branches2D: [b2D],
          branches3D: [b3D],
          pointMarker2D: null,
          pointMarker3D: null,
        };
      }

      case 'hyperboloid-one': {
        const factor = Math.sqrt(1 + (cSlice * cSlice) / (c * c));
        const rx = a * factor;
        const ry = b * factor;
        const { b2D, b3D } = sampleEllipse(rx, ry, 'z', cSlice);
        const isCircle = Math.abs(rx - ry) < 0.02;
        return {
          kind: isCircle ? 'circle' : 'ellipse',
          label: Math.abs(cSlice) < 0.05 ? 'Minimum throat ellipse' : isCircle ? 'Circle' : 'Ellipse',
          branches2D: [b2D],
          branches3D: [b3D],
          pointMarker2D: null,
          pointMarker3D: null,
        };
      }

      case 'hyperboloid-two': {
        const rhs = (cSlice * cSlice) / (c * c) - 1;
        if (rhs < -eps) {
          return {
            kind: 'empty',
            label: 'Empty (gap between the two sheets)',
            branches2D: [],
            branches3D: [],
            pointMarker2D: null,
            pointMarker3D: null,
          };
        }
        if (rhs <= eps) {
          return {
            kind: 'point',
            label: 'Sheet vertex point',
            branches2D: [],
            branches3D: [],
            pointMarker2D: { x: 0, y: 0 },
            pointMarker3D: { x: 0, y: 0, z: cSlice },
          };
        }
        const rx = a * Math.sqrt(rhs);
        const ry = b * Math.sqrt(rhs);
        const { b2D, b3D } = sampleEllipse(rx, ry, 'z', cSlice);
        const isCircle = Math.abs(rx - ry) < 0.02;
        return {
          kind: isCircle ? 'circle' : 'ellipse',
          label: isCircle ? 'Circle' : 'Ellipse',
          branches2D: [b2D],
          branches3D: [b3D],
          pointMarker2D: null,
          pointMarker3D: null,
        };
      }
    }
  }

  // Vertical slices x = cSlice in (y, z) coordinates
  switch (id) {
    case 'ellipsoid': {
      const rhs = 1 - (cSlice * cSlice) / (a * a);
      if (rhs < -eps) {
        return {
          kind: 'empty',
          label: 'Empty (plane misses ellipsoid)',
          branches2D: [],
          branches3D: [],
          pointMarker2D: null,
          pointMarker3D: null,
        };
      }
      if (rhs <= eps) {
        return {
          kind: 'point',
          label: 'Single tangent point',
          branches2D: [],
          branches3D: [],
          pointMarker2D: { x: 0, y: 0 },
          pointMarker3D: { x: cSlice, y: 0, z: 0 },
        };
      }
      const { b2D, b3D } = sampleEllipse(b * Math.sqrt(rhs), c * Math.sqrt(rhs), 'x', cSlice);
      return {
        kind: 'ellipse',
        label: 'Ellipse in yz-plane',
        branches2D: [b2D],
        branches3D: [b3D],
        pointMarker2D: null,
        pointMarker3D: null,
      };
    }

    case 'elliptic-paraboloid': {
      const { branches2D, branches3D } = sampleParabola(
        (cSlice * cSlice) / (a * a),
        1 / (b * b),
        'x',
        cSlice,
      );
      return {
        kind: 'parabola',
        label: 'Upward parabola in yz-plane',
        branches2D,
        branches3D,
        pointMarker2D: null,
        pointMarker3D: null,
      };
    }

    case 'hyperbolic-paraboloid': {
      const { branches2D, branches3D } = sampleParabola(
        -(cSlice * cSlice) / (a * a),
        1 / (b * b),
        'x',
        cSlice,
        2.1,
        2.6,
      );
      return {
        kind: 'parabola',
        label: 'Upward parabola in yz-plane',
        branches2D,
        branches3D,
        pointMarker2D: null,
        pointMarker3D: null,
      };
    }

    case 'elliptic-cone': {
      if (Math.abs(cSlice) <= 0.03) {
        const { branches2D, branches3D } = sampleCrossingLines(1 / b, 'x', cSlice, 2.2);
        return {
          kind: 'lines',
          label: 'Two crossing generator lines',
          branches2D,
          branches3D,
          pointMarker2D: null,
          pointMarker3D: null,
        };
      }
      const scale = Math.abs(cSlice) / a;
      const { branches2D, branches3D } = sampleHyperbola(
        b * scale,
        scale,
        false,
        'x',
        cSlice,
        2.3,
      );
      return {
        kind: 'hyperbola',
        label: 'Hyperbola (opens along z)',
        branches2D,
        branches3D,
        pointMarker2D: null,
        pointMarker3D: null,
      };
    }

    case 'hyperboloid-one': {
      const rhs = 1 - (cSlice * cSlice) / (a * a);
      if (Math.abs(rhs) <= 0.03) {
        const { branches2D, branches3D } = sampleCrossingLines(c / b, 'x', cSlice, 2.3);
        return {
          kind: 'lines',
          label: 'Two ruling lines (|x| = a)',
          branches2D,
          branches3D,
          pointMarker2D: null,
          pointMarker3D: null,
        };
      }
      if (rhs > 0) {
        const { branches2D, branches3D } = sampleHyperbola(
          b * Math.sqrt(rhs),
          c * Math.sqrt(rhs),
          true,
          'x',
          cSlice,
          2.5,
        );
        return {
          kind: 'hyperbola',
          label: 'Hyperbola (opens along y)',
          branches2D,
          branches3D,
          pointMarker2D: null,
          pointMarker3D: null,
        };
      }
      const { branches2D, branches3D } = sampleHyperbola(
        b * Math.sqrt(-rhs),
        c * Math.sqrt(-rhs),
        false,
        'x',
        cSlice,
        2.5,
      );
      return {
        kind: 'hyperbola',
        label: 'Hyperbola (opens along z)',
        branches2D,
        branches3D,
        pointMarker2D: null,
        pointMarker3D: null,
      };
    }

    case 'hyperboloid-two': {
      const factor = Math.sqrt(1 + (cSlice * cSlice) / (a * a));
      const { branches2D, branches3D } = sampleHyperbola(
        b * factor,
        c * factor,
        false,
        'x',
        cSlice,
        2.4,
      );
      return {
        kind: 'hyperbola',
        label: 'Hyperbola (opens along z)',
        branches2D,
        branches3D,
        pointMarker2D: null,
        pointMarker3D: null,
      };
    }
  }
}
