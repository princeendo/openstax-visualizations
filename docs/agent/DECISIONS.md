# Project Decisions

This document records significant architectural and project decisions. It is authoritative for decisions that remain current. Do not record trivial implementation choices.

## Entry Template

### YYYY-MM-DD: Decision title

- **Decision:** What was decided.
- **Context:** The problem, constraint, or trigger.
- **Rationale:** Why this choice best fit the available evidence.
- **Consequences:** Important tradeoffs, follow-up work, or constraints.
- **Alternatives considered:** Material alternatives and why they were not selected.

## Decisions

### 2026-11-26: ADR-001 — Pure static client-side SPA (TypeScript + Vite + React + KaTeX)
- **Decision:** Build the visualization suite as a pure static single-page application using TypeScript, Vite, React, SVG/Canvas 2D, and KaTeX, executed locally via Bun (`bunfig.toml`) with standard `package.json` scripts.
- **Context:** Visualizations must feel tactile and immediate at 60 FPS and deploy cleanly to the maintainer's homelab via Caddy without backend runtime overhead.
- **Rationale:** Client-side rendering provides zero-latency pointer dragging and animation, requires zero per-user server CPU/RAM on the mini PC, and produces a portable `dist/` bundle suitable for immutable Caddy static releases.
- **Consequences:** All mathematical evaluation and rendering happen in the browser; routing uses standard History API paths requiring SPA fallback (`try_files {path} /index.html`) in Caddy.
- **Alternatives considered:** Python + Streamlit + Plotly (used in `math_visualizations`), rejected because server round-trips and widget reruns hinder continuous direct manipulation on canvases.

### 2026-11-26: ADR-002 — Dual-Theme Studio (`drafting` default + `chalkboard` dark mode)
- **Decision:** Finalize on **Option D (Dual-Theme Studio)**: Illuminated Drafting Table (`drafting`) as the default light theme and Dark Studio (`chalkboard`) as a first-class header toggle, driven by `data-theme` on `document.documentElement` and semantic CSS custom properties. Retired the candidate `museum` theme and temporary `/design-lab` evaluator after maintainer review.
- **Context:** The maintainer tested all three candidate aesthetics (`drafting`, `chalkboard`, `museum`) live in `/design-lab` and approved the dual-theme editorial + dark-studio pairing.
- **Rationale:** Separating semantic math tokens (curve, secant, tangent, area, handles, grid) from UI chrome tokens keeps visualizations legible and inviting in daylight reading (`drafting`) while making 3D scenes and projection shine in dark mode (`chalkboard`).
- **Consequences:** Visualization components must read semantic math CSS tokens (`--math-*`) rather than hardcoding hex colors, and keep `drafting` and `chalkboard` synchronized in `src/styles/themes.css`.
- **Alternatives considered:** Single light or dark theme only; Playful Science Museum (`museum`) theme (retired after evaluation).

### 2026-11-26: ADR-003 — Unified OpenStax Vol 1–3 catalog with shared `visualizationId` registry
- **Decision:** Store the complete OpenStax Calculus Volumes 1–3 table of contents in `src/data/catalog.ts` and map sections to visualization components through `src/visualizations/registry.ts`.
- **Context:** OpenStax Calculus Volumes 1, 2, and 3 share overlapping chapters (e.g., Vol 1 Ch 5–6 and Vol 2 Ch 1–2; Vol 2 Ch 7 and Vol 3 Ch 1).
- **Rationale:** Decoupling textbook section metadata from visualization IDs lets overlapping sections reference the exact same interactive module without duplication while preserving accurate volume-specific OpenStax links.
- **Consequences:** Catalog integrity tests validate that every referenced `visualizationId` exists in the registry and every section has unique slugs per volume.
- **Alternatives considered:** Duplicating components per volume/section directory.

### 2026-11-26: ADR-004 — Defer Three.js until the first 3D Calculus 3 visualization
- **Decision:** Keep initial dependencies limited to React, React DOM, and KaTeX, deferring `three` (`@types/three`) until a Calculus Volume 3 3D module is built.
- **Context:** The initial milestone focuses on the catalog, dual-theme studio setup, and 2D Secant → Tangent & Local Linearity visualization.
- **Rationale:** Matches maintainer preference to add heavyweight dependencies only when an immediate use case requires them, keeping initial bundles fast and clean.
- **Consequences:** 3D dependencies will be added cleanly alongside the first multivariable/vector visualization (superseded by ADR-005).
- **Alternatives considered:** Pre-installing Three.js and React Three Fiber in the empty scaffold.

### 2026-12-01: ADR-005 — Zero-dependency 3D SVG projection engine for Volume 3
- **Decision:** Build Calculus Volume 3's interactive 3D visualizations using a shared zero-dependency right-handed Z-up 3D SVG projection utility suite (`src/visualizations/shared/projection3d.ts`, `Axes3D.tsx`, and `useOrbitCamera.ts`), superseding ADR-004's expectation to add `three`.
- **Context:** Volume 3 adds ~38 new sections spanning 3D vectors, quadric surfaces, space curves, surfaces $z = f(x,y)$, multiple integrals, and vector calculus—many requiring synced dual-pane 3D + 2D SVG views inside Dual-Theme Studio (`drafting` and `chalkboard`).
- **Rationale:** A lightweight painter's-algorithm SVG projector inherits semantic `--math-*` CSS custom properties automatically on theme switch, avoids WebGL context exhaustion across 131 section routes, combines seamlessly with 2D contour/slice subplots inside one responsive SVG `viewBox`, and keeps every lazy visualization chunk small (~15–20 kB).
- **Consequences:** Visualization modules use `project3D`, `sampleParametricSurface`, `sampleHeightSurface`, `Axes3D`, and `useOrbitCamera` instead of WebGL; `three` remains an optional future choice only if high-polygon shaded meshes or custom WebGL shaders are later requested.
- **Alternatives considered:** Installing `three` and managing dual WebGL + CSS theme synchronization across 25+ 3D scenes.
