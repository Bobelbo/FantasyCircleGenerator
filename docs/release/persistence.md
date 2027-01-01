# Persistence goal

Implement src/storage and tests. Persist independent drafts, tabs, active view and recovery in Dexie. Serialize writes, check revisions, preserve conflicting edits and surface failures.

Follow [shared instructions](README.md). Target gpt-6.2-sol with low reasoning.

## Checkpoint

Implemented the first editor storage contract in `src/storage/index.ts`. Dexie transactions persist versioned drafts and window records, ordered writes check revisions and create recovery copies on conflict, and Web Locks skip live windows during recovery. Zod validates snapshots, including dormant anchor positions.

All five tests in `src/storage/index.test.ts` passed with `vitest run src/storage`. Strict TypeScript checks passed for storage. The full project check awaited `src/editor/App.tsx` at this checkpoint. The lead owns browser verification of reopening both tabs. No storage blockers.

## Editor milestone

Read the [shared roadmap](roadmap.md) for all features and active scope.
