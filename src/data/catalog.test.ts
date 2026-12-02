import { describe, expect, test } from 'bun:test';
import {
  CALCULUS_VOLUMES,
  findSection,
  getCatalogStats,
  openStaxSectionUrl,
} from './catalog';
import { getVisualization } from '../visualizations/registry';

describe('OpenStax Calculus catalog', () => {
  test('includes all 3 Calculus volumes and expected section counts', () => {
    const stats = getCatalogStats();
    expect(stats.volumes).toBe(3);
    expect(stats.chapters).toBe(20);
    expect(stats.sections).toBe(131);
    expect(stats.interactive).toBe(131);
    expect(stats.stub).toBe(0);
    expect(stats.totalVisualizations).toBe(112);
  });

  test('has unique section slugs per volume and valid visualization IDs', () => {
    for (const volume of CALCULUS_VOLUMES) {
      const seenSlugs = new Set<string>();
      for (const chapter of volume.chapters) {
        for (const section of chapter.sections) {
          expect(seenSlugs.has(section.slug)).toBe(false);
          seenSlugs.add(section.slug);

          const url = openStaxSectionUrl(volume.slug, section.slug);
          expect(url.startsWith(`https://openstax.org/books/${volume.slug}/pages/`)).toBe(true);

          if (section.visualizationIds) {
            for (const vizId of section.visualizationIds) {
              expect(getVisualization(vizId)).toBeDefined();
            }
          }
          if (section.status === 'interactive') {
            expect(section.visualizationIds?.length ?? 0).toBeGreaterThanOrEqual(1);
          }
        }
      }
    }
  });

  test('findSection resolves adjacent prev and next navigation links', () => {
    const result = findSection('calculus-volume-1', '3-1-defining-the-derivative');
    expect(result).toBeDefined();
    expect(result?.section.number).toBe('3.1');
    expect(result?.prev?.number).toBe('2.5');
    expect(result?.next?.number).toBe('3.2');
  });
});
