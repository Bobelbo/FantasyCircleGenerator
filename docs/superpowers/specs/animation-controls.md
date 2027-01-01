# Animation controls

This specification governs the Animation section of the [global design](2026-12-29-magic-circle-editor-design.md#animation). Apply it to shapes, guides and groups. Preserve the current library, preview and SVG timing limits.

## Rates and phase

| Effect | Rate field | Initial rate | Meaning |
| --- | --- | --- | --- |
| Spin | Rotations / sec | 0.25 | One turn about the layer pivot in four seconds |
| Orbit | Rotations / sec | 0.125 | One turn about the parent center in eight seconds |
| Pulse | Cycles / sec | 0.5 | Minimum to maximum and back in two seconds |
| Flash | Cycles / sec | 0.5 | One complete brightness cycle in two seconds |

Positive rotation is clockwise. Type a negative number for counterclockwise. Remove both reverse checkboxes. Pulse and Flash take positive frequencies. Disable an effect with its checkbox. Zero, an incomplete sign and invalid values must never produce infinite or invalid durations. Restore the last valid value on blur. Apply valid edits and arrow changes immediately. Support decimals including 0.125 and negative fractions. Give each effect an accessible group so identical labels are distinguishable. Label its initial angle **Phase**, with a degree unit. Keep the shared synchronization loop in seconds.

Use the existing seconds and reverse fields on disk and in motion evaluation. Display the signed reciprocal for rotations. Write the reciprocal of the absolute rate and set reverse from its sign. Preserve current phase semantics, including existing reverse playback. Never round a stored duration when opening a drawing.

## Pulse targets

Select one **Target** per Pulse. Ease smoothly from Min to Max and back. Apply the result transiently to the authored pose. Never overwrite base values, links, styles or the resting SVG. On changing target, reset bounds to the defaults for its units and keep rate and phase.

| Target | Unit | Default Min / Max | Behavior |
| --- | --- | --- | --- |
| Scale | % | 80 / 120 | Multiply local scale about the pivot. Both values must be positive. Respect width and spacing locks. |
| Rotation | ° | −15 / 15 | Add degrees to the resting orientation and any Spin around the same pivot. |
| Offset | drawing units | 0 / 20 | Displace the whole layer along an adjustable **Bearing** measured clockwise from 12 o’clock in parent space, before Orbit. Signed distances are valid. |
| Opacity | % | 20 / 100 | Multiply inherited opacity and Flash. Restrict both values to 0–100. |

Require Min ≤ Max. Store the optional Pulse target as scale, rotation, offset or opacity and its optional bearing in degrees. Missing target means scale. Existing drawings must retain their original timing, appearance and motion. Carry the controls through local saves, undo, copying, editable SVG, preview and export. Children and attached geometry must follow animated transforms exactly once. Opacity alone must leave weave geometry intact.

## Acceptance checks

- Load an eight-second band spin and confirm 0.125. Change to −0.25 and check a counterclockwise quarter turn after one second, including exported playback. Validate signed Orbit, zero handling and fractional entry.
- Test every target at the start, midpoint and end of a cycle, including signed ranges, combined effects and nested groups. Verify that switching targets resets bounds and that the resting pose is unchanged.
- Reload and reopen exported SVG files. Check preview and downloaded animation against the same settings. Retain the independent masked-band optimization and the existing 60 Hz library and 144 Hz editor caps.
