import { getVisualizations } from '../visualizations/registry';
import type { SectionSpec, VolumeSpec } from '../visualizations/types';

export function sectionPath(volumeSlug: string, section: SectionSpec, exhibitId?: string) {
  const path = `/${volumeSlug}/${section.slug}`;
  return exhibitId && section.visualizationIds?.slice(1).includes(exhibitId)
    ? `${path}?exhibit=${encodeURIComponent(exhibitId)}`
    : path;
}

export function searchCatalog(volume: VolumeSpec, query: string) {
  const q = query.trim().toLowerCase();
  return volume.chapters
    .map((chapter) => {
      const chapterMatches = chapter.title.toLowerCase().includes(q);
      const sections = chapter.sections.flatMap((section) => {
        const matches = q
          ? getVisualizations(section.visualizationIds).filter((item) => item.title.toLowerCase().includes(q))
          : [];
        if (!chapterMatches && !matches.length && !section.number.includes(q) &&
            !section.title.toLowerCase().includes(q)) return [];
        const path = sectionPath(volume.slug, section, matches.length === 1 ? matches[0].id : undefined);
        return [{ ...section, matches, path }];
      });
      return { ...chapter, sections };
    })
    .filter((chapter) => chapter.sections.length > 0);
}
