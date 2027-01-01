# Animation controls

- Signed Spin and Orbit rates and positive Pulse and Flash rates use the existing duration model. The inspector edits full precision values and keeps incomplete drafts local until blur.
- Pulse offers Scale, Rotation, Offset and Opacity. Switching targets resets both bounds. Offset adds Bearing. Flash retains smoothing.
- TypeScript and 19 editor tests passed. Chromium accepted `-.125` from a blank Spin field, stepped to `-0.115` with ArrowUp, then restored that rate on blur after entering zero.
