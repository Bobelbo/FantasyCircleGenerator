# Animation preview and SVG checkpoint

Library framing now applies the peak scale ratio only to scale pulses and reserves space for offset travel. Opacity and rotation ranges use their authored units. Playback and sampled SVG export reuse stationary masks when only opacity changes or independent lettering bands move. The one-render masked spin route and 60 Hz library and 144 Hz editor caps remain in place.

The production build passed. Chromium passed all six motion scenarios across the targeted run and a focused rerun after correcting incomplete-sign entry in the test. Browser checks include the legacy eight-second masked band, a downloaded −90° turn after one second, offset playback combined with negative Orbit, target defaults, undo and redo, local recovery and editable SVG import. The offset SVG was sampled at 0, 1, 2 and 4 seconds.
