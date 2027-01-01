# Compact animated export

Animated SVG renders the evaluated starting pose once for eligible Spin and scale Pulse motion. The plan measures the swept bounds, then adds local SVG transforms to visible and mask instances. Fixed rates use discrete keys on a shared clock. Static export keeps its original resting pose and editable metadata.

For independent sampled branches, later frames evaluate only the required nodes, their dependent geometry and their hosts. Animated crossings or mixed masks retain the full fallback. A fully sampled transform keeps constant components in the base transform or an enclosing group to preserve translation, rotation and scale order. The independent spinning band route still uses one native turn within the mask.

After motion is attached, equal mask copies, lettering and paths can share local SVG references. The two Chromium scenarios in e2e/compact-export.spec.ts passed with the production build. They check repeated masked petals at intermediate times and the seam, plus a sampled cubic and a separate negative rotation with a different period.
