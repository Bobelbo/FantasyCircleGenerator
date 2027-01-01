# Animation engine and persistence

- Added optional Pulse target and bearing. Missing target uses scale. Saved seconds, phase and reverse retain their original precision and interpretation.
- Rotation adds to Spin. Offset uses parent coordinates before Orbit. Opacity multiplies Flash and parent opacity and preserves weave crossings. The scene and attachment resolver share the local transform.
- Local loading and editable SVG reopening share target-specific validation. Signed rotation and offset are accepted. Scale stays positive and opacity stays within 0–100.
- Verified 48 tests across core, storage and SVG weave with `node_modules/.bin/vitest run src/core src/storage src/svg/weave.test.tsx`. TypeScript passed with `node_modules/.bin/tsc --noEmit`. Browser playback and file picker checks belong to integration.
