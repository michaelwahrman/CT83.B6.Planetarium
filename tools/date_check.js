/* © 2026 Michael Wahrman. All rights reserved.
 * Disclaimer: These mini-applications are sketches, not final or well-tested code. They are intended to be finger exercises to judge the utility of AI coding for a variety of real-time and/or animated applications. Because some of them are at least somewhat entertaining, I make them available in order to increase the perceived well-being of my fellow biped mammals. Use with caution. Remember that you get what you pay for, generally speaking. No fitness for purpose is implied. Comments, hopefully complements, can be sent to michael.wahrman@gmail.com. Tips are gratefully accepted.
 */
// CT83.A2 date check: the model's sun, moon and planet positions against JPL Horizons (DE441) for a few dates far apart.
// Fetches (once) into research/2026-12-02_jpl-horizons_date-check/, then compares. Usage: node tools/date_check.js
// (c) 2026 Michael Wahrman. All rights reserved.
'use strict';
const fs = require('fs'), path = require('path'), https = require('https');
global.window = global; require('../CT83.A15.Zeiss_astro.js'); const A = global.CT83A;
const DIR = path.join(__dirname, '..', 'research', '2026-12-02_jpl-horizons_date-check');
// calendar date (Julian calendar before 1582 Oct 15, Gregorian after; astronomical years) -> JD (Meeus ch. 7)
function jd(y, m, d, h = 0) { if (m <= 2) { y -= 1; m += 12; } let B = 0; if (y > 1582 || (y === 1582 && (m > 10 || (m === 10 && d >= 15)))) { const a = Math.floor(y / 100); B = 2 - a + Math.floor(a / 4); }
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + h / 24 + B - 1524.5; }
const DATES = [
  ['2026-12-02 02:00', jd(2026, 12, 2, 2)], ['1969-07-20 20:17', jd(1969, 7, 20, 20 + 17 / 60)], ['1900-01-01 00:00', jd(1900, 1, 1)],
  ['1800-06-01 00:00', jd(1800, 6, 1)], ['1600-01-01 00:00 (Greg.)', jd(1600, 1, 1)], ['1054-07-04 00:00 (Jul.)', jd(1054, 7, 4)],
  ['3000-01-01 00:00', jd(3000, 1, 1)], ['-499-03-21 00:00 (Jul., 500 BC)', jd(-499, 3, 21)], ['-2999-01-01 00:00 (Jul., 3000 BC)', jd(-2999, 1, 1)],
  ['-8999-01-01 00:00 (Jul., 9000 BC)', jd(-8999, 1, 1)]];
const BODIES = { sun: 10, moon: 301, mercury: 199, venus: 299, mars: 4, jupiter: 5, saturn: 6 };   // barycentres of Mars, Jupiter, Saturn (the planet-centre ephemerides do not reach back far); the offset is far below 0.01 deg
const get = (url) => new Promise((ok, no) => https.get(url, (r) => { let b = ''; r.on('data', c => b += c); r.on('end', () => ok(b)); }).on('error', no));
const EPS = 23.4392911 * Math.PI / 180, R2D = 180 / Math.PI, D2R = Math.PI / 180;
function eclOf(raDeg, decDeg) { const a = raDeg * D2R, d = decDeg * D2R, x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
  const ye = y * Math.cos(EPS) + z * Math.sin(EPS), ze = -y * Math.sin(EPS) + z * Math.cos(EPS); return { lon: (Math.atan2(ye, x) * R2D + 360) % 360, lat: Math.asin(ze) * R2D }; }
const sep = (a, b) => Math.acos(Math.min(1, Math.sin(a.lat * D2R) * Math.sin(b.lat * D2R) + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.cos((a.lon - b.lon) * D2R))) * R2D;
(async () => {
  const res = {};
  for (const [k, id] of Object.entries(BODIES)) {
    const f = path.join(DIR, `horizons_${k}.txt`);
    if (!fs.existsSync(f) || !fs.readFileSync(f, 'utf8').includes('$$SOE')) {   // fetch, or fetch again over a failed reply
      const url = `https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND='${id}'&OBJ_DATA='NO'&MAKE_EPHEM='YES'&EPHEM_TYPE='OBSERVER'&CENTER='500@399'` +
        `&TLIST_TYPE='JD'&TIME_TYPE='UT'&TLIST=${DATES.map(d => `'${d[1].toFixed(6)}'`).join('%20')}&QUANTITIES='1'&ANG_FORMAT='DEG'&EXTRA_PREC='YES'&CAL_FORMAT='BOTH'`;
      fs.writeFileSync(f, await get(url));
    }
    const t = fs.readFileSync(f, 'utf8'), body = t.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n');
    res[k] = {};   // Horizons sorts the list by time: key the rows by their JD (UT)
    for (const l of body) { const n = l.trim().split(/\s+/).filter(x => /^-?\d+\.\d+$/.test(x)).map(Number); res[k][n[n.length - 3].toFixed(3)] = { ra: n[n.length - 2], dec: n[n.length - 1] }; }
  }
  const rows = [];
  DATES.forEach(([label, J], i) => {
    const d = J - 2451545.0, B = A.bodies(d), r = { date: label, jd: +J.toFixed(5) };
    for (const k in BODIES) { const q = res[k][J.toFixed(3)]; if (!q) { r[k] = null; continue; } const h = eclOf(q.ra, q.dec); r[k] = +sep(B[k], h).toFixed(3); }
    rows.push(r);
  });
  console.log(JSON.stringify(rows, null, 1));
  fs.writeFileSync(path.join(__dirname, '..', 'qa', 'date_check_2026-12-02.json'), JSON.stringify({ source: 'JPL Horizons API (DE441), geocentric astrometric RA/Dec ICRF, converted to the J2000 ecliptic; raw replies in research/2026-12-02_jpl-horizons_date-check/', unit: 'degrees between the model and Horizons', rows }, null, 1));
})();
