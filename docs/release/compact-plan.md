# Compact motion planning

Preview and export start from the evaluated zero pose. The plan adds signed local rotation and a phase-relative scale about the same pivot to each painted instance and its mask copies. Continuous Pulse interpolates 128 intervals per period. Fixed-rate tracks share discrete ticks across the supplied loop. Bounds use the initial layer box or individual glyphs, peak scale and stroke margin.

Moving parents, attached geometry, scale locks and weave cuts require evaluation. Export can request a partial plan to sample just the dependent nodes and their ancestors and hosts. Mixed sampled documents with masks or weaves retain full evaluation. Preview uses its existing fallback for partial plans.

Verified with six compact planner tests and TypeScript checking. Browser pose checks and benchmark measurements are covered by integration.
