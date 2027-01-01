# Canvas goal

Implement direct manipulation, rendering and snapping in src/svg/Canvas.tsx.

## Editor milestone

Read the [shared roadmap](roadmap.md) for all features and active scope.

## Checkpoint

Implemented the Polygon tool in `src/svg/Canvas.tsx`. Six sides by default, evaluated vertices and midpoint targets, first-vertex resize handle, and live radius snapping for circles and polygons. An existing center can host a concentric shape. Radius gestures exclude the edited shape and targets within one unit of the center. Cycles are blocked. Free resizing removes the radius link. Rotated line ends use inverse rotation for direct edits. Snap labels share the editor's layer and point names.

Strict TypeScript passed. A Chromium check using Vite and Playwright drew a 120-unit guide and concentric hexagon, verified the numbered snap tooltip and 13 polygon anchors, resized the guide to 152 and confirmed the linked polygon followed, then dragged the polygon handle to a fixed radius of 79. Coordinator owns combined regression, undo, and reopening checks. No canvas blockers.
# Canvas progress

- [x] 1. Added radial tools, custom edge outlines, indexed star snaps and live radius gestures. Core APIs pending integration.
- [x] 2. Path click-drag creates a cubic. Shift-click appends a point. Added independent snap and tangent controls, smooth mirroring, Petal and Leaf rendering.
- [x] 3. Scene hierarchy, transformed handles, additive selection and multi-drag via transformed(). Child creation follows selected group or sibling parent.
- [x] 4. Repeat and mirror instances rendered from scene. Hits select the source and handles use the clicked occurrence. Snapping uses primary occurrences pending persistent target support.
- [x] 5. Resolved paint and width locks per occurrence. Separate selection and hit strokes preserve authored colors.
- [x] 6. Symbol and Band use lettering.layout for positioned, editable choices. Uses browser serif fallback per available glyph.
- [x] 7. Added document-space interior masks, branch exemptions, fixed/directional/alternating pair rules and self gaps. Nested rules compare branches. Curved crossings use SVG path samples.
- [x] 8. `npx vitest run src/svg` passed all five tests, covering fixed, alternating, directional, self and nested weaves, masks, show-through, width/spacing locks and a dense 144-copy motif. `tsc --noEmit` passed. Verified SVG crossing pixels using librsvg [255,0,255,0,255]. Browser smoke test e2e/weaving.spec.tsx handed to coordinator. Ctrl/Meta-click toggles point placements, and anchors include occurrence keys. Repeated straight segments coincident within 1e-6 units are drawn once per source. Arbitrary coincident curved seams and glyph outline crossings remain approximate or unsupported. Motif acceptance and save workflows tracked by coordinator.
- Dense scene follow-up. Added truncation notice, limited overlays to 1,500 markers near the pointer in dense scenes, and memoized drawable layers so pointer hover avoids repainting unchanged instances.
