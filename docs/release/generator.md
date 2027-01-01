# Codex goal · Randomize All

Build a destructive, preview-first random circle generator in the 2D editor. A generated circle is ordinary editable artwork.

1. Expose Randomize All in the editor only. Default to five stages, 60% complexity and Moderate movement.
2. Use a visible, editable seed. Reroll changes only the seed. Identical settings reproduce the same composition.
3. Allocate 1–12 named concentric stage groups from core to border. Share a symmetry family and vary radial space.
4. Combine a central motif, ornaments and framing using editable geometry, repeats and lettering.
5. Complexity runs from 0 to 100% and controls subdivisions, lettering, density and nested detail. Movement controls how many stages move. Use the timing table below.
6. Bound repeats and glyph density. Keep motion within the frame and avoid expensive animated crossings.
7. Preview live without saving. Cancel or Escape discards the draft. Explicit confirmation replaces all contents, retains library identity and name, autosaves and supports single-step undo and redo.

## Composition

Expose only Stages, Complexity, Movement and Seed. Keep reroll, live preview, cancel and confirmation. The colored heart is a seeded detail with a 20% chance on central motifs.

Draw from one shared set of designs. These are relative weights before reducing the previous family's weight to 40% of its usual value. Prefer unused recipes within a family.

| Position | Central motif | Ornament | Large frame | Border | Orbital system |
|---|---:|---:|---:|---:|---:|
| First or only | 78 | 4 | 9 | 2 | 7 |
| Interior | 5 | 18 | 32 | 10 | 35 |
| Last | 4 | 15 | 15 | 45 | 21 |

A central motif in an outer position becomes repeated miniature medallions. Adding stages may change the former final stage as it moves inward. Density and motion changes preserve the recipe order. The four-stage seed LUNA4327 retains Twin orbits, Nested polygons and Halo after the center.

Orbital seals can contain seeded editable runes or geometric emblems. Add inner outlines and polygonal details as space and complexity allow. Use Hide layers under to protect lettering and selectively mask crowded crossings. Leave some shapes transparent. Keep the mask, ornament and outline together in motion.

## Playback

| Movement | Stages moving before rounding | Seconds per cycle |
|---|---:|---|
| None | 0% | — |
| Some | 20–30% | 24, 48 |
| Moderate | 45–60% | 16, 24, 48 |
| High | 75–90% | 12, 16, 24 |
| Ludacrist | 100% | 8, 12, 16, 24 |

Round to whole stages with at least one for nonzero movement. High and Ludacrist also counter-rotate secondary frames where available. All periods divide 48 seconds.

## Checkpoint

Implemented in src/editor/generate.ts and Randomize.tsx. Regression coverage in src/editor/generate.test.ts includes reference composition, movement, placement variety and masking. Dedicated performance benchmarks remain deferred.
