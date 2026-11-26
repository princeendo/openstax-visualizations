import { SecantToTangentViz } from './secantToTangent/SecantToTangentViz';
import type { VisualizationMeta } from './types';

export const VISUALIZATION_REGISTRY: Record<string, VisualizationMeta> = {
  'secant-to-tangent': {
    id: 'secant-to-tangent',
    title: 'Secant → Tangent & Local Linearity',
    subtitle:
      'Drag Q toward P to turn an average rate of change into an instantaneous slope, then zoom in to see smooth curves flatten into lines.',
    component: SecantToTangentViz,
  },
};

export function getVisualization(id: string | undefined): VisualizationMeta | undefined {
  if (!id) return undefined;
  return VISUALIZATION_REGISTRY[id];
}
