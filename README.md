# Magic Circle Editor

A local 2D editor for constructing layered circular artwork from shapes, curves, repeated branches and lettering.

## 2D editor guide

- Choose **Tutorial** on Home for an eight-step walkthrough. Name a new drawing, then follow the highlighted controls to draw a circle and a linked hexagon.

- Choose **Circle** (C), **Polygon** (P), **Line** (L) or a toolbar shape and drag. The tool stays active until Esc or another tool. First placement starts at the fixed origin. G toggles the polar grid and Space toggles guide visibility.
- Use **Bend**, **Rounding** and **Visible edges** for polygons. For a pentagram set Star to five tips and step two. Draw arcs, spirals and dots from the toolbar.
- Drag from a center to a snap point for a linked radius. Enter a fixed radius or use Detach to unlink it. Set line angle and length independently from its start. Positive angles point clockwise from the top.
- Drag a **Path**, Shift-click to append and edit points in Properties. Drag tangent handles or use their polar controls. Petal and Leaf expose independent side widths.
- Rename in Properties or double-click a tree name. F2, Ctrl+C/V and Ctrl+Z work outside input fields. Copies include descendants and the clipboard works between editor tabs.
- Ctrl-click or Shift-click layers for shared edits. Ctrl+G groups them. Drag to reorder, or drop in the middle of a group row to nest a layer. Ctrl+Shift+G ungroups.
- Select a branch and use **Repeat**, **Repeat on snap points**, or **Mirror** above the layer list. Every displayed occurrence edits the source. For point repeats, use the interval controls or Ctrl-click placements.
- Under **Appearance** edit overrides, reset fields or create a named style and drag it onto another layer. **Band** places a circular message. **Symbol** places a character. Choose traditions, replace glyphs, fit or shuffle.
- Use **Hide lines beneath** with show-through exceptions. For weaving select one self-crossing path or multiple sibling layers and set **Rule** and **Gap**. Move woven layers as a group to preserve crossings. Independent motion uses joined strokes.
- In **Animation**, enable **Spin** around a layer’s pivot or **Orbit** around its parent center. Set rotations per second. For example, −0.125 turns counterclockwise once every eight seconds. Uncheck an effect to disable it.
- **Pulse** moves from Min to Max and back. Choose Scale (%), Rotation (°), Offset (drawing units) or Opacity (%). Changing targets resets the bounds. Offset follows a bearing measured clockwise from the top. **Flash** varies brightness. Set both effects in positive cycles per second.
- **Phase** sets the starting point in degrees. Use **Synchronize all layers** to fit whole cycles into a loop in seconds. Play, pause or stop in the header. Editor playback follows the display up to 144 Hz. Visible library previews run at up to 60 Hz. Stopping returns to the resting drawing.
- **Export** offers smooth playback or a fixed frame rate from 24 to 240 Hz for animated artwork. It saves a static SVG at rest or an animated SVG, with the entire circle or just the selection. Both include editable project metadata, including guide information. **Open editor SVG** in Library restores an independent copy.
- Hover a library card or focus it with the keyboard for rename and delete. Open the editor to change shapes.

## Run locally

Use a recent Node.js LTS release and npm. Run `npm ci`, then `npm run dev`. Open the local address Vite prints. Use the same browser profile and origin each time to recover drafts. Clearing browser site data removes local work.

## Verify a change

- `npm test` runs the geometry and storage suites.
- `npm run build` checks TypeScript and produces the production bundle.
- `npx playwright install chromium` installs the browser for `npm run e2e`. If Chromium is already available, set `CHROMIUM_PATH` to its executable instead.

## Continue development

Read the [restartable goals and checkpoints](docs/release/README.md), [first milestone](docs/superpowers/specs/implementation.md) and [full design](docs/superpowers/specs/2026-12-29-magic-circle-editor-design.md).
