import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CALCULUS_VOLUMES } from '../src/data/catalog';

// GitHub Pages has no SPA fallback. Provide the app entry point for each catalog route.
const html = await readFile('dist/index.html', 'utf8');
for (const volume of CALCULUS_VOLUMES) {
  const routes = [volume.slug, ...volume.chapters.flatMap((chapter) =>
    chapter.sections.map((section) => `${volume.slug}/${section.slug}`))];
  for (const route of routes) {
    const directory = join('dist', route);
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'index.html'), html);
  }
}
