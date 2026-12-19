# CT83.A2.ZeissVI — date check (2026-12-02)

© 2026 Michael Wahrman. All rights reserved.

How far the projector's sky is from the real sky at dates far apart. Two parts: the sun, moon and planets against JPL Horizons, and the precession against the known pole stars.

## 1. Sun, moon and planets against JPL Horizons

**Reference:** the JPL Horizons API, ephemeris DE441, queried 2026-12-02. It gives geocentric astrometric RA/Dec (ICRF) for the given UT. Before 1962 Horizons' UT is UT1 and includes its own ΔT model. The raw replies are in `research/2026-12-02_jpl-horizons_date-check/`. For Mars, Jupiter and Saturn the barycentres were used: the planet-centre ephemerides do not reach back far enough, and the offset is far below 0.01°.

**Model:** `CT83A.bodies(d)` with d = JD(UT) − 2451545.0. That is exactly what the console clock feeds it. Both are compared in the J2000 ecliptic, so this tests the planet and moon formulas and the time scale, not the precession.

**Script:** `node tools/date_check.js`. Result: `qa/date_check_2026-12-02.json`.

Angle between the model and Horizons, in degrees:

| Date (UT) | Sun | Moon | Mercury | Venus | Mars | Jupiter | Saturn |
|---|---|---|---|---|---|---|---|
| 2026-12-02 02:00 | 0.000 | 1.417 | 0.004 | 0.003 | 0.001 | 0.033 | 0.080 |
| 1969-07-20 20:17 | 0.001 | 0.950 | 0.010 | 0.004 | 0.011 | 0.011 | 0.131 |
| 1900-01-01 00:00 | 0.001 | 0.826 | 0.002 | 0.007 | 0.002 | 0.011 | 0.141 |
| 1800-06-01 00:00 | 0.003 | 1.766 | 0.003 | 0.004 | 0.006 | 0.061 | 0.148 |
| 1600-01-01 (Gregorian) | 0.001 | 1.381 | 0.006 | 0.004 | 0.011 | 0.774 | 1.279 |
| 1054-07-04 (Julian) | 0.013 | 1.384 | 0.017 | 0.020 | 0.003 | 1.410 | 4.044 |
| 3000-01-01 | 0.007 | 0.153 | 0.002 | 0.003 | 0.059 | 1.665 | 4.496 |
| 500 BC Mar 21 (Julian, year −499) | 0.169 | 0.253 | 0.260 | 0.198 | 0.120 | 5.129 | 14.987 |
| 3000 BC Jan 1 (Julian, year −2999) | 0.774 | 2.549 | 1.435 | 0.985 | 0.559 | 5.724 | 25.570 |
| 9000 BC Jan 1 (Julian, year −8999) | 3.895 | 14.387 | 6.222 | 4.694 | 2.782 | 15.851 | 25.959 |

What this shows:
- **From 1800 to 2050** (the range JPL fitted Table 1 to), the sun and the planets are within 0.15°. That is about a quarter of the moon's width, and Saturn is the worst. The moon is within about 1.8°. It has only its largest periodic term (Strous' formula), so it can be off by up to about 3½ moon widths at any date.
- **From 1600 to 3000**, the sun, Mercury, Venus and Mars stay within 0.06°. Jupiter and Saturn drift by 1–4.5°, because Table 1 lacks their mutual "great inequality".
- **In antiquity** (500 BC), the sun and the inner planets are within 0.3°. Jupiter is 5° off and Saturn 15°.
- **At 3000 BC and beyond**, everything is off by degrees. The moon is off most, because the clock is UT and the formulas ignore ΔT (hours by then). Planet positions there are only indicative.
- The moon's good results at 500 BC and 3000 AD are luck: its errors happen to cancel on those dates.

## 2. Precession against the pole stars

**Reference:** Wikipedia (copies in `research/2026-12-02_wikipedia_pole-stars/`):
- Thuban was "closest to the pole in 2830 BC, when it was less than 10 arcminutes away".
- Polaris will be closest to the pole "soon after the year 2100", at 0.45° (27′).

**Model:** the projector's precession is a turn about the ecliptic axis at the IAU 1976 rate (50.290966″ a year), with the obliquity fixed at 23.43928°. A star's distance from the pole was measured for every year, using `CT83A.altAz` with the BSC5 J2000 position. Proper motion is ignored.

| Star | Source | Model |
|---|---|---|
| Thuban (α Dra, HR 5291) | closest in 2830 BC, under 10′ | closest in **2830 BC** (year −2829), **11.9′** |
| Polaris (α UMi, HR 424) | closest soon after 2100, 27′ | closest in **2102**, **27.5′** |

The model gets the years right. Thuban is 2′ further from the pole than the real minimum. That fits a linear rate with a fixed obliquity and no proper motion. Beyond about ±10,000 years the linear rate itself drifts by degrees: the real rate changes and the obliquity swings between 22.1° and 24.5°. The projector cannot show that, because its obliquity is a casting. Stars' proper motions are not shown either. Arcturus, for one, moves 2.3″ a year, which is 6° in 10,000 years.

## Verdict

The console clock, sidereal time and precession are consistent at every date: the axis check `qa/axis_check_A2_2026-12-02.json` passed, and the browser test showed LST = GMST(clock) + longitude, to 10⁻⁶°. The positions of the bodies are only as good as the table above shows. The console shows a warning outside 1800–2050 and a stronger one outside 3000 BC–3000 AD.
