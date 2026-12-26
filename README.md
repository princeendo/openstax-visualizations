# OpenStax Calculus Visualizations

Playable, intuition-first web visualizations mapped section-by-section to the OpenStax Calculus sequence:

- [Calculus Volume 1](https://openstax.org/details/books/calculus-volume-1)
- [Calculus Volume 2](https://openstax.org/details/books/calculus-volume-2)
- [Calculus Volume 3](https://openstax.org/details/books/calculus-volume-3)

The goal is **geometric and conceptual intuition**—letting students poke, drag, zoom, and build mental models of how concepts fit together rather than filling out calculator forms.

## Current State

- **Full OpenStax Vol. 1–3 Catalog (`131` sections across `20` chapters):** Search within a volume by section number, chapter, section or exhibit title. To assign a particular exhibit, select it and copy the page URL.
- **112 Playable Visualizations Covering 100% of Volumes 1, 2, & 3 (`131/131` Sections):** Complete interactive coverage across Limits, Derivatives, Integration, Differential Equations, Infinite Sequences & Series, Taylor Polynomials, Parametric & Polar Curves, 3D Vectors & Quadric Surfaces, Space Curves & TNB Motion, Multivariable Gradients & Lagrange Multipliers, Multiple Integration & Jacobians, Vector Calculus (Green's, Stokes', & Divergence Theorems), and Second-Order ODEs (with multi-exhibit sections on Vol. 1 `§1.1`, `§2.1`, `§6.4`, Vol. 2 `§2.4`, `§7.4`, and Vol. 3 `§1.4`), code-split via `React.lazy`.
- **110 “How would you start?” activities across all 131 section pages:** Try a first move, see how it changes the problem, and apply the idea to a fresh problem. Sections shared across volumes use the same activity.
- **Dual-Theme Studio:** Warm editorial **Drafting Table** default with a first-class **Dark Studio** header toggle sharing synchronized semantic math tokens.

The [visualization review task list](docs/visualization-review-tasks.md) records completed corrections and teaching improvements for all 112 exhibits. The [insight review](docs/insight-review.md) sets the teaching standard and logs its two-reviewer rounds, starting with Volume 2 Chapter 7.

## Local Development

The project uses standard `package.json` scripts (`vite`, `tsc --noEmit`) for Node/Docker portability. Pass `--bun` if you want Bun to execute script binaries without relying on a local `node` binary:

```bash
bun install --ignore-scripts   # or: bun install
bun --bun run dev
```

Open:
- `http://localhost:5173/` for the textbook catalog
- `http://localhost:5173/calculus-volume-1/3-1-defining-the-derivative` for the live prototype

### Verification Commands

```bash
bun --bun run typecheck
bun test
bun --bun run build
```

## Architecture

```text
src/
  data/
    catalog.ts              # Authoritative OpenStax Vol 1-3 chapters, slugs, and status stubs
  lib/
    router.tsx              # Lightweight History API client router
    theme.tsx               # Dual-theme switcher ('drafting' | 'chalkboard')
  styles/
    themes.css              # Semantic UI + math color/typography tokens per theme
    global.css              # Responsive layout and interactive canvas styles
  visualizations/
    registry.ts             # Maps visualizationId -> React.lazy component chunk
    shared/                 # Shared SVG transform, adaptive PlotGrid, & 3D projection engine
    <topic>/                # Self-contained visualization + pure math + unit tests
  pages/
    HomePage.tsx            # Volume browser and section index
    SectionPage.tsx         # Multi-exhibit visualization stage or stub blueprint
```

### Adding a New Visualization

1. Create a folder under `src/visualizations/<topic>/` with pure math helpers (plus `.test.ts` unit tests) and an interactive React component using CSS variables from `themes.css` (`--math-curve`, `--math-secant`, `--math-tangent`, `--math-area`, `--math-handle-*`).
2. Register the lazy-loaded component in `src/visualizations/registry.ts`.
3. Add its ID to `visualizationIds` on one or more sections in `src/data/catalog.ts` and mark `status: 'interactive'`.

## Homelab Static Hosting (Caddy)

`bun run build` outputs a standalone static bundle in `dist/` with no backend or authentication dependencies. To serve it from Caddy on a custom subdomain with SPA route fallback:

```caddyfile
calc.example.com {
    root * /srv/openstax-visualizations/current
    encode zstd gzip
    try_files {path} /index.html
    file_server
}
```

## Attribution & License

- Code in this repository is licensed under the [MIT License](LICENSE).
- Textbook structure and section references align with OpenStax *Calculus Volumes 1–3* (CC BY 4.0).

## GitHub Pages Hosting

The GitHub Actions workflow builds the site for `/openstax-visualizations/` and
publishes `dist/` to GitHub Pages on pushes to `main`. In repository Settings →
Pages, set the deployment source to **GitHub Actions**. The workflow creates
an entry point for each catalog route so direct links and refreshes work on
GitHub Pages. For a different repository name or a custom domain, update the
`--base` argument in `.github/workflows/pages.yml`.
