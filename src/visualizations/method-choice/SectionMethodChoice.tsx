import { lazy, Suspense } from 'react';
import { seriesPrototypeId, type ActivityLocation } from './section-activity';
import type { Activity } from './types';
import type { DiagramSet } from './diagram';

interface ActivityVolume {
  activities: Record<string, Activity>;
  diagrams: DiagramSet;
}

function volumePanel(load: () => Promise<ActivityVolume>) {
  return lazy(async () => {
    const [{ activities, diagrams }, { MethodChoice }] = await Promise.all([load(), import('./index')]);
    return {
      default: function VolumePanel({ location }: { location: ActivityLocation }) {
        const activity = activities[location.section];
        return activity ? <MethodChoice key={location.id} activity={activity} diagrams={diagrams[location.id]} /> : null;
      },
    };
  });
}

const panels = {
  1: volumePanel(() => import('./volume-1').then(module => ({ activities: module.volume1, diagrams: module.diagrams }))),
  2: volumePanel(() => import('./volume-2').then(module => ({ activities: module.volume2, diagrams: module.diagrams }))),
  3: volumePanel(() => import('./volume-3').then(module => ({ activities: module.volume3, diagrams: module.diagrams }))),
};

export function SectionMethodChoice({ location }: { location: ActivityLocation }) {
  if (location.id === seriesPrototypeId) return null;

  const Panel = panels[location.volume];
  return (
    <Suspense fallback={null}>
      <Panel location={location} />
    </Suspense>
  );
}
