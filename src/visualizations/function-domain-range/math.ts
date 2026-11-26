import type { ViewportBounds } from '../shared/plot';

export type RelationPresetId = 'sqrt' | 'reciprocal' | 'bounded' | 'circle';

export interface RelationPresetMeta {
  id: RelationPresetId;
  label: string;
  formulaTex: string;
  domainTex: string;
  rangeTex: string;
  isFunction: boolean;
  defaultProbeX: number;
}

export interface ProbeEvaluation {
  x: number;
  yValues: number[];
  inDomain: boolean;
  hitsMultiple: boolean;
  status: 'valid' | 'outside-domain' | 'fails-vlt';
}

export interface AxisInterval {
  min: number;
  max: number;
  minClosed: boolean;
  maxClosed: boolean;
  leftArrow?: boolean;
  rightArrow?: boolean;
}

export const DOMAIN_RANGE_BOUNDS: ViewportBounds = {
  xMin: -4.2,
  xMax: 4.2,
  yMin: -3.2,
  yMax: 3.2,
};

export const RELATION_PRESETS: RelationPresetMeta[] = [
  {
    id: 'sqrt',
    label: '√(x + 2)',
    formulaTex: String.raw`f(x) = \sqrt{x + 2}`,
    domainTex: String.raw`[-2, \infty)`,
    rangeTex: String.raw`[0, \infty)`,
    isFunction: true,
    defaultProbeX: 0.25,
  },
  {
    id: 'reciprocal',
    label: '1 / (x − 0.5)',
    formulaTex: String.raw`f(x) = \frac{1}{x - 0.5}`,
    domainTex: String.raw`(-\infty, 0.5) \cup (0.5, \infty)`,
    rangeTex: String.raw`(-\infty, 0) \cup (0, \infty)`,
    isFunction: true,
    defaultProbeX: 1.5,
  },
  {
    id: 'bounded',
    label: '√(4 − x²)',
    formulaTex: String.raw`f(x) = \sqrt{4 - x^2}`,
    domainTex: String.raw`[-2, 2]`,
    rangeTex: String.raw`[0, 2]`,
    isFunction: true,
    defaultProbeX: 1.0,
  },
  {
    id: 'circle',
    label: 'x² + y² = 4',
    formulaTex: String.raw`x^2 + y^2 = 4`,
    domainTex: String.raw`[-2, 2]`,
    rangeTex: String.raw`[-2, 2]`,
    isFunction: false,
    defaultProbeX: 1.0,
  },
];

export function getRelationPreset(id: RelationPresetId): RelationPresetMeta {
  return RELATION_PRESETS.find((item) => item.id === id) ?? RELATION_PRESETS[0];
}

const EPS = 1e-6;

/** Evaluate all real y-values for a given preset at vertical line x = probeX. */
export function evaluateVerticalProbe(
  preset: RelationPresetId,
  probeX: number,
): ProbeEvaluation {
  switch (preset) {
    case 'sqrt': {
      if (probeX < -2 - EPS) {
        return {
          x: probeX,
          yValues: [],
          inDomain: false,
          hitsMultiple: false,
          status: 'outside-domain',
        };
      }
      const y = Math.sqrt(Math.max(0, probeX + 2));
      return {
        x: probeX,
        yValues: [y],
        inDomain: true,
        hitsMultiple: false,
        status: 'valid',
      };
    }

    case 'reciprocal': {
      if (Math.abs(probeX - 0.5) < 0.025) {
        return {
          x: probeX,
          yValues: [],
          inDomain: false,
          hitsMultiple: false,
          status: 'outside-domain',
        };
      }
      const y = 1 / (probeX - 0.5);
      return {
        x: probeX,
        yValues: [y],
        inDomain: true,
        hitsMultiple: false,
        status: 'valid',
      };
    }

    case 'bounded': {
      if (probeX < -2 - EPS || probeX > 2 + EPS) {
        return {
          x: probeX,
          yValues: [],
          inDomain: false,
          hitsMultiple: false,
          status: 'outside-domain',
        };
      }
      const y = Math.sqrt(Math.max(0, 4 - probeX * probeX));
      return {
        x: probeX,
        yValues: [y],
        inDomain: true,
        hitsMultiple: false,
        status: 'valid',
      };
    }

    case 'circle': {
      if (probeX < -2 - EPS || probeX > 2 + EPS) {
        return {
          x: probeX,
          yValues: [],
          inDomain: false,
          hitsMultiple: false,
          status: 'outside-domain',
        };
      }
      const radicand = Math.max(0, 4 - probeX * probeX);
      const root = Math.sqrt(radicand);
      if (root < 1e-4) {
        return {
          x: probeX,
          yValues: [0],
          inDomain: true,
          hitsMultiple: false,
          status: 'valid',
        };
      }
      return {
        x: probeX,
        yValues: [root, -root],
        inDomain: true,
        hitsMultiple: true,
        status: 'fails-vlt',
      };
    }
  }
}

/** Generate smooth polyline branches for the selected curve or relation. */
export function sampleRelationBranches(
  preset: RelationPresetId,
  bounds: ViewportBounds = DOMAIN_RANGE_BOUNDS,
  samplesPerBranch = 160,
): Array<Array<{ x: number; y: number }>> {
  switch (preset) {
    case 'sqrt': {
      const start = Math.max(-2, bounds.xMin);
      const end = bounds.xMax;
      if (end < start) return [];
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= samplesPerBranch; i++) {
        // Quadratic spacing gives extra density right at the steep vertex (-2, 0)
        const t = i / samplesPerBranch;
        const x = start + (end - start) * (t * t);
        pts.push({ x, y: Math.sqrt(Math.max(0, x + 2)) });
      }
      return [pts];
    }

    case 'reciprocal': {
      const gap = 0.02;
      const yClip = Math.max(Math.abs(bounds.yMin), Math.abs(bounds.yMax)) * 3;
      const leftPts: Array<{ x: number; y: number }> = [];
      const rightPts: Array<{ x: number; y: number }> = [];

      const leftEnd = 0.5 - gap;
      if (bounds.xMin < leftEnd) {
        for (let i = 0; i <= samplesPerBranch; i++) {
          const t = i / samplesPerBranch;
          // Cluster samples near the vertical asymptote at x = 0.5
          const x = bounds.xMin + (leftEnd - bounds.xMin) * (1 - (1 - t) * (1 - t));
          const y = 1 / (x - 0.5);
          if (Math.abs(y) <= yClip) {
            leftPts.push({ x, y });
          }
        }
      }

      const rightStart = 0.5 + gap;
      if (bounds.xMax > rightStart) {
        for (let i = 0; i <= samplesPerBranch; i++) {
          const t = i / samplesPerBranch;
          const x = rightStart + (bounds.xMax - rightStart) * (t * t);
          const y = 1 / (x - 0.5);
          if (Math.abs(y) <= yClip) {
            rightPts.push({ x, y });
          }
        }
      }

      return [leftPts, rightPts].filter((branch) => branch.length >= 2);
    }

    case 'bounded': {
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= samplesPerBranch; i++) {
        // Cosine spacing gives vertical tangents clean endpoints at x = ±2
        const theta = (Math.PI * (samplesPerBranch - i)) / samplesPerBranch;
        const x = 2 * Math.cos(theta);
        const y = 2 * Math.sin(theta);
        pts.push({ x, y });
      }
      return [pts];
    }

    case 'circle': {
      const upper: Array<{ x: number; y: number }> = [];
      const lower: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= samplesPerBranch; i++) {
        const theta = (Math.PI * (samplesPerBranch - i)) / samplesPerBranch;
        const x = 2 * Math.cos(theta);
        const y = 2 * Math.sin(theta);
        upper.push({ x, y });
        lower.push({ x, y: -y });
      }
      return [upper, lower];
    }
  }
}

/** Return visible domain intervals along the x-axis for highlighting. */
export function getDomainIntervals(
  preset: RelationPresetId,
  bounds: ViewportBounds = DOMAIN_RANGE_BOUNDS,
): AxisInterval[] {
  switch (preset) {
    case 'sqrt':
      return [
        {
          min: -2,
          max: bounds.xMax,
          minClosed: true,
          maxClosed: false,
          rightArrow: true,
        },
      ];
    case 'reciprocal':
      return [
        {
          min: bounds.xMin,
          max: 0.5,
          minClosed: false,
          maxClosed: false,
          leftArrow: true,
        },
        {
          min: 0.5,
          max: bounds.xMax,
          minClosed: false,
          maxClosed: false,
          rightArrow: true,
        },
      ];
    case 'bounded':
    case 'circle':
      return [
        {
          min: -2,
          max: 2,
          minClosed: true,
          maxClosed: true,
        },
      ];
  }
}

/** Return visible range intervals along the y-axis for highlighting. */
export function getRangeIntervals(
  preset: RelationPresetId,
  bounds: ViewportBounds = DOMAIN_RANGE_BOUNDS,
): AxisInterval[] {
  switch (preset) {
    case 'sqrt':
      return [
        {
          min: 0,
          max: bounds.yMax,
          minClosed: true,
          maxClosed: false,
          rightArrow: true,
        },
      ];
    case 'reciprocal':
      return [
        {
          min: bounds.yMin,
          max: 0,
          minClosed: false,
          maxClosed: false,
          leftArrow: true,
        },
        {
          min: 0,
          max: bounds.yMax,
          minClosed: false,
          maxClosed: false,
          rightArrow: true,
        },
      ];
    case 'bounded':
      return [
        {
          min: 0,
          max: 2,
          minClosed: true,
          maxClosed: true,
        },
      ];
    case 'circle':
      return [
        {
          min: -2,
          max: 2,
          minClosed: true,
          maxClosed: true,
        },
      ];
  }
}

/**
 * Compute disjoint swept-range intervals from visited y-values so the reciprocal
 * function never visually bridges across its horizontal asymptote at y = 0.
 */
export function computeSweptRangeSegments(
  preset: RelationPresetId,
  sweptY: ReadonlyArray<number>,
): Array<{ min: number; max: number }> {
  if (sweptY.length === 0) return [];
  if (preset === 'reciprocal') {
    const negatives = sweptY.filter((y) => y < 0);
    const positives = sweptY.filter((y) => y > 0);
    const segments: Array<{ min: number; max: number }> = [];
    if (negatives.length > 0) {
      segments.push({ min: Math.min(...negatives), max: Math.max(...negatives) });
    }
    if (positives.length > 0) {
      segments.push({ min: Math.min(...positives), max: Math.max(...positives) });
    }
    return segments;
  }

  return [{ min: Math.min(...sweptY), max: Math.max(...sweptY) }];
}
