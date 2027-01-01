# Magic circle editor implementation

Build one desktop-first browser application. Start with a small working editor that can save and recover two independent circles. The [design specification](2026-12-29-magic-circle-editor-design.md) defines the full 2D release and its acceptance checks.

## First working version

1. Start on Home and click Library. Use the empty preview to name and create two documents in separate closable tabs. Assign IDs on confirmation.
2. Start at the single fixed anchor. Keep the first shape pinned. Toggle the optional polar grid with G or the button. Draw a circle and a line. Snap one endpoint to a numbered rim point. Move and resize the circle and verify the endpoint follows. Reject a link that would create a dependency cycle.
3. Turn the circle into a guide and hide it. Verify the link still works. Undo a drag in one tab without changing the other.
4. Close the window after both tabs show **Saved**. Reopen at Home, click Library and check that both drawings, the attachment, active tab and views return. Undo histories start fresh.

This exercises the document, geometry, rendering and saving code before adding the full tool palette. Continue with the [release milestones](2026-12-29-magic-circle-editor-design.md#implementation-milestones) once this works.

## Stack

| Area | Choice | First use |
| --- | --- | --- |
| Application | Vite, TypeScript in strict mode, React | One client app with a tab bar, layer tree, canvas and properties panel |
| Controls | Tailwind CSS and Radix UI | Style the workspace and use accessible primitives for dialogs and menus as needed |
| Editing | Zustand and Immer | One workspace store with independent document sessions and immutable edits |
| Geometry | Plain TypeScript | Compute local transforms, anchors and paths on the main thread |
| Drawing | Native SVG | Render the interactive canvas and generate standalone files |
| Persistence | Dexie over IndexedDB | Store local drafts, revisions and workspace state |
| Data validation | Zod | Validate saved and imported documents by schema version |
| Tests | Vitest and Playwright | Check geometry in isolation and recovery in a real browser |

Use a single source tree. Start with four folders under `src/` and split them only as features grow.

- `core/` owns document types, geometry and evaluation. Keep React, browser APIs and SVG markup out of this folder.
- `editor/` owns the React interface, commands, per-tab state and history.
- `svg/` converts evaluated geometry to SVG, handles pointer targets and owns file import and export.
- `storage/` owns database transactions, migrations, recovery and backups.

## Editing and rendering

Store authored values as versioned plain data. A node has a stable ID, local transform, geometry and optional references to other nodes. Keep the original anchor index even while a temporary fallback is active. Store one source group per Repeat. Generated occurrences and resolved positions are derived data.

Use one function, `evaluate(document, time)`, to resolve dependencies and return drawing primitives in paint order. Begin at time zero. Keep coordinates, curves, transforms and styles as data until the SVG layer converts them to elements. Use the same evaluator for preview and export. Render guides and selection handles separately from exportable artwork.

Start with React rendering the active tab's SVG. Keep pointer previews transient and commit one history entry per gesture. Use a bounded stack of immutable document snapshots per tab. Keep selection, viewport, playback time and undo history outside the artwork.

## Local recovery

Keep documents keyed by document ID and workspace records keyed by window ID. Store tab order, active tab and views separately from artwork. Queue writes per document after each edit. During long gestures or text entry, checkpoint the current draft at least once a second without adding undo entries.

Compare the expected revision and write the next revision in one transaction. If another window saved first, put the pending work in a recovery copy. Show **Saved** only after the latest queued revision commits. Keep failed edits in memory and offer retry and backup. Restore from committed data on startup. Follow the [recovery rules](2026-12-29-magic-circle-editor-design.md#local-saving-and-recovery) for window and tab closure.

## Later in the 2D release

- Test radial index fallback, repeated edits and nested transforms in Vitest. Use Playwright for multi-window conflicts, interrupted saves and SVG round trips.
- Validate editor metadata separately from SVG sanitization. Use a maintained sanitizer with an explicit allowlist before displaying imported content. Test ordinary SVG and editor SVG independently.
- Offer static SVG, animated SVG, transparent PNG and animated GIF. Prototype a curve attached to two independently moving hosts early. Compare intermediate frames and loop boundaries before choosing sampling limits. Leave animated intersections deferred.
- Run the [acceptance checks](2026-12-29-magic-circle-editor-design.md#acceptance-checks) against the completed editor.

## Path to 3D

Keep the first document format planar. Preserve group boundaries and local coordinates so a future Three.js renderer can place a whole circle on a tilted plane or separate groups in depth. Start that work by rendering an existing document from the same evaluated geometry. Add spatial transforms through a versioned migration when users can edit depth. True spatial attachments will need additional geometry rules.

Skip Three.js, Web Workers, WebAssembly and a backend in the first implementation. Profile representative circles before moving expensive calculations off the main thread. Plain input and output data keep that option open.

## Playback, SVG and library previews

The library renders visible animated previews through the editor’s SVG layers at up to 60 Hz. Suspend offscreen previews with IntersectionObserver. Use requestAnimationFrame for editor playback, capped at 144 Hz. Keep the editor viewport fixed and allow panel and library scrolling. Fit a centered square to the visible paint. Suppress guides, selection, hit targets and grid. The three-dot button appears on hover or keyboard focus and remains accessible on touch. Restrict its dialog to preview, rename and confirmed deletion.

Omit the evaluation time for the authored resting pose. Supply seconds for animation, including zero for the first playback frame. Resolve moving anchors before dependent geometry. Preview changes stay out of history and storage. Changing effects is an ordinary undoable edit.

Animated SVG uses native repeating transform, opacity and geometry tracks. Use linear rotation tracks for rigid branches. For sampled smooth motion start with 96 intervals per shortest period and refine moving positions and curve controls at interval midpoints. Bound the common cycle at 60 seconds, smooth interpolation at 1,920 intervals and work at 180,000 instance samples. When Fixed frame rate is enabled, sample discrete SVG values at the selected 24–240 Hz cadence. Offer an explicitly synchronized eight-second export copy when timing exceeds the limit. Preserve the source document. Static SVG always uses the resting pose. Defer moving intersection tracking and warn about joined crossings. Both files include versioned editor metadata. Reopen only validated metadata as a new copy and discard the supplied SVG markup.

See [Animation controls](animation-controls.md) for the signed rate conversion, Pulse targets and persistence requirements.

[Compact animated SVG and playback](compact-animation.md) governs motion optimization and verification.

## Randomize All

Expose only Stages, Complexity, Movement and Seed. Weight every design family by position while allowing outliers. Favor more independent moving parts over faster spins. Follow the [random circle generation specification and Codex goal](../../release/generator.md) for seeded editor previews, editable stages, motion budgets and transactional replacement.


## Transparent GIF

Encode locally with gifenc using a shared palette, transparent index zero and disposal method 2. Keep the canvas centered with a fixed size across all frames. Use the same playback geometry and cycle as the editor. Round total time to centiseconds and distribute delays across the loop, omitting the duplicate end pose. Target 25 fps by default and limit fixed playback to 50 fps. SVG remains the editable format.

For independent spins and orbits, reduce the common GIF cycle using rotational symmetry and complete radial repeats. Preserve the authored speed and cadence. Use the same renderer for PNG, GIF and the live preview. At density d editor units per pixel, take the maximum absolute visible extent plus stroke padding, divide by d, round up and add a clear pixel on each side. Double this integer half-size. Translate to the integer midpoint and scale by 1/d. Index ordered alpha thresholds relative to this midpoint. Keep reduced palettes independent of the scene. Refuse dimensions above 2048 rather than rescaling. Compare decoded center crops across sizes in browser tests.

For transform-only animation without weave cuts, cache paths, glyph positions and mask membership. Draw each frame on the same canvas with updated transforms to avoid retaining decoded SVG documents. Use the SVG renderer for deforming geometry and weave cuts.

## Supersampled pulse preview

For independent radial scale pulses, cache each supported moving shape at twice its peak device-pixel dimensions. Apply rotation and scale through compositor transforms. Keep static runs in SVG paint order. The editor follows display callbacks up to 144 Hz and thumbnails remain capped at 60 Hz. Retain native SVG for complex masks, unsupported shapes, more than 24 moving instances or excess texture area. Sustained slow callbacks or high update cost switch the preview to the same point on its native timeline. Exports are unaffected.

With a local preview running, use `node scripts/benchmark-preview.mjs /path/to/Autogen4.svg http://127.0.0.1:5173/` on the target display. The script measures browser callbacks and changes in the first pulsing layer over eight seconds. These are not measurements of physical scanout.
