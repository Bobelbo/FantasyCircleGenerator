# Compact animated SVG and playback

Optimize each independently movable branch even when other branches need sampled motion. Share the motion plan between editor, library and animated SVG where feasible. Use native linear rotation with its signed direction and pivot, and smooth phase-aware scale Pulse. Combine Spin and Pulse in the correct transform order. Reuse repeated geometry via local SVG use references where safe, including mask copies. Keep unchanged geometry and masks static. Avoid redundant animation tracks, whole-scene rendering per sample and repeated browser measurements. Sample only changes that require it, such as deforming attached curves. Retain correctness fallbacks when independence cannot be established.

Preserve appearance, masks, crossings, layering, stroke and spacing locks, loop seams, bounds, editable metadata, static export, fixed 24–240 Hz stepping and playback caps. Check mixed motion against evaluated poses at intermediate times, including masked repetitions and negative spin.

Benchmark test 3(1).svg in Chromium at 1400 × 880 with default animated export. Record download latency, bytes, tracks, editor and standalone frames over three seconds and longest frame gap. Aim for under one second, under 1 MB, tens of tracks or fewer and 60 fps. Report actual measurements and limitations. The original baseline was 34.2 seconds, 6.7 MB, 405 tracks and approximately 19 and 16 fps respectively.

## Single-color masks

For opaque artwork in one ink with several stacked masks, combine paint and cutouts into one SVG luminance mask when the sets of covering shapes are nested. Apply each shared cutout after its last affected layer. Keep stationary weave gaps local to each affected shape using a vector clip that subtracts the union of the rectangles. Retain ordinary masks for incompatible paint, non-nested visibility, self-crossings, changing cuts or excessive clipping complexity. Preserve native transforms and animation timing, including fixed-rate exports. Check the rendered gaps and cutouts with the SVG loaded as an image.
