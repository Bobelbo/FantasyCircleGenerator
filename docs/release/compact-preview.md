# Compact playback

Editor and library previews attach independent motion to the SVG once, then seek its paused timeline with the existing 144 and 60 Hz clocks. Partial plans update sampled shapes through liveFrames. The compositor still handles dense rigid wheels and lettering. Unsupported geometry uses the evaluated scene fallback.

Library sizing and animated export reuse the same initial bounds pass. Consecutive masked layers share the intersection of their black interiors regardless of list order. Each matched interior includes the same instance, geometry and motion. Local weave cuts retain their paint order. The mask region includes the padded motion envelope. Chromium rasterized the original million-unit masks differently from masks sized to the artwork. Group compositing also changes antialiasing around overlapping lettering.

Chromium at 1400 × 880 on the supplied artwork verified negative lettering rotation, pause, resume, stop and library playback. Before widening mask sharing to match interiors in any order, two three-second editor runs on the development server yielded 154 and 166 distinct glyph poses with a longest frame gap of 33.4 ms. Library playback yielded 98 distinct glyph poses in 170 callbacks. The release benchmark uses the production build.
