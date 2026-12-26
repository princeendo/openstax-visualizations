import { expect, test } from 'bun:test';
import { CALCULUS_VOLUMES } from '../data/catalog';
import { parseRoute } from './router';
import { searchCatalog, sectionPath } from './catalog-search';

test('exhibit titles find the textbook section and open a unique secondary match', () => {
  const first = CALCULUS_VOLUMES[0];
  const hits = (q: string) => searchCatalog(first, q).flatMap((chapter) => chapter.sections);
  expect(hits('  SQUEEZE ').map((section) => section.title)).toEqual(['The Limit Laws']);
  expect(hits('Riemann Sums').find((section) => section.number === '2.1')?.path)
    .toEndWith('?exhibit=riemann-sums');
});

test('section links round-trip for every exhibit, including shared sections', () => {
  for (const volume of CALCULUS_VOLUMES) {
    for (const chapter of searchCatalog(volume, '')) {
      for (const section of chapter.sections) {
        const base = `/${volume.slug}/${section.slug}`;
        expect(section.path).toBe(base);
        expect(sectionPath(volume.slug, section, 'unknown')).toBe(base);
        section.visualizationIds?.forEach((id, index) => {
          expect(parseRoute(sectionPath(volume.slug, section, id))).toEqual({
            kind: 'section', volumeSlug: volume.slug, sectionSlug: section.slug,
            ...(index > 0 && { exhibitId: id }),
          });
        });
      }
    }
  }
});
