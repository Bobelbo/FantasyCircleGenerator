# Approved eight-phase 2D editor roadmap

Use gpt-6.2-sol low for three agents with full shared roadmap. Work through all phases, check off progress in each role file as you go. See [spec](../superpowers/specs/2026-12-29-magic-circle-editor-design.md) for behavior. Current focus exclusively 2D editor, no animation, export, import, Library expansion, 3D, backend or workers. Retain all prior editor features including sticky drawing tools until Esc, polar-only fields, instant numeric edits, names and shortcuts.

1. Geometry tools. Arcs and rings, signed bend and rounded polygons, per-edge visibility, radial and stepped crossing stars with intersections, spirals, dots, nodes, live radius links.
2. Curves. Multi-point cubic paths, independent snapped points and handles, smooth and sharp joins, straight tangent extensions, asymmetric petals, leaves, ornaments.
3. Hierarchy. Nested groups, layer order, drag reparent, collapse, visibility, multi-select, pivot transforms and scale locks, subtree clipboard, safe dependency deletion, detach, history.
4. Repeat and Mirror. Reusable source, nested polar repeats with count, start, span, offset, scale and rotation. Repeat by host points, every/start/custom selection with persistent index fallback. Mirror axes and seam handling.
5. Appearance. Stroke, width, opacity, fill, inherited document styles and overrides, drag assignment, reset and width locks.
6. Text. Symbols, circular bands, spread/compact/fixed, alignment, size, spacing, fit, glyph collections, shuffle and individual replacements.
7. Static occlusion and weaving. Interior masks and show-through, adjustable gaps, fixed, directional and alternating crossings, self and nested weaving.
8. Verify editor workflows and 13 motif coverage. Test dense scenes, autosave, undo, clipboard, snapping, layouts and performance. Record limitations honestly.

## Roles and sequence

- Geometry owns src/core including paths, anchors, groups/repeats transforms, evaluation, and tests. Checkpoint geometry.md.
- Canvas owns src/svg including all rendering, gestures, handles, hit testing, multi-selection interactions, masks and static weaving engine, canvas tests. Checkpoint canvas.md.
- Editor owns src/editor/App.tsx, style.css, targetLabel.ts and new UI components. Build toolbar, tree and properties for all phases, including selection and all controls. Checkpoint editor.md.
- Coordinator owns src/contracts.ts, storage, session, clipboard, group/deletion commands, styles and glyph data/layout, integration and browser tests. See decisions.md. Only coordinator changes contracts. Communicate changes directly. Commit no git changes. Checkpoint after EACH phase before continuing. Do not wait for others' builds. Use tests scoped to your role meanwhile. No nested delegation.
