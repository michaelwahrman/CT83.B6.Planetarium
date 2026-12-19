/* © 2026 Michael Wahrman. All rights reserved.
 * Disclaimer: These mini-applications are sketches, not final or well-tested code. They are intended to be finger exercises to judge the utility of AI coding for a variety of real-time and/or animated applications. Because some of them are at least somewhat entertaining, I make them available in order to increase the perceived well-being of my fellow biped mammals. Use with caution. Remember that you get what you pay for, generally speaking. No fitness for purpose is implied. Comments, hopefully complements, can be sent to michael.wahrman@gmail.com. Tips are gratefully accepted.
 */
/* CT83.B6.Planetarium — the projector's state and mechanics (no drawing here).
 *
 * The four motions of a Zeiss dumbbell projector, as the sources describe them (research/INDEX.md):
 *   latitude  : the whole instrument tilts about a horizontal east-west axis (the trunnions in the fork), so the polar
 *               axis stands at the observer's latitude above the north point.
 *   daily     : the central body turns about the POLAR axis (1-1 in the 1936 USNI drawing).
 *   precession: the dumbbell turns about its own long axis, which is the axis of the ECLIPTIC (2-2), set 23.44 deg from
 *               the polar axis (Zeiss: "by rotating around the longitudinal axis, the dumbbell also allows the precession").
 *   annual    : inside the planet cages the sun, moon and planet projectors turn about the same ecliptic axis.
 * Speeds, ranges, ramps and the daily/annual coupling of the Model VI are NOT documented in what was found: they are guesses
 * (ISSUES.md). The planet, sun and moon positions use modern formulas (JPL Table 1; Strous' low-precision moon), which are
 * more exact than the gear trains of the real cage (a liberty: the model shows where the bodies are, not the gearing's errors).
 * (c) 2026 Michael Wahrman. All rights reserved.
 */
'use strict';
(function (global) {
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const EPS = 23.43928;                       // obliquity of the ecliptic, J2000 (JPL page); held fixed, as the projector's casting is
const PREC_ARCSEC_PER_YEAR = 50.290966;     // general precession in longitude (IAU 1976 value, 5029.0966"/century)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap360 = (a) => ((a % 360) + 360) % 360;

// ------------------------------------------------------------------ sites (the request names these three theatres)
const SITES = {
  hayden: { name: 'Hayden Planetarium, New York', lat: 40.7813, lon: -73.9733, tz: -5 },
  adler: { name: 'Adler Planetarium, Chicago', lat: 41.8663, lon: -87.6068, tz: -6 },
  griffith: { name: 'Griffith Observatory, Los Angeles', lat: 34.1184, lon: -118.3004, tz: -8 },
};

// ------------------------------------------------------------------ the motions: each is a motor with a direction, a speed knob and a ramp
// knob 0..1 maps exponentially from lo to hi (units per second of show time). All ranges are guesses (ISSUES Q3).
const AXES = {
  daily: { name: 'Daily motion', unit: '°/s', lo: 0.05, hi: 30, ramp: 0.6 },          // degrees of sidereal rotation per second; 30°/s = a turn in 12 s
  annual: { name: 'Annual motion', unit: 'd/s', lo: 0.05, hi: 120, ramp: 0.6 },        // days per second; 120 d/s = a year in 3 s
  latitude: { name: 'Latitude', unit: '°/s', lo: 0.2, hi: 6, ramp: 0.8 },             // degrees of pole height per second
  precession: { name: 'Precession', unit: 'yr/s', lo: 10, hi: 2000, ramp: 0.8 },      // years per second; 2000 yr/s = the 25,770-year cycle in 13 s
};
const TEXT0 = '';   // B5 (item 107): no default text (was 'repeat transmission' + 7 spaces, A8 item 41)
// const TEXT0 was:   // A8 (item 41): Michael's words, with his 7 trailing spaces as the gap before it repeats (A7: 'there is no signal stop repeat')
const S = {
  lat: 40.7813,          // pole height, degrees (positive: north pole above the north horizon)
  lst: 0,                // the daily axis angle = local sidereal time, degrees (0..360)
  days: 0,               // the annual position: days since J2000.0 (2000 Jan 1, 12:00 TT), drives sun, moon and planets
  year: 2026,            // the precession setting, as a year (the projector's year counter); psi = 0 at 2000.0
  // A2: ONE clock drives everything. S.days (UT) is the master; S.lst and S.year are derived from it in step(), so the date and
  // time, the sidereal time (daily axis), the sun/moon/planets (annual) and the precession angle can never disagree.
  yearsKnob: 0,          // A2: the Years shuttle knob, -1..+1, centre = stop (fast travel through the years, ISSUES Q13)
  yAcc: 0,               // A2: years of travel not yet applied (the year travel moves the clock in whole years)
  dCarry: 0,             // A2: fraction of a day left over from whole years of 365.24219 days
  coupled: true,         // daily motion also moves the annual motion at the true ratio (sun keeps solar time) — guess, ISSUES Q4
  labels: false,
  aurora: 'off', nukeT: -1, nukeOff: -1,   // B5: aurora 'off' | 'north' | 'overhead' (item 106); seconds since the nuclear burst (-1: none) and since it was switched off (item 108)
  plabels: false, constOn: false, shower: false, metT: 0,   // B2: planet names (91), constellations (90), meteor shower (96), meteor clock (s)
  textMsg: TEXT0, textDir: 'all', textOn: false, textFade: 0, textN: 0, textWait: 0.4,   // A5: typed letter by letter (textN = letters typed so far, run by main); on from the start with Michael's line
  alien: false,   // A8 (item 38): the made-up crowded sky on the star plates (false: the Earth plates); A9: set by the mode
  mode: 'earth',   // A9 (items 44-47): 'earth' (start), 'alien', 'war' (the 15 s War in Space spot); 'reach' is not defined yet
  fx: { hand: {}, satAge: 0, t: 0, sevenT: -1, lineT: -1, moon2: 0, moon2To: 0, moon2Sky: null, neb: 0, nebTo: 0, nebSky: null, hide: false, warT: -1, warFade: 0 },   // A9: warT = seconds into the War in Space spot (-1: not running), warFade = its fire, 1 -> 0 after the spot
     // A8: second line, second moon, nebula (the large moon is gone)   // A5: show effects (auxiliary, not Zeiss): show clock, seven-moons run time (-1 = not yet), large moon 0..1 risen and its target
    // A4: horizon text from the cove slide projectors (fade 0..1 is run by main)         // A2: name labels for the planets and the first-magnitude stars on the dome
  site: 'hayden',
  run: {},               // per axis: { dir: -1|0|1, knob: 0..1, v: current speed (eases toward dir*rate) }
  coords: { meridian: false, equator: false, ecliptic: false },
};
for (const k in AXES) S.run[k] = { dir: 0, knob: k === 'daily' ? 0.35 : 0.4, v: 0 };
// the lamp dimmers (variacs on the real console), 0..1
// B2 (item 89): Milky Way starts at 15; (item 98): our Moon starts off, its button turns it on
const P = { stars: 1, milky: 0.15, sun: 0.9, moon: 0.9, planets: 0.9, coords: 0.6, cove: 0.04, house: 0.12, smoke: 0, exit: 1, aisle: 0.5, text: 0.4, back: 0, neblight: 0.5, nebdark: 0.8, starblur: 0.3, exposure: 0.5 };   // A13 (item 61): nebula light and nebula opacity knobs (choices)   // A10 (item 51): twinkle removed
const NAMES = { stars: 'Fixed stars', milky: 'Milky Way', sun: 'Sun', moon: 'Moon', planets: 'Planets', coords: 'Circles', cove: 'Cove lights', house: 'House lights', smoke: 'Smoke', exit: 'EXIT signs', aisle: 'Aisle lights', text: 'Text', back: 'Back lights', neblight: 'Red nebula brightness', nebdark: 'Black nebula darkness', starblur: 'Star blur', exposure: 'Exposure' };

function rate(k) { const a = AXES[k], r = S.run[k]; return a.lo * Math.pow(a.hi / a.lo, r.knob); }
// A2: the Years knob is a shuttle: centre stops, turning it either way runs the clock through the years, faster the further it is turned
const YEARS = { lo: 0.5, hi: 5000, dead: 0.03 };                          // years per second at the edge of the dead band and at full turn
function yearsRate() { const k = S.yearsKnob, m = Math.abs(k); return m < YEARS.dead ? 0 : Math.sign(k) * YEARS.lo * Math.pow(YEARS.hi / YEARS.lo, (m - YEARS.dead) / (1 - YEARS.dead)); }
const TROPICAL_YEAR = 365.24219;                                         // days; the year travel keeps the seasons
const DAYS_MIN = -25000 * 365.25, DAYS_MAX = 25000 * 365.25;             // model limit: J2000 +- 25,000 years (accuracy is far narrower, see the .md)
function psiDeg() { return (S.year - 2000) * PREC_ARCSEC_PER_YEAR / 3600; }

/** advance the motors by dt seconds */
function step(dt) {
  for (const k in AXES) {
    const r = S.run[k], target = r.dir * rate(k), a = 1 - Math.exp(-dt / AXES[k].ramp * 3);
    r.v += (target - r.v) * a; if (Math.abs(r.v) < 1e-6 && r.dir === 0) r.v = 0;
  }
  // A2: every motion moves the one clock (S.days, UT). One solar day = 360.98564736629 deg of sidereal rotation (Meeus).
  //   daily      : the clock runs (sidereal degrees -> days); the sky turns, the sun keeps its place among the stars (nearly)
  //   annual     : coupled   -> whole solar days at the same time of day (the sun keeps its hour angle)
  //                uncoupled -> sidereal days, so the stars stand still and the time of day drifts
  //   precession and the Years knob: whole years (365 or 366 whole days, 365.24219 on average), so the date, the time of day and the
  //                season stay put and the sky does not spin; the stars move only by precession, the planets jump a year at a time
  S.days += S.run.daily.v * dt / 360.98564736629;
  S.days += S.run.annual.v * dt * (S.coupled ? 1 : 360 / 360.98564736629);
  S.yAcc += (S.run.precession.v + yearsRate()) * dt;
  const k = Math.trunc(S.yAcc);
  if (k) { S.yAcc -= k; S.dCarry += k * TROPICAL_YEAR; const n = Math.round(S.dCarry); S.days += n; S.dCarry -= n; }
  if (S.days < DAYS_MIN || S.days > DAYS_MAX) { S.days = clamp(S.days, DAYS_MIN, DAYS_MAX); S.run.precession.dir = 0; S.run.precession.v = 0; S.yearsKnob = 0; S.yAcc = 0; }
  derive();
  const nl = S.lat + S.run.latitude.v * dt;
  if (nl > 90 || nl < -90) { S.run.latitude.dir = 0; S.run.latitude.v = 0; }        // end stops (range of the real machine unknown, ISSUES Q3)
  S.lat = clamp(nl, -90, 90);
}
/** sidereal time and the precession year follow the clock */
function derive() { S.lst = wrap360(gmstDeg(S.days) + SITES[S.site].lon); S.year = 2000 + S.days / 365.25; }

// ------------------------------------------------------------------ time helpers
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
function daysFromDate(ms) { return (ms - J2000_MS) / 86400000; }
function gmstDeg(d) { return wrap360(280.46061837 + 360.98564736629 * d); }      // Meeus (12.4), d = days from J2000 UT
function dateOf(d) { return new Date(J2000_MS + d * 86400000); }
/** set the sky to a local civil time at the site: date, sidereal time and the year counter */
function setTime(ms) {
  S.days = daysFromDate(ms); S.yAcc = 0; S.dCarry = 0; derive();
}
/** the calendar of a clock reading (Meeus, Astronomical Algorithms ch. 7): Julian calendar before 1582 Oct 15, Gregorian from then on;
 *  astronomical year numbering (1 BC = year 0, 2 BC = -1). Works for any date, unlike JavaScript's Date. */
function calendar(d, tzHours = 0) {
  const jd = 2451545.0 + d + tzHours / 24 + 0.5, Z = Math.floor(jd), F = jd - Z;
  let Aa = Z; if (Z >= 2299161) { const al = Math.floor((Z - 1867216.25) / 36524.25); Aa = Z + 1 + al - Math.floor(al / 4); }
  const B = Aa + 1524, C = Math.floor((B - 122.1) / 365.25), D = Math.floor(365.25 * C), E = Math.floor((B - D) / 30.6001);
  const day = B - D - Math.floor(30.6001 * E), month = E < 14 ? E - 1 : E - 13, year = month > 2 ? C - 4716 : C - 4715;
  let mins = Math.floor(F * 1440 + 1e-6); if (mins >= 1440) mins = 1439;
  return { year, month, day, hour: Math.floor(mins / 60), minute: mins % 60, gregorian: Z >= 2299161 };
}
function tonight() {     // 21:00 local standard time at the site, today
  const site = SITES[S.site], now = new Date(), loc = new Date(now.getTime() + site.tz * 3600000);
  return Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth(), loc.getUTCDate(), 21 - site.tz, 0, 0);
}

// ------------------------------------------------------------------ sun, moon and planets (annual motion)
// JPL "Approximate Positions of the Planets", Table 1 (1800-2050), J2000 ecliptic: a, e, I, L, varpi, Omega and their rates per century.
const EL = {
  mercury: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  venus: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255, 0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
  earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
  mars: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  jupiter: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
};
function helio(k, d) {
  const e0 = EL[k], T = d / 36525, el = e0.slice(0, 6).map((v, i) => v + e0[i + 6] * T);
  const [a, e, I, L, wb, Om] = el, w = wb - Om;
  let M = ((L - wb) % 360 + 540) % 360 - 180;
  const es = e * R2D; let E = M + es * Math.sin(M * D2R);
  for (let i = 0; i < 12; i++) { const dE = (M - (E - es * Math.sin(E * D2R))) / (1 - e * Math.cos(E * D2R)); E += dE; if (Math.abs(dE) < 1e-7) break; }
  const xp = a * (Math.cos(E * D2R) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E * D2R);
  const cw = Math.cos(w * D2R), sw = Math.sin(w * D2R), cO = Math.cos(Om * D2R), sO = Math.sin(Om * D2R), cI = Math.cos(I * D2R), sI = Math.sin(I * D2R);
  return [(cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp, (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp, sw * sI * xp + cw * sI * yp];
}
/** geocentric ecliptic (J2000) longitude and latitude of each body, degrees */
const BODIES = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'];
function bodies(d) {
  const out = {}, E = helio('earth', d);
  out.sun = sph([-E[0], -E[1], -E[2]]);
  for (const k of ['mercury', 'venus', 'mars', 'jupiter', 'saturn']) {
    const p = helio(k, d), g = [p[0] - E[0], p[1] - E[1], p[2] - E[2]]; out[k] = sph(g);
    // A5: distance from the earth (AU), true angular diameter (arcsec) and phase angle (sun-planet-earth, deg), for the true-size discs
    const D = Math.hypot(...g), r = Math.hypot(...p), Re = Math.hypot(...E);
    out[k].dist = D; out[k].diam = 2 * Math.atan(RADIUS_KM[k] / (D * AU_KM)) * R2D * 3600;
    out[k].phase = Math.acos(clamp((r * r + D * D - Re * Re) / (2 * r * D), -1, 1)) * R2D;
  }
  // Moon: L. Strous, "Approximate position of the Moon" (aa.quae.nl), ~1 deg; ecliptic of date, moved to J2000 by the precession since 2000
  const L = 218.316 + 13.176396 * d, M = 134.963 + 13.064993 * d, F = 93.272 + 13.229350 * d;
  out.moon = { lon: wrap360(L + 6.289 * Math.sin(M * D2R) - 1.3970 * d / 36525), lat: 5.128 * Math.sin(F * D2R) };
  // phase: elongation from the sun (0 = new, 180 = full)
  const s = out.sun, m = out.moon;
  out.moon.elong = Math.acos(clamp(Math.cos(m.lat * D2R) * Math.cos((m.lon - s.lon) * D2R), -1, 1)) * R2D;
  out.moon.waxing = wrap360(m.lon - s.lon) < 180;
  return out;
}
function sph([x, y, z]) { return { lon: wrap360(Math.atan2(y, x) * R2D), lat: Math.atan2(z, Math.hypot(x, y)) * R2D }; }
// display brightness (V magnitude, typical values — a liberty: they do not vary with distance or phase)
// A5: equatorial radii (km; IAU/NASA fact-sheet values) and flattening, for the true sizes of the planets
const AU_KM = 149597870.7, RADIUS_KM = { mercury: 2439.7, venus: 6051.8, mars: 3396.2, jupiter: 71492, saturn: 60268 }, FLAT = { mercury: 0, venus: 0, mars: 0.00589, jupiter: 0.06487, saturn: 0.09796 };
const BODY_MAG = { mercury: 0.0, venus: -4.2, mars: 0.6, jupiter: -2.3, saturn: 0.6 };

// ------------------------------------------------------------------ the analytic sky (for the check: spherical trigonometry, independent of the 3-D mechanism)
/** altitude/azimuth (deg, azimuth from north through east) of a J2000 RA/Dec for the current latitude, sidereal time and precession setting */
function altAz(raDeg, decDeg) {
  const e = EPS * D2R, a = raDeg * D2R, dd = decDeg * D2R;
  // J2000 equatorial -> ecliptic, add precession in longitude, back to equatorial of date (fixed obliquity, like the machine)
  const x = Math.cos(dd) * Math.cos(a), y = Math.cos(dd) * Math.sin(a), z = Math.sin(dd);
  const ye = y * Math.cos(e) + z * Math.sin(e), ze = -y * Math.sin(e) + z * Math.cos(e);
  const lam = Math.atan2(ye, x) + psiDeg() * D2R, bet = Math.asin(ze);
  const xl = Math.cos(bet) * Math.cos(lam), yl = Math.cos(bet) * Math.sin(lam), zl = Math.sin(bet);
  const yq = yl * Math.cos(e) - zl * Math.sin(e), zq = yl * Math.sin(e) + zl * Math.cos(e);
  const ra = Math.atan2(yq, xl), dec = Math.asin(zq), H = S.lst * D2R - ra, ph = S.lat * D2R;
  const alt = Math.asin(Math.sin(ph) * Math.sin(dec) + Math.cos(ph) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(ph) - Math.cos(dec) * Math.sin(ph) * Math.cos(H));
  return { alt: alt * R2D, az: wrap360(az * R2D), ra: wrap360(ra * R2D), dec: dec * R2D };
}

function reset() {
  for (const k in AXES) { S.run[k].dir = 0; S.run[k].v = 0; S.run[k].knob = k === 'daily' ? 0.35 : 0.4; }
  S.lat = SITES[S.site].lat; S.coupled = true; S.yearsKnob = 0; S.labels = false; S.plabels = false; S.constOn = false; S.shower = false;   // B2 (items 90, 91, 96)
  S.aurora = 'off'; S.nukeT = -1; S.nukeOff = -1;   // B5 (items 106, 108)
  S.coords.meridian = S.coords.equator = S.coords.ecliptic = false;
  setTime(tonight());
  S.run.daily.dir = 1;     // A3 (item 15): daily motion runs from the start (and after Reset), at the knob's default speed
  Object.assign(P, { stars: 1, milky: 0.15, sun: 0.9, moon: 0.9, planets: 0.9, coords: 0.6, cove: 0.04, house: 0.12, smoke: 0, exit: 1, aisle: 0.5, text: 0.4, back: 0, exposure: 0.5 });
  S.mode = 'earth'; S.alien = false;   // A9 (item 44): Reset, like the start, is planetarium mode for Earth
  S.textOn = false; S.textFade = 0; S.textN = 0; S.textWait = 0.4;   // A9: no horizon text in Earth mode (alien mode starts it); A4: the typed text and its direction are kept; A5: it starts typing again
  Object.assign(S.fx, { t: 0, sevenT: -1, lineT: -1, moon2: 0, moon2To: 0, moon2Sky: null, neb: 0, nebTo: 0, nebSky: null, warT: -1, warFade: 0 });   // A9: the alien effects wait for alien mode   // A5: the show clock and the moons start again
}
reset();

global.CT83A = { S, P, NAMES, AXES, SITES, BODIES, BODY_MAG, RADIUS_KM, FLAT, EPS, D2R, R2D, step, rate, yearsRate, YEARS, derive, calendar, psiDeg, bodies, altAz, setTime, tonight, dateOf, gmstDeg, daysFromDate, reset, clamp, wrap360 };
})(window);
