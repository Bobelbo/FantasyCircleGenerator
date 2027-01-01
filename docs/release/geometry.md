# Geometry goal

Implement src/core geometry and tests for circles, numbered rim anchors, line endpoints, guide visibility, movement, resize, index fallback and cycle rejection. Preserve the shared types.

Follow [shared instructions](README.md). Target gpt-6.2-sol with low reasoning.

## Checkpoint

Implemented the shared geometry interface in `src/core/index.ts`. Use `setCount` to preserve absolute dormant positions when the last rim point is occupied or contested. Hidden guides still supply anchors and drive live attachments.

All six tests in `src/core/index.test.ts` passed with `node_modules/.bin/vitest run src/core`. Strict isolated TypeScript compilation passed. No geometry blockers. The editor entry point was still under development during the full type check. Next, verify snapping, resizing, cycle rejection and hidden guides in the integrated editor.

## Editor milestone

Read the [shared roadmap](roadmap.md) for all features and active scope.

Implemented the active geometry milestone in `src/core/index.ts`. Polygon anchors follow the center, clockwise vertices, then edge midpoints keyed from 1001. Radius links use the distance to the evaluated target, including hidden hosts. A dormant radius link holds its target in world coordinates. Use `setCount` to preserve blocked links across count edits. Lines rotate around the resolved start after resolving both endpoints. Canvas and Properties can recover the authored end with `rotatePoint(end, start, -(rotation ?? 0))`.

All 12 tests in `src/core/index.test.ts` passed with `node_modules/.bin/vitest run src/core`. Full `node_modules/.bin/tsc --noEmit` passed at this checkpoint. No core blockers. The coordinator owns browser checks 14–16 for live snapping, undo, rename and recovery.

- [x] Stage 1. Radial defaults, geometry, outlines, signed quadratic bends and rounded joins, hidden edges, stepped stars with deduplicated crossings, arc and spiral anchors. All 12 original core tests passed. Live radius and count fallback retained.
- [x] Stage 2. Cubic source paths resolve independent knot attachments and relative handles. Endpoint extensions follow tangents. Petal and Leaf have separate side widths and a tip anchor. The editor maintains smooth-handle constraints while editing.
- [x] Stage 3. Parent hierarchy, pivot matrices, shift, rotation, scale, hidden/guide ancestry, world snapping and cross-parent anchor resolution. Original core tests and strict core type-check passed. Coordinator handles mutations and history.
- [x] Stage 4. Scene expands nested polar repetitions, radial-frame host placements, custom numbered fallback and mirrors. World snaps and matrixFor reference the first occurrence. Arbitrary duplicate-instance snap identities are outside this data model. Canvas handles seam composition.
- [x] Stage 5. Geometry supplies full composed affine matrices for style scaling and width locks. Paint resolution and SVG vector effects belong to coordinator and canvas. Added repeated snap identities with the expanded contract, superseding stage 4's first-occurrence limit.
- [x] Stage 6. Added Symbol and Band defaults, supplied source centers/radii and transforms to lettering. Text layout, glyph choice, fit and manual overrides are coordinator-owned.
- [x] Stage 7. Source paths expose compound rings with opposing winding, open edge runs and multi-cycle stars. Instance keys carry ancestry and copies for canvas masks and crossing rules. Static crossing and occlusion composition is canvas-owned.
- [x] Stage 8. Verified 23 core tests and 4 canvas tests with vitest, plus strict scoped TypeScript compilation. Regression coverage includes 3,456 transformed leaves sharing 12 sources, guard against recursive point hosts, explicit guide-detachment placements, blocked count links, host numbering across filtered repeats and saved occurrence targets. This checks geometry shared by the motif workflows. Browser motif coverage, undo/clipboard and persistence are validated separately by the coordinator. Scene expansion costs grow with the product of nested repeat counts.

Follow-up supersedes the early occurrence limitation. Missing numbered copies now borrow the last free slot or hold their previous position until their slot returns. Editor commits call preserveOccurrences and the canvas detects the 20,000-instance preview limit. Removed path knots also retain dormant links. Partial rings use the authored span.
