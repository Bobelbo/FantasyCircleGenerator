# Magic circle editor · 2D design

**Review draft · 29 December 2026 · Awaiting approval**

Create precise, intricate magic circles from small, reusable pieces. Attach a leaf to a petal, repeat that branch, reshape the flower, and keep the leaves attached. Save a circle locally or send someone one SVG they can play, resize, and reopen for editing.

[Implementation](implementation.md) · [Decisions to review](#decisions-to-review) · [Workspace](#workspace) · [Geometry](#geometry) · [Repetition](#repetition) · [Text](#text) · [Appearance](#appearance) · [Animation](#animation) · [Local saving](#local-saving-and-recovery) · [Library and SVG](#library-and-svg) · [Acceptance checks](#acceptance-checks)

## Decisions to review

The working design below records the conversation. **Proposed** marks choices that still need your review. The main ones concern partial exports, animation timing, and moving geometry.

| Question | Proposed default |
| --- | --- |
| Where does an exported branch sit in its own file? | Its local origin becomes the file center. When inserted, that center snaps to the chosen destination. |
| What happens if a typed letter has no matching rune? | Keep the letter visible and flag it for replacement. |
| Which exports are available? | Static SVG, animated SVG, transparent PNG and transparent animated GIF. Defer animated intersections in both preview and export. |
| How do motion effects repeat together? | Each effect loops continuously at its own period. Offer a shared loop duration with whole cycles for synchronized playback. |

### Intent and scope

The first release is a browser-based 2D editor with a local library. The visual benchmark is the ability to construct all 13 Rune & Reagent motifs from scratch. Focus on the visual vocabulary of circles, geometry, typography, layers and motion. Keep shapes precise enough to work without a visible grid. Compound designs already work by importing circles into circles.

The [research notes, section 12](../../../resume.md) and [illustrated atlas](../../../output/pdf/Rune-Atlas.pdf) are references. Use them to test the range of the tools. The user chooses the design and its meaning. Physical drawing methods, materials, spell mechanics, 3D, freehand sketching, online accounts, and collaborative editing are outside this first release. Sharing works through files.

### Approaches

| Approach | Benefit | Cost |
| --- | --- | --- |
| Preset slots for rim, insert and band | Quick start for familiar patterns | Unusual intersections and arrangements require extra presets. |
| Shapes with individual snaps | Precise, flexible attachments | Repeated edits become laborious and easy to misalign. |
| **Selected · shape tree with live snaps and reusable transforms** | Edit one branch and see every occurrence update. Nest groups, Repeat and Mirror. | Requires a consistent way to track anchors, dependencies, masks and draw order. |

The user chose **layout A** from the Emerald comparison. Split panels give long trees and detailed properties room to grow independently. A single stacked sidebar left more horizontal space but required scrolling between controls. Either panel can collapse.

## Workspace

Open on **Home** every time. Briefly introduce the polar grid editor for fantasy magic circles and magic circuits, local browser storage and reopening exported SVG files. Show a slowly animated example using the editor playback engine. Offer New circle and Tutorial on Home. Keep Open editor SVG in Library. The eight-step tutorial names a real autosaved drawing, introduces the grid, guides tool selection and drawing a circle and linked hexagon, then highlights Properties and Export. Allow users to exit without losing work. In Library, show real saved artwork previews and an empty **New circle** tile. Place “New circle” below the plus inside the tile. Clicking it asks for a nonblank name. Reveal each saved title over a darkened preview on hover or keyboard focus. On touch devices keep the title overlaid. The Magic Circle logo opens Home and the Library button opens Library. Both share the editor tabs’ active and hover styles. Cancel creates nothing. Open existing circles in their editor tabs without duplicating them. Keep resumed tabs accessible from the library. Render each thumbnail with the same geometry, grouping, styles, symbols and masks as the editor, fitted symmetrically around the origin. Exclude hidden layers, guides and editing overlays. Animate visible library cards at up to 60 Hz and suspend offscreen updates. Keep the editor viewport fixed, with independent scrolling inside panels. The library scrolls normally. Reveal the three-dot menu on card hover or keyboard focus, and keep it accessible on touch devices. The details dialog offers a read-only preview, rename and delete. All shape editing happens in the editor. Confirm permanent deletion by name. Remove deleted documents from the library and saved workspaces. Closing tabs never deletes artwork. Each tab has a close button. Closing the last editor returns to Library and preserves its saved drawing.

A blank canvas contains a single fixed center anchor, “Start drawing” and brief help. Never show sample artwork. Begin the first circle at that center or pin the first line's start there. Allow resizing and endpoint edits while keeping the origin fixed. Panning moves the view only. Later shapes remain movable. Preserve existing saved placements.

```text
Library  [ Emerald × ]  [ Diamond × ]  [ Gold · Saving… × ]

Library  /  Emerald              Undo   Redo       Play / Pause     Export ▾  
Layers              |  Shape tools   Guide mode   Grid   Repeat   Mirror   | Properties
▾ Emerald           |                                                      | Petal
  ▾ Repeat A        |                 Live SVG canvas                      | Anchor    Center
    ▾ Branch        |                                                      | Offset         0
      Leaf          |           Click a copy to edit its source            | Angle         0°
      Petal         |                                                      | Stroke      🔒 2
  ▸ Repeat B        |                                                      | Style    Inherit
  Rune band         |                                                      | Animation
```

- Select on the canvas or in the tree. The tree controls grouping and drawing order. Higher rows paint over lower rows. Drag to reorder or reparent. Changing paint order preserves attachments.
- Rename any node in the Layers tree, including shapes, guides, groups, Repeat and Mirror. Edit the Name field in the right Properties panel, double-click the layer name, or select it and press **F2** to edit inline. **Enter** or clicking away commits a nonblank name. **Escape** or an empty name restores the previous label. Treat each rename as one undo step.
- Show the new name in Properties and attachment references immediately. Allow duplicate names and show the parent path when needed to distinguish them. Links use stable IDs, so renaming never changes geometry or attachment targets. Preserve names on save, reopen and editable SVG transfer.
- Collapse either panel or both to enlarge the canvas. Remember panel state locally. Support zoom, pan and fit to view.
- Select a group and add a shape to place it at the group's center. On the canvas, choose a tool, click a snap point and drag to size the shape. A click accepts a default size. Circle, Polygon and Line remain active across placements until the user chooses another tool or presses **Esc** to return to Select. Keep the last shape selected. Each placement is independently undoable. Properties allow precise adjustments. Apply valid numeric changes immediately, including keyboard and spinner arrows, without waiting for Enter or blur. Ignore incomplete or invalid values.
- Ctrl-click or Shift-click selects multiple objects. Transform them together around a shared pivot. Count a selected descendant once when its ancestor is selected too.
- **Ctrl+Z** undoes and **Ctrl+Shift+Z** redoes. One drag, paste, style edit or cascading delete is one undo step. While typing, preserve normal text editing shortcuts.
- The polar grid starts off. Toggle concentric rings and radial spokes with the **Polar grid** button or **G** outside text fields. No Cartesian grid or axes. Set ring spacing and angular divisions. **Guide mode** stays on across new shapes until switched off. Each existing shape also has a Guide toggle. **Space** toggles guide visibility independently of creation mode. Hidden guides keep driving attachments. Only visible artwork appears in the exported image.

### What moves together

A group contains children with their own local positions, rotations and scales. Scaling Branch to 150% scales its leaf and lines together while their stored scales of 80%, 100% and 100% stay intact. Scaling one line changes just that line. Its attached leaf follows the endpoint and retains its size. Every property that scaling affects has its own lock, including stroke width and spacing. A locked property remains directly editable. Ancestor scaling respects the lock.

Apply locks in document units across the full chain of local, Repeat, ancestor and Pulse scales. A locked 2-unit stroke stays 2 units on both axes even under non-uniform scaling. For locked spacing, transform the host first, then lay out items at the stored distance along the transformed path. Locked dimensions retain their authored length along their transformed direction. Anchors still move with their host. Zoom and resizing the exported image scale the whole drawing normally. Use the same calculations in preview and export.

Each attachment records the moving node's chosen anchor, the target node and point, and the center that defines orientation. A stem can follow a petal tip even when the two occupy different layers. Prevent circular dependencies. Show the target while editing. Dragging to another snap point replaces the attachment, including a move to the main center.

**Distance** measures from the center for free placement. **Offset** measures from the chosen anchor for snapped placement. **Bearing** sets the outgoing direction clockwise from the top. At zero distance, remember the chosen direction for the next adjustment. Rotation turns artwork in place. The interface uses polar placement throughout.

**Line angle and length.** Click a start point with the Line tool and enter Angle and Length directly, or drag to set them. Measure clockwise from 12 o’clock in degrees. A line at 90° points right. Keep the angle and length fixed when the start follows a moving anchor. A snapped end instead derives both values from the two endpoints. Show a warning before either numeric edit replaces the end link. The start link remains intact. Use polar distance and bearing for free positions and offset and bearing from a snapped point. Never expose Cartesian coordinate fields.

**Rotation (°)** appears under **Properties → Transform** for circles, polygons and groups, including guides and the first pinned shape. For lines, Angle is the rotation about the start. Default to 0° with positive values clockwise. Rotate artwork and its snap points together about the local pivot (the center for circles and regular polygons). Keep the pivot fixed. **Bearing** controls placement, while **Rotation** turns the object in place.

Number circle rim points clockwise starting at 12 o’clock before rotation. With four points, setting Rotation to 45° moves points 1–4 to upper right, lower right, lower left and upper left respectively. The circle’s outline stays unchanged. Keep anchor indices stable so linked objects and path endpoints follow their chosen points. Apply changes live, including arrow adjustments, and preserve rotation through undo, save and reopen.

### Copy and paste

Use the header Copy and Paste buttons or Ctrl+C and Ctrl+V (Command on macOS). Text fields keep normal clipboard behavior. The layer clipboard works across editor tabs in the same window. Ctrl+C captures the selected subtree. Ctrl+V uses one destination rule. With the source still selected, paste a sibling. Select another group or Repeat first and the pasted node becomes its child. Selecting another primitive places a sibling beside that primitive. Paste gives the entire copied subtree fresh identities and remaps its internal connections. A copied Repeat has a new source and retains its own settings.

For a new destination, use its chosen anchor or its center by default. Preserve the branch's internal arrangement. The user can drag the new node to another anchor afterward. For same-parent duplication, retain the original external target while it remains valid. On changing parents, replace outside dependencies with local placements, keeping their relative positions.

### Deleting a dependency

Deleting a shape with dependents first converts it to a guide. When deleting that guide, show the number of affected nodes, counting indirect dependents once. Include dormant references. Offer three actions.

- **Detach and keep artwork** removes the guide and freezes directly dependent placements at their resting positions. Convert guide-driven repeats to explicit local placements and text bands to their own center and radius. Clear links to the deleted guide, including dormant ones. Preserve links between surviving nodes.
- **Delete guide and dependents** removes the guide and the entire dependent set.
- **Cancel** leaves everything unchanged.

An unattached shape or guide deletes normally. Undo restores the complete tree and all links in one step.

### How attachments survive edits

**Proposed** rules for cases where a target changes or disappears.

- Snap an outside object to one visible Repeat or Mirror occurrence and it follows just that occurrence. Put the object inside the source to repeat it everywhere. Save the source ID and the sequence of occurrence IDs so a nested target survives reopening.
- Each path point follows its own target. For example, two moving stars can stretch a curve between them. Its handles stay relative to their points. Straight extensions track the new tangents.
- Only computed anchors may remap by proximity. Recompute rule-based sets such as All tips or Every other tip from the current geometry. For an individually computed target that disappears, use the nearest unambiguous replacement of the same type. Leave it unresolved if there is no clear match.
- Keep the original reference for a user-picked anchor. If its index exceeds the new count, temporarily use the last remaining anchor of the same set if free. Resolve surviving indices first. For custom Repeat, a selected or explicitly excluded destination is unavailable. For attachments, an existing attachment takes priority. If multiple missing indices compete for the same free anchor, keep them dormant until the conflict clears. Never search backward for another free slot.
- If no fallback is available, hold an attached object or path point at its last position and omit the missing custom Repeat placement. Show temporary and dormant choices in Properties. Reevaluate on count changes and restore the original index as soon as it exists again, unless the user cleared or replaced it. Explicit deletion still follows the guide deletion rules.
- When moving an attached selection, recalculate Offset and Angle relative to an external target. If both ends of the attachment move together, apply the transform once. Reparenting keeps valid links and preserves the artwork's world position. Paste and import use the destination rule.

## Geometry

| Tool | Controls and behavior |
| --- | --- |
| Circle, ring and arc | Center, radius, start angle and span. Snap to the center, rim and evenly spaced rim points. Concentric circles can form bands. |
| Regular polygon | Choose side count, size, orientation and a single signed bend for all edges. Positive bows outward, negative inward. Keep corners fixed. Hide specific edges while retaining anchors. |
| Star | Choose point count, inner radius or a connection step for crossing stars. Expose outer tips, inner corners, edge midpoints and every distinct intersection. |
| Line and Bézier path | Set the point count. Place each point on a snap or polar grid location. Adjust incoming and outgoing handles for multiple changes in direction. |
| Petal, leaf and ornament | Build from curves and shapes. A petal has independently adjustable sides and a tip anchor. Mirror provides optional symmetry. |
| Symbol or single character | Choose a glyph, snap it to a point, and repeat or rotate it like any other node. |
| Detail tools | Construct ticks, spokes, rays, nodes, dots, concentric orbits, spirals and traces with shapes, paths and transforms. Supply a spiral with radius and turns. |

**Live radius snapping.** While drawing or resizing, drag a radius handle onto a snap point to link the radius to it. For circles, rings, arcs and regular polygons, the radius follows the distance from the shape’s center to that point. For polygons, measure to a vertex. Moving either the center or the target, or resizing the target’s host, recalculates the radius without changing the shape’s center attachment or rotation. Points on the resized shape follow the new radius. Hidden guides continue to drive the link.

Show the target and computed radius in Properties. Detaching keeps the current radius. Allow snapping to a different point or switching to a fixed numeric radius. Apply the existing cycle prevention, anchor fallback, undo and save rules to radius links.

**Polygon examples.** A square has four corner anchors and four edge midpoints in addition to its center. Midpoints track the bent edges. Hide the top and bottom and apply an inward bend for the hourglass. All remaining sides use the same metric. **Proposed** corner rounding gets one shared value. Use a line for two points and a regular polygon starting at three sides. A scaled square can serve as a rectangle or diamond.

**Curves.** A path can wind through any chosen sequence of points. Two handles per cubic segment allow an S bend. Smooth joins can be unlocked for sharp turns. **Extend start** and **Extend end** are independent lengths in SVG units, displayed as px and initially zero. Extensions run straight out along the endpoint tangent. In the three-point example, 5 px at the start and 20 px at the end leave the original two snap points in place.

## Repetition

A Repeat owns one implicit source group that can contain any number of sibling shapes or groups. Adding or pasting into the Repeat adds a child to that source group. Any visible instance selects that same source. Editing a leaf changes all occurrences. Copying a branch inside the Repeat gives it a sibling, and each occurrence now contains both branches. To make variations across sets, duplicate the entire Repeat. A copied 12-branch Repeat at 70% produces a smaller aligned set of 12.

**Around center.** Set center, count, span, start angle, offset, scale and rotation. A full turn with three instances places them 120° apart. The source counts once. Duplicate that Repeat and rotate it 60° for Emerald's second flower.

**On snap points.** Select an attached leaf and choose Repeat on snap points. Preview all matching points on its host. Otherwise pick a shape and a set of tips, intersections, corners or midpoints. Choose Every and Start at, or Ctrl-click individual points to toggle them. Expose the result count. The offset and orientation apply in the host's polar frame at each point.

For manual selections and exclusions on numbered anchor sets, store the host, anchor type and one-based index. Number regular radial anchors clockwise from the host's start, before applying transforms. A selection follows its index even when the angle changes. On an eight-point star, tip 2 sits at 45° from the start. With ten tips it moves to 36° and stays selected. When ten tips become six, a selection of tip 10 temporarily uses tip 6 if free. If both 6 and 10 were selected, only 6 renders and 10 stays dormant. In either case, restoring ten tips restores the original selection. Deduplicate coincident placements for rendering only. Keep all stored choices.

**Mirror.** Mirror is a tree transform. Place axes through the center and edit the source sector. Three equally spaced axes reflect one 60° sector across the other five. Prevent a doubled stroke along a shared seam. A single petal has no automatic mirror constraint.

## Text

Offer single characters on anchors and **circular bands only**. A point on a star can hold a repeated character. A circle, including a guide circle, supplies a band's center and radius. Glyphs read from the center with their tops pointing outward. Manual rotation can reverse the reading orientation. Rotating the artwork carries the lettering with it.

| Mode | What the editor does |
| --- | --- |
| Spread · default | Space the supplied characters evenly around 360° or any chosen span, such as 90°. Avoid duplicating the first character at the seam. |
| Compact | Fit as many characters as possible at the chosen size and minimum spacing. Repeat a message or generate filler. |
| Fixed spacing | Place the message once with the chosen spacing. Align it at the start, middle or end of the arc. |

Rotate the band to position its arc. Show overlap in preview and keep the chosen size until the user changes it or presses **Fit to arc**. That command shrinks the glyphs enough to fit. Keep the message and chosen span intact.

Group glyphs by tradition. Include Norse, Old English, Celtic, Egyptian, tarot, folk and witchcraft-inspired collections. Distinguish letter or sound correspondences from purely decorative symbols. A typed message randomly chooses from matching glyphs in the selected traditions for each letter. One selected tradition limits the pool. Users can replace individual glyphs. Filler may use the whole chosen pool. Save actual choices, preserve unchanged letters and manual replacements, and let **Shuffle** reroll generated choices. **Proposed** show an unmatched letter as itself with an editor warning. Use original or appropriately licensed outlines that work on the recipient's device.

## Appearance

Every node starts on **Inherit**. A named style can be picked in Properties or dragged onto a tree node. Explicit child styles persist. Manual property overrides win individually. Reset to inherited clears the relevant override. Updating a named style updates all uses in the current circle.

| Example style | Color | Opacity | Stroke |
| --- | --- | ---: | ---: |
| Main arrangement | White | 100% | 3 px |
| Special symbols | Green | 100% | 2 px |
| Inner matrix | Pale green | 35% | 1 px |

Library styles become local copies in each document. Preserve original SVG image colors until a tint is selected. A named style can set tint and opacity. Clearing tint restores the source colors. **Proposed** preserve both styles under distinct names on an import collision. Resolve inherited opacity per painted shape once to avoid multiplying it down every level.

### Occlusion and weaving

**Hide lines beneath** uses the shape's interior to mask lower artwork in its own group. Add lines or branches to **Show through** in the tree to exempt them. Moving Diamond's octagon reveals the underlying geometry again. Keep masks transparent so the background can change.

Crossings default to **Joined**. Select X and Y, or X, Y and Z together, and apply a rule. A nested weave keeps its internal rule. Its parent evaluates crossings between its direct children. A rule on X–Y followed by a rule on (X–Y)–Z changes the crossings with Z while preserving X–Y. Support self-crossing paths such as a pentagram.

| Rule | Outcome |
| --- | --- |
| Alternate / Flip | Follow each path over and under successive crossings. Flip swaps the starting state. For an odd closed sequence place the break at the chosen start. |
| Left goes under / Right goes under | Use travel direction at the crossing. Show a direction arrow. A stroke crossing from right to left passes underneath for Left goes under. Rotation preserves the choice. |
| X over Y / Y over X | Store the selected pair and winner independently of layer order. |

An adjustable gap interrupts only the lower stroke. **Proposed** use the authored path direction and a stable reference path for each pair. Treat tangencies and shared endpoints as joins. When alternating constraints conflict, keep a deterministic break and mark it in the editor. Recalculate gaps when the user edits the resting geometry. Animation playback does not recalculate crossings.

## Animation
See [Compact animated SVG and playback](compact-animation.md) for optimization requirements and benchmarks.


[Animation controls](animation-controls.md) defines the rate fields, Pulse targets, storage and acceptance checks.

Drive playback from elapsed time and the browser’s display callbacks. Cap the editor at 144 Hz and target less than 6.94 ms of work per frame. Keep animation duration independent of display cadence. Each node or group can combine four independently looping effects. Preview with Play and Pause. Keep authored transforms editable and save animation parameters alongside them.

| Effect | Behavior |
| --- | --- |
| Spin | Turn around the node's anchor at constant angular velocity. |
| Orbit | Travel around the parent center with orientation following the circle. |
| Pulse | Ease between limits for scale, rotation, offset or opacity and return smoothly. |
| Flash | Blink between opacity limits. Smoothing ranges from a crisp on/off transition to a gradual fade out and back. |

Set Spin and Orbit in signed rotations per second. Negative rates reverse direction. Set Pulse and Flash in cycles per second. Label each phase control Phase in degrees. Compose Orbit outside the local Spin and Pulse. Flash multiplies styled opacity. Keep scale locks during Pulse. Use continuous time, exact full turns, matched loop endpoints and consistent easing. Offer a common period with integer cycles for users who want the entire composition to return together.

### Animated attachments

At each preview time, evaluate hosts before dependents. Resolve each attached point in the moving host's frame and convert it into the dependent's local frame. Keep handles relative to their points. Apply shared ancestor motion once.

For export, use nested SVG transforms for rigid attachments. For a line or curve spanning independently moving hosts, sample the resolved local path over the participating effects' common cycle. Keep path commands consistent and animate their coordinates with native SVG keyframes. Refine samples until intermediate points match preview within the export tolerance. Check the loop seam and include the deformed path in framing. Keep original links in metadata.

Bound cycle length and keyframe count. If the limits or accuracy check fail, identify the affected objects and offer synchronized timing, static export or cancellation. Never silently change authored periods. This calculation follows known links only. Animated intersection detection remains deferred.

### Export modes

- **Static SVG image** exports the resting drawing with all static weave gaps and no playback, regardless of the current preview time.
- **Animated SVG** plays the authored effects. Default to smooth interpolation and offer fixed playback rates from 24 through 240 Hz in whole steps. A viewer may present fewer frames. A weave can move as a unit when its paths keep the same relative geometry. If paths within a weave move relative to one another, preview and animated export show that weave as Joined throughout playback. Warn before export and offer the static image to preserve the resting weave.
- **PNG and GIF** use a common transparent square pixel grid centered on the drawing origin for full drawings and selections. Default to 2 editor units per pixel, so widths 1, 2 and 4 cover approximately half, one and two pixels. Grow the square outward in whole pixels on each side. At matching density, style and pose, unchanged central geometry must overlay pixel for pixel when outer stages are added. Never resize for complexity or file size. Show calculated dimensions and require an explicit density change above 2048 px.
- Preview the raster output live. Offer Smooth, Original GIF (default), Retro, Engraved and Custom. Allow None, Light, Classic or Heavy dithering and Original, 32, 16, 8 or 4 colors. PNG preserves soft alpha in Smooth mode. GIF uses binary transparency. Anchor patterns to the drawing origin. PNG captures the initial pose. GIF covers the full motion.
- **Animated GIF** exports the full drawing or selection. Loop indefinitely over the shared cycle without duplicating the endpoint. Remove redundant whole cycles when the geometry repeats. Clear each frame to avoid trails. Approximate partial opacity with spatial dithering. Default to 25 fps and cap fixed GIF rates at 50 fps. If a common cycle exceeds 60 seconds, offer a synchronized eight-second copy.

Both SVG modes retain the original motion settings and weave rules in editable metadata. Animated intersection tracking and moving crossing gaps are deferred.

Use native SVG animation with indefinite repeats, nested transforms and opacity animation. The exported file plays in compatible browsers without scripts. Static viewers of animated files get the initial playback frame. Test the actual exported SVG in a browser, including when used as an image. [SVG transforms](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/animateTransform) · [Timing](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/calcMode) · [Loops](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/repeatCount)

## Library and SVG

Use a single local library of editable circles with previews. Create, reopen, duplicate, rename, import, save a selection, and export. Open multiple circles in editor tabs or separate windows. Each editor has its own selection, view, undo history and save indicator.

### Local saving and recovery

- Create a persistent local draft when the user confirms a name. Opening an existing circle resumes its document ID. Duplicating creates a new ID. Save by ID, never by name or active tab.
- Queue an IndexedDB write on every committed edit, including undo and redo. Checkpoint ongoing text edits and long drags at least once per second while changing, without splitting undo steps. Serialize writes per document. Atomically commit the editable data, required assets and revision before showing **Saved**. Generate previews separately.
- Track open tabs, order, active circle and per-editor view locally. Switching tabs keeps pending writes running. On explicit tab close, finish saving before removing it from the session. Keep the circle in the library. On window close or backgrounding, attempt to flush pending changes. Do not rely on a close event to save.
- On relaunch, show Home and restore the previous tabs in the background from the last committed revisions, including untitled work, with playback paused. Track windows separately so closing one never clears another's session. Skip editors still open elsewhere and offer their window or a copy. Undo history starts fresh after reopening.
- Check the expected revision in the write transaction. If another window has changed the circle, preserve the pending edits as a separate recovery copy and notify the user. Never silently overwrite a newer version.
- Show **Saving…**, **Saved** or **Save failed** per editor. On failure retain unsaved work in memory, offer retry and downloadable backup, and warn before leaving with pending changes where supported. An abrupt exit can lose edits since the last completed write.

### Backup and restore

Offer a downloadable, versioned library backup containing circles, drafts, styles and embedded assets. Validate before restoring, preview the contents and import conflicting documents as separate copies. Browser storage can be cleared. Keep backup separate from the artwork export modes.

### SVG exchange

One shared SVG file carries the visible vector art and versioned editor data for the exported subtree. A recipient can reopen it with its tree, origins, guides, geometry, internal snap links (including original indices for temporary and dormant references, manual selections and exclusions), repeats, mirrors, text and glyph choices, styles and overrides, masks, crossing rules, locks and motion. Embed only the data the selection needs. Keep guide geometry in editor metadata.

| Action | Result |
| --- | --- |
| Open an editor SVG | Restore its editable project, including the original center and animation. |
| Import as circle | Treat any SVG as one scalable image with exactly one snap point at the image center. Place it on the chosen destination anchor. Retain colors, allow tint and opacity, and permit group transforms and repeats. |
| Import as components | Restore an editor SVG's primitives under one named node with internal references remapped. The destination supplies the new attachment. Support later expansion of an embedded editor circle in place. |
| Import ordinary SVG | Offer the centered image mode. Full component recovery requires compatible embedded editor data. |

A branch can be exported like any circle. Pick the destination snap when inserting it. Drag the resulting node to the main center or another anchor to reattach. **Proposed** use the selected node's local origin for a standalone sub-export and preserve its internal offsets. Remove references to the old host, preserving their resolved geometry. Treat imported copies as local data. Keep internal names and styles separate from unrelated library entries.

**Framing invariant.** The file center always equals the circle center. For center (cx, cy), find the largest absolute horizontal or vertical distance from that center to any visible painted extent across the entire animation. Add a small symmetric margin to get half-size h. Export a square SVG viewBox with origin (cx − h, cy − h) and side 2h. Include stroke extents, line ends, glyphs, transformations, orbit sweeps and peak pulse. Ignore guides, grid and selection UI. Use conservative bounds for simultaneous motion. Asymmetry changes the frame size while its center stays fixed. **Proposed** default padding is 2% of the half-size with a 2-unit minimum.

### What travels with a selection

**Proposed** export the subtree as a reusable design. Include its own weave, motion and masks. Restore strokes that were covered by other objects left behind. Capture the current inherited appearance in a local style. Preserve its resting size and orientation and exclude the former parent's motion. A branch that used to weave underneath a separate vine will arrive with an unbroken stroke. The new parent can weave it again.

**Proposed** use the source SVG's viewport as the image boundary. Preserve safe, self-contained standard SVG content, including embedded images and native motion, inside that boundary. Apply the editor's own tint, frame and transforms outside it. Imported artwork that relies on external resources or unavailable fonts may display differently. Show a preview and an explicit warning when resources cannot be resolved. Never execute imported scripts. For a plain image, use the full viewport as its bounds throughout its own animation.

## Builder decisions

See [implementation.md](implementation.md) for the first working version, stack, module boundaries and path to 3D.

Build a desktop-first browser app with a typed document tree, stable node IDs, local transforms, separate anchor references, a shared geometry calculation for preview and export, and browser-local IndexedDB storage. Use one canonical editable source per Repeat. Evaluate dependencies before generating SVG geometry. Reject dependency cycles. Keep history and transient controls separate from the serializable artwork.

Validate imported data and sanitize SVG content before displaying it. Keep assets self-contained, use local glyph outlines, and preserve supported native animations. Report unsupported files or incompatible metadata and offer image import when safe. Leave detailed schema fields, glyph asset sourcing and numeric tolerances to the builder.

### Implementation milestones

1. Build the geometry editor, live attachments, guides, undo and per-editor local recovery. Prototype animated paths between two moving hosts early to establish export tolerances and limits.
2. Add Repeat, Mirror, text, styles and static weaving. Build the 13 reference motifs.
3. Complete the library, backup and restore, static SVG exchange and editable round trips.
4. Add motion, animated attachments and animated SVG playback. Leave animated intersections for a later release.

## Acceptance checks

1. **Emerald.** Assemble one curved petal and attached leaf. Repeat three times, duplicate, rotate 60° and scale the second trio. Editing a copy updates its own trio. Check scale locks, group paste and undo.
2. **Diamond.** Place an octagon above lines, reveal one line through it, then resize the octagon. Test an hourglass from a bent square with two edges hidden.
3. **Star.** Verify All and Every other recompute when the tip count changes. Manually select tips 2 and 8 on an eight-point star and attach an object to tip 8. Increase to ten tips. Both indices stay selected, tip 2 moves from 45° to 36°, and the object follows tip 8. In a separate test select only tip 10 and reduce to six tips. Verify tip 6 is used temporarily. Save, reopen and restore ten tips. Only tip 10 should be selected. Repeat with both 6 and 10 selected and verify 6 stays selected while 10 goes dormant and later returns. Test the same fallback and restoration for an attachment. Check outward Offset at the bottom.
4. **Guides and curves.** Hide guides with Space. Check a three-point path with 5 px and 20 px straight extensions. Delete its host, cancel guide deletion, then test detach and cascading deletion separately, undoing each.
5. **Text and styles.** Try mixed-tradition text over 90°, override a glyph, shuffle, trigger overlap and fit. Reopen the file with identical choices. Check inheritance, style isolation and image tint.
6. **Weave.** Nest X and Y under a second weave with Z. Reverse layer order and verify pair priorities and internal crossings survive.
7. **Sharing.** Transfer a single SVG to a clean browser library. Check both import modes, center-only image snapping, reattachment and original style recovery. Test an ordinary SVG as well.
8. **Motion.** Combine all four effects on nested nodes. Inspect the loop boundary in preview and exported playback. Verify that an asymmetric orbit and maximum pulse fit without clipping or center drift. Rotate a woven group as a unit and verify its gaps stay aligned. Spin a star independently through a woven ring and verify the warning and Joined fallback in preview and animated export. Export a static SVG image while playing and verify the resting weave, no playback, and restored motion settings on reopen.
9. **Coverage.** Build representative versions of Amethyst, Coal, Copper, Crying Obsidian, Diamond, Emerald, Gold, Iron, Lapis, Netherite, Redstone, Soul and Star from the shared tools. Check the resulting hierarchy and editable geometry against the atlas.
10. **Workspace recovery.** Create two named circles from Library, verify the fixed origin and G toggle, then edit them in separate tabs and a third in another window. Switch during writes, close the windows without manual saves and reopen. Verify all saved edits, tab order, active views and fresh undo histories. Explicitly close one tab and check that its circle remains in the library without reopening automatically.
11. **Save failures and backup.** Simulate a stale write from a second window, a failed storage write and termination during a pending write. Verify recovery copies, accurate save status and intact committed revisions. Restore a backup into a clean library and again into one with conflicting IDs. Check assets, styles and links.
12. **Animated attachments.** Connect two independently orbiting hosts with a line and a cubic curve. Compare endpoints and handles at intermediate times and the loop seam in preview and exported SVG. Force an export limit and verify the timing choices leave the original unchanged.
13. **Locks and Repeat.** Paste two siblings into one Repeat. Verify both appear in every occurrence. Nest a non-uniform scale inside a pulsing group and check locked stroke width and spacing in preview and export.
14. **Live radius snapping.** Snap a hexagon’s center to a guide circle’s center and its radius to a rim point. Resize the guide and verify all six vertices stay on the rim without rotating the hexagon. Hide the guide, save and reopen, then resize it again through Properties. Detach the radius and verify subsequent guide resizing leaves the hexagon’s size unchanged. Undo the resize and then the detachment. Verify the link returns. Reject a radius link to the shape’s own rim.
15. **Rotation.** Give the first pinned circle four rim points. Attach a line to point 1. Set Rotation to 45° and verify the four diagonal positions and the line’s new upper-right endpoint. Check that the center and radius stay fixed. Reopen the drawing and reset Rotation to 0°. The line follows point 1 back to the top.
16. **Layer names.** Attach a line to a circle, then rename the circle “Outer rim” in the tree. Verify the line’s target label updates and its endpoint still follows the same rim point. Test cancel, undo, redo and reopening. Give another circle the same name and confirm the link still targets the original.

## Randomize All

Expose Stages, Complexity and Movement as sliders plus a Seed field. Movement has five labeled steps. Weight every design family by position while allowing outliers. Favor more independent moving parts over faster spins. Follow the [random circle generation specification and Codex goal](../../release/generator.md) for seeded editor previews, editable stages, motion budgets and transactional replacement.
