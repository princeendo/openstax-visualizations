import type { ComponentType } from 'react';

export type ThemeId = 'drafting' | 'chalkboard';

export type SectionStatus = 'interactive' | 'stub' | 'planned';

export interface SectionSpec {
  id: string;
  number: string;
  title: string;
  slug: string;
  status: SectionStatus;
  visualizationIds?: string[];
  intuitionPrompt?: string;
  plannedInteraction?: string;
}

export interface ChapterSpec {
  number: number;
  title: string;
  sections: SectionSpec[];
}

export interface VolumeSpec {
  id: 'calc-1' | 'calc-2' | 'calc-3';
  slug: 'calculus-volume-1' | 'calculus-volume-2' | 'calculus-volume-3';
  shortTitle: string;
  title: string;
  detailsUrl: string;
  summary: string;
  chapters: ChapterSpec[];
}

export interface VisualizationMeta {
  id: string;
  title: string;
  subtitle: string;
  component: ComponentType;
}
