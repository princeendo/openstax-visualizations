# Repository Instructions

## Project Overview

This repository builds intuition-first interactive web visualizations for OpenStax Calculus Volumes 1, 2, and 3, packaged as a static web app ready for homelab Caddy hosting.

## Local Commands

Use `bun` locally (`--bun` runs package binaries under Bun's runtime even when system `node` is unavailable):

- `bun install --ignore-scripts` (or `bun install`) — install dependencies
- `bun --bun run dev` — start local Vite dev server
- `bun --bun run typecheck` — run strict TypeScript check (`tsc --noEmit`)
- `bun test` — run unit tests
- `bun --bun run build` — typecheck and build static production bundle into `dist/`

## Design & Engineering Rules

- Prioritize direct manipulation on the canvas and conceptual "aha!" intuition over calculator-style input forms.
- Keep semantic math design tokens (`--math-curve`, `--math-secant`, `--math-tangent`, `--math-area`, `--math-handle-*`, etc.) synchronized across all themes in `src/styles/themes.css`.
- Store each visualization module in its own directory under `src/visualizations/<topic>/` and register it in `src/visualizations/registry.ts` so overlapping OpenStax sections across volumes share one implementation.
- Commit and push completed, validated work to `origin` as needed, unless the maintainer directs otherwise.

<!-- BEGIN AGENT PROFILE BOOTSTRAP -->
<!-- SOURCE SHA256: d5a06d5c885fcd56aa5e3fed2e790cbb82b0e67ccdbb8f47e2c470763e7c8825 -->
## Agent Profile

Before substantial planning or implementation:

1. Read `README.md`.
2. Read `docs/agent/PREFERENCES.md`.
3. Read relevant architecture or subsystem documentation.
4. Read `docs/agent/DECISIONS.md` before reconsidering established design choices.
5. Consult `docs/agent/LEARNINGS.md` when useful, but treat it as non-authoritative.

Small and obvious tasks do not require exhaustive repository reading. Explicit current-task instructions override standing preferences. Repository requirements, contracts, documented decisions, and repository-specific preferences override global defaults.

If documented preferences reasonably answer an ordinary engineering question, use them instead of asking again. Ask about ambiguity that is materially consequential, destructive, expensive to reverse, architecturally significant, or genuinely unresolved.

### Preference Learning

- Apply the maintainer's answer to the current task first.
- If a clarification is likely to recur, check whether it is already documented.
- Record an apparently reusable but unconfirmed preference in `docs/agent/LEARNINGS.md` with scope, confidence, context, and likely future value.
- Do not promote weak or one-off evidence into authoritative preferences.
- Record significant project decisions in `docs/agent/DECISIONS.md`, not in the learnings queue.
- Promote repeated or explicitly confirmed repository preferences into the local section of `docs/agent/PREFERENCES.md`.
- Propose cross-repository preferences for conservative review in the canonical agent-profile repository; do not silently mutate global preferences.

When the `agent-profile` command is available, `agent-profile check .` is safe during read-only work. Run `agent-profile sync .` only when repository edits are authorized. The committed snapshot remains authoritative for this repository when the command is unavailable.
<!-- END AGENT PROFILE BOOTSTRAP -->
