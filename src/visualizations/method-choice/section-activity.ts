import type { SectionSpec, VolumeSpec } from '../types';

type Volume = 1 | 2 | 3;

export interface ActivityLocation {
  volume: Volume;
  section: string;
  id: string;
}

export function sectionActivity(volume: VolumeSpec, section: SectionSpec): ActivityLocation {
  const volumeNumber = Number(volume.id.slice(-1)) as Volume;
  const [chapter, item] = section.number.split('.');

  if (volumeNumber === 2 && (chapter === '1' || chapter === '2')) {
    return location(1, `${Number(chapter) + 4}.${item}`);
  }
  if (volumeNumber === 3 && chapter === '1') {
    return location(2, `7.${item}`);
  }
  return location(volumeNumber, section.number);
}

function location(volume: Volume, section: string): ActivityLocation {
  return { volume, section, id: `${volume}/${section}` };
}

export const seriesPrototypeId = '2/5.3';
