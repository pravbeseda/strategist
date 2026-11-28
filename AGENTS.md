# Agent instructions

Strategist: The Art of Governance — a turn-based state-development strategy game built with TypeScript, PixiJS and Angular, wrapped by Electron and Capacitor, in a pnpm workspace.

## Plans and decisions

Design decisions and their rationale live in the task plans under `.github/tasks/`. Read the current plan before changing structure, tools or data formats, and update it in the same pull request when a decision changes.

## Working principles

- **Progressive JPEG:** each step adds one new element to the simplest working game. Build exactly what the agreed step names.
- **Strict architecture:** the import rules in `.dependency-cruiser.js` are the contract. `packages/core` imports nothing outside itself; renderers and apps depend inward on the core.
- **Quality gates:** `pnpm check` runs every gate CI runs; keep it green before every push.

## Conventions

- Everything in the repository is English.
- Workspace packages are consumed as TypeScript source, with no build step: `exports` point at `src/index.ts`, relative imports carry the `.ts` extension, type-only imports use `import type`.
- Tests live in each package's `test/` directory with their own `tsconfig.json`, so library sources compile without test or Node types.
- Map and scenario files in `data/` are generated: change the tables in `tools/map-pipeline/maps/` and run `pnpm --filter @strategist/map-pipeline build`, never edit the output. The first run downloads Natural Earth into an ignored cache.
