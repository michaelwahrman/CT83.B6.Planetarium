# CT83.A1.ZeissVI — axis check, 2026-12-02

© 2026 Michael Wahrman. All rights reserved.

Run with `CT83.check()` in the browser console (or open the page with `?check=1`). Raw results: `axis_check_2026-12-02.json` (browser pane, Chromium, ANGLE on an AMD Radeon integrated GPU).

| Check | Method | Result | Verdict |
|---|---|---|---|
| Mechanism vs. analytic sky | 10 latitudes (−89° … +89°) × 8 sidereal times × 4 precession years (2000, 2026, −10,000, +14,000) × 26 named stars = 20,800 cases. Each star is placed by the chain of groups (latitude → daily → obliquity tilt → precession → star globe) and by spherical trigonometry (`altAz` in `_astro.js`). | largest difference 0.0020° (float rounding of the catalogue) | Pass |
| Polar axis | in every case, the axis must point due north at altitude = latitude | largest error 9×10⁻⁷ ° | Pass |
| Daily rotation at 40.78° N | one full turn in 30° steps: Polaris and Vega | Polaris altitude 40.17°–41.39°, azimuth 359.2°–0.8° (its real 0.63° circle round the pole); Vega altitude and azimuth equal the analytic values to 0.001° | Pass |
| Drawn picture | projector hidden, all other light off, eye at the dome centre; brightest pixel in a 9×9 box around where the mechanism puts the star | Polaris: peak 765/765, offset (−1, 0) px; Vega: 765, offset (−1, −1) px; background 63. Capella below the horizon at that time, as it should be. | Pass |
| Daily motor (console ▶, 10 s) | sidereal advance vs knob rate; coupled date advance | 4.605° at 0.469 °/s (ramp included); date +0.01276 d = expected 0.01276 d; group angle = −LST exactly | Pass |
| Latitude motor | ◀ for 5 s, then Home | 37.078°, polar axis altitude 37.078°; Home drove back to 40.7813° and stopped | Pass |
| Precession motor | ▶ for 3 s | +249.75 years; dumbbell rotated 3.86506° = the year counter's angle | Pass |
| Annual motor | ▶ for 3 s | +3.374 days; sun moved 3.423° along the ecliptic | Pass |
| Uncompensated parallax (for information) | the same stars with raw rays from the globe centres | up to 6.42° for stars above 5° altitude (why the plates are assumed compensated, ISSUES Q2) | — |
