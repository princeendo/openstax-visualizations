import { describe, expect, test } from 'bun:test';
import { CALCULUS_VOLUMES } from '../../data/catalog';
import { sectionActivity, seriesPrototypeId } from './section-activity';
import { volume1 } from './volume-1';
import { volume2 } from './volume-2';
import { volume3 } from './volume-3';

const datasets = { 1: volume1, 2: volume2, 3: volume3 };

describe('section method-choice coverage', () => {
  test('every catalog page reaches an activity and every activity has an owning page', () => {
    const ids = new Set<string>();

    for (const volume of CALCULUS_VOLUMES) {
      for (const chapter of volume.chapters) {
        for (const section of chapter.sections) {
          const location = sectionActivity(volume, section);
          ids.add(location.id);
          expect(section.status).toBe('interactive');
          if (location.id === seriesPrototypeId) {
            expect(section.visualizationIds).toContain('divergence-integral-tests');
            continue;
          }
          const activity = datasets[location.volume][location.section];
          expect(activity, location.id).toBeDefined();

          for (const problem of [activity.first, activity.fresh]) {
            expect(problem.moves.length).toBeGreaterThanOrEqual(2);
            expect(new Set(problem.moves.map(([label]) => label)).size).toBe(problem.moves.length);
          }
        }
      }
    }

    expect(ids.size).toBe(110);
    expect(ids).toEqual(new Set([
      ...Object.entries(datasets).flatMap(([volume, activities]) =>
        Object.keys(activities).map(section => `${volume}/${section}`),
      ),
      seriesPrototypeId,
    ]));
  });
});
