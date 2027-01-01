# Integration
Baseline 20 unit tests, 7 browser workflows. npm test, npm run build and CHROMIUM_PATH=/tmp/chromium npm run e2e -- --workers 1. Check progress.md and role files. First step is coordinating shared types and editor state.

Schema extended for radial shapes, cubic paths, hierarchy, repeat, appearance, text and weaves. Session supports multi-selection. Added src/appearance.ts. Next implement shared commands and text layout. Geometry supplies matrixFor, scene, outline, makeRadial, makePath and transformPoint/inversePoint.

Lettering now provides layout, fit, choices, unmatched and symbols. Unicode requires font coverage. Decorative collections lack phonetic mappings by design. Add tests for persistence and text. Next shared commands.

Commands implemented for group, ungroup, multi-transform, reorder, visibility, cascade deletion, detach, subtree clipboard and style preservation. Next verify UI integration and refine coordinate conversions on reparent. Occurrence field added in Anchor and storage per agent coordination.

Browser verification uses production preview to isolate checks from parallel edits. e2e/composition.spec.ts and recovery.spec.ts passed. Verified grouping a petal and leaf, Repeat and copy, rotation, scale, visibility, reopen, nested Mirror, point repeats, interval/custom choices, guide cascade/cancel/undo. Updated guide selector to distinguish new visibility button. Next validate reparent, detach with point-based repeats, 13 benchmark constructions and full suite.

Second suite passed 14 Chromium workflows, including pixel sampling of weave gaps, all three tool tests and fixed-position guide detachment through reopening. Added all 13 inventory-based scene fixtures in src/editor/motifs.test.tsx, testing editable primitives, transforms and SVG markup. These are structural approximations rather than pixel comparisons. Added reparent and occurrence handling. Dense nested scenes have a 20,000 instance preview safeguard and 1,500 snap marker limit.

The isolated browser motif test opens 13 generated editable constructions and changes a radius in each. Verified rendered contact sheet. These exercises track the element inventories in resume.md section 12. They are not exact redraws or pixel comparisons. Next run the full production-preview suite including the new drag reparenting test. Checkpoints updated by all three agents.

## Final checkpoint

All eight stages complete. npm test passed 57 tests. CHROMIUM_PATH=/tmp/chromium npm run e2e -- --workers 2 --timeout 45000 built the production app and passed 17 tests including drag reparenting. The rotated circle check measures its transformed center and radius. See [the 13 rendered fixtures](motif-check.png). No outstanding test failures. Vite reports a chunk above 500 kB. Text relies on local Unicode font coverage. Weaving samples curves and excludes glyph outlines. Seam merging covers coincident straight segments.

## Motion, SVG and library follow-up

- The editor supports Spin, Orbit, Pulse and Flash on layers and groups. Playback evaluates transient motion in src/core/motion.ts. Stop or Escape restores the resting editor. The controls live in src/editor/Motion.tsx and App.tsx.
- src/svg/export.tsx writes native SVG tracks and versioned metadata. src/svg/reopen.ts reads only supported editor metadata into a separate document. Selection exports detach external hosts at rest. No animated intersection tracking. Moving crossings fall back to joined strokes. Animation export bounds and sampling limits are in the implementation spec.
- Library thumbnails and the rename dialog use the full SVG renderer via src/svg/ArtworkView.tsx. The three-dot menu appears on hover, keyboard focus or touch. Edit geometry only in the editor.
- Browser checks in e2e/motion.spec.ts exercise both downloads, editable restore, direct and image playback, plus a cubic attached to two invisible guides with independent periods. Check the loop seam and sampled positions when changing transform composition.
- Final verification passed 62 unit tests, the production build and 20 Chromium workflows.

## Rendering performance and display cadence

src/svg/clock.ts schedules from elapsed time, up to 144 Hz in the editor and 60 Hz for visible library previews. src/svg/Playback.tsx groups repeated branches for compositing. Rotation.tsx builds native rotation tracks, and live.ts updates moving attachments in place. Export defaults to interpolated playback with optional discrete sampling from 24 to 240 Hz. The editor viewport is fixed, with scrolling inside the side panels and library. Tab removal now waits for workspace persistence.

Performance check used Chromium at 60 Hz with a 72-copy rotating group of nine petals per copy and a linked circle. Main-thread work per playback frame measured 3.66 ms median and 4.78 ms at the 95th percentile on one run. This excludes GPU presentation. Physical 144 Hz presentation has not been tested. Dense crossings and masks can require the full evaluator.

## Lettering playback

A rotating Band can be a single scene item containing many glyphs. src/svg/Playback.tsx gives eligible lettering its own composited layer even below the dense-scene threshold. The editor and animated library tiles share the playback component. src/svg/clock.ts tolerates early display callbacks while preserving its accumulated deadline.

Chromium at 1920 × 1200 displayed 10 and 20 fully visible cards, each with 72 glyphs on an eight-second spin. Over 2.5 seconds per case, all cards updated around 60 times per second. The 95th percentile callback intervals were 16.7 and 16.8 ms respectively. This measures browser callback cadence and applied layer transforms, not physical GPU presentation. Independent animated links, masks and compound effects can cost more.

## Continuous band rotation

Eligible lettering layers use a linear Web Animations transform on the composited HTML wrapper, driven by the browser timeline. src/svg/clock.ts detects when callbacks exceed the cap and uses a whole refresh stride on faster screens. Retain the elapsed time when pausing or scrolling out of view. The eight-second spin test covers both surfaces. A separate Chromium trace during a 260 ms simulated main-thread stall captured distinct presented images in both the editor and library. The exact user document was unavailable.

## Static masks and spinning bands

Test 3 reproduced roughly 4 frames per second because static weave intersections and occluders were recomputed on every tick. For independent top-level spinning bands, apply the turn to the paint group inside the static mask. The animated exporter emits that native rotation in one render and bounds each glyph's full sweep. Keep the existing evaluator when another shape depends on the moving band or the band itself participates in weaving. A bounded cache reuses sampled local curves across transformed instances.

The local Chromium recheck recorded 143 editor callbacks and 145 library callbacks over 2.4 seconds each. The downloaded animated file retained all 12 masks, with the glyph at 0°, 45°, 90° and 0° at 0, 1, 2 and 8 seconds. The regression fixture uses synthetic text and a woven star.
