# OpenStax Calculus Visualizations

Playable, intuition-first web visualizations mapped section-by-section to the OpenStax Calculus sequence:

- [Calculus Volume 1](https://openstax.org/details/books/calculus-volume-1)
- [Calculus Volume 2](https://openstax.org/details/books/calculus-volume-2)
- [Calculus Volume 3](https://openstax.org/details/books/calculus-volume-3)

The goal is **geometric and conceptual intuition**—letting students poke, drag, zoom, and build mental models of how concepts fit together rather than filling out calculator forms.

## Current State

- **Full OpenStax Vol. 1–3 Catalog (`131` sections across `20` chapters):** Browseable by volume, search term, or status (`Live`, `Next Up`, `Planned`), with deep links to matching OpenStax pages.
- **Playable Starter Visualization (`§2.1` & `§3.1`):** *Secant → Tangent & Local Linearity*—drag points $P$ and $Q$ directly on the curve, animate $h \to 0$, zoom up to `40×` to watch smooth curves flatten into lines, and test where differentiability breaks on $|x|$.
- **Dual-Theme Studio:** Warm editorial **Drafting Table** default with a first-class **Dark Studio** header toggle sharing synchronized semantic math tokens.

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
    registry.ts             # Maps visualizationId -> React component
    secantToTangent/        # First interactive module + pure math unit tests
  pages/
    HomePage.tsx            # Volume browser and section index
    SectionPage.tsx         # Live visualization or intuition stub blueprint
```

### Adding a New Visualization

1. Create a folder under `src/visualizations/<topic>/` with pure math helpers (plus `.test.ts` unit tests) and an interactive React component using CSS variables from `themes.css` (`--math-curve`, `--math-secant`, `--math-tangent`, `--math-area`, `--math-handle-*`).
2. Register the component in `src/visualizations/registry.ts`.
3. Point one or more sections in `src/data/catalog.ts` to that `visualizationId` and mark `status: 'interactive'`.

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
