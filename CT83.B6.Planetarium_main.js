/* © 2026 Michael Wahrman. All rights reserved.
 * Disclaimer: These mini-applications are sketches, not final or well-tested code. They are intended to be finger exercises to judge the utility of AI coding for a variety of real-time and/or animated applications. Because some of them are at least somewhat entertaining, I make them available in order to increase the perceived well-being of my fellow biped mammals. Use with caution. Remember that you get what you pay for, generally speaking. No fitness for purpose is implied. Comments, hopefully complements, can be sent to michael.wahrman@gmail.com. Tips are gratefully accepted.
 */
/* CT83.B6.Planetarium — main: the frame loop, the console in the right-hand column (lamp dimmers, the four motions with
 * forward / stop / reverse buttons and speed knobs, coordinate projectors, read-outs), keys, pointer, MIDI (the CT45 layer)
 * and the movie recorder (the CT55/CT61/CT71 one, WebCodecs, no sound). Adapted from CT82.A7.Laboratory_main.js.
 * (c) 2026 Michael Wahrman. All rights reserved.
 */
'use strict';
(function () {
const LABEL = 'CT83.B6.Planetarium', DEV_PORT = '9024';
const qs = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const A = window.CT83A, S = A.S, P = A.P;
const canvas = $('gl'), stage = $('stage');
let G;
try { G = CT83GL.create(canvas); }
catch (e) { $('toast').textContent = 'WebGL could not start here: ' + (e && e.message || e); $('toast').classList.add('on'); throw e; }
const REC = { recording: false };
const SR = 48000;

// ------------------------------------------------------------------ sizing
let PW = 0, PH = 0;
function fit() {
  if (REC.recording) return;
  const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight), pr = qs.get('pr') ? Math.max(0.25, Math.min(2, +qs.get('pr'))) : Math.min(window.devicePixelRatio || 1, 2);
  G.resize(w, h, pr); PW = canvas.width; PH = canvas.height;
  prepareRecorder();
}
new ResizeObserver(() => fit()).observe(stage);
let toastT = 0;
function toast(msg, ms = 3500) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }

// ------------------------------------------------------------------ recording (unchanged recorder; picture only)
let FPS = qs.get('fps') === '24' ? 24 : qs.get('fps') === '60' ? 60 : 30;
let take = null, recBusy = false, recReady = '', lastMovie = null;
function recSize() { const s = Math.min(1, 3840 / PW, 2160 / PH); return [Math.max(320, Math.floor(PW * s / 2) * 2), Math.max(180, Math.floor(PH * s / 2) * 2)]; }
let prepT = 0;
function prepareRecorder() {
  clearTimeout(prepT);
  prepT = setTimeout(async () => {
    if (!CT61Rec.supported()) { recReady = 'this browser cannot make movies (use Chrome or Edge)'; syncUI(); return; }
    recReady = 'preparing…'; syncUI();
    const [w, h] = recSize(), f = FPS;
    const pk = await CT61Rec.prepare(w, h, f, SR);
    if (w === recSize()[0] && h === recSize()[1] && f === FPS) recReady = pk ? `${pk.name} (no sound)` : 'no video encoder works at this size';
    syncUI();
  }, 600);
}
async function startRecording() {
  if (recBusy || REC.recording) return;
  if (!CT61Rec.supported()) { toast('This browser cannot make movies — use Chrome or Edge. Everything else works.'); return; }
  recBusy = true; toast('Starting the recorder…');
  const [w, h] = recSize();
  let pk = CT61Rec.cached ? CT61Rec.cached(w, h, FPS) : undefined;
  if (pk === undefined) pk = await CT61Rec.prepare(w, h, FPS, SR);
  recBusy = false;
  if (!pk) { toast('No video encoder works at ' + w + '×' + h + ' here. (' + CT61Rec.tried.slice(-3).join('; ') + ')', 8000); return; }
  if (w !== canvas.width || h !== canvas.height) G.sizeExact(w, h);
  try { take = CT61Rec.Take(canvas, w, h, FPS, SR, pk, null); }
  catch (e) { toast('The recorder could not start: ' + (e && e.message || e)); fit(); return; }
  REC.recording = true; document.body.classList.add('recording');
  toast(`● Recording ${w}×${h}, ${FPS} fps, ${pk.name}, no sound. Press Record again to stop; the MP4 downloads.`, 5000);
  syncUI();
}
async function stopRecording() {
  if (!REC.recording || !take) return;
  const t = take; take = null; REC.recording = false; document.body.classList.remove('recording'); syncUI();
  if (t.frames === 0) { t.abort(); toast('Nothing was recorded.'); fit(); return; }
  toast(`Finishing the movie (${t.frames} frames)…`, 60000);
  let blob;
  try { blob = await t.finish(); } catch (e) { toast('The movie failed in the browser encoder: ' + (e && e.message || e), 12000); fit(); return; }
  const name = `${LABEL}_movie_${stamp()}.mp4`, url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 120000);
  lastMovie = { name, bytes: blob.size, frames: t.frames, seconds: t.seconds, w: t.w, h: t.h, fps: t.fps, codec: t.codec };
  $('toast').innerHTML = `Movie downloaded: <b>${name}</b> — ${t.seconds.toFixed(1)} s, ${t.w}×${t.h}, ${t.fps} fps, ${(blob.size / 1048576).toFixed(1)} MB (in your Downloads folder)`;
  $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 12000);
  fit();
}
function stamp() { const d = new Date(), p2 = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`; }
async function savePicture(name) {
  G.render(); const url = canvas.toDataURL('image/jpeg', 0.92);
  name = name || `${LABEL}_${stamp()}.jpg`;
  if (location.protocol.startsWith('http') && location.port === DEV_PORT) {
    try { const r = await fetch('/save/' + name, { method: 'POST', body: url }); toast(await r.text()); return; } catch { /* fall through */ }
  }
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast('Picture saved: ' + name);
}

// ------------------------------------------------------------------ actions (buttons, keys and MIDI all come here)
const motor = (k, dir) => () => { S.run[k].dir = S.run[k].dir === dir && dir !== 0 ? 0 : dir; };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];   // B2
const ACT = {
  restart: () => { const world = S.mode; A.reset(); setMode(world === 'alien' ? 'alien' : 'earth');   // B1 (item 85): Reset keeps the world you are in   // A11 (item 52)
    houseFade = null; backFade = null; preShowHouse = P.house; ACT.housedown(); homeTo = null; latKnobSave = null; G.setView('seat');   /* B5 (item 104): Reset goes back to the Seat camera, the default again (B4: Sky) */ toast('Reset: tonight at 9 pm at ' + A.SITES[S.site].name + ', daily motion running, house lights going down.'); },
  record: () => (REC.recording ? stopRecording() : startRecording()),
  info: () => document.body.classList.toggle('info'),
  allstop: () => { for (const k in A.AXES) S.run[k].dir = 0; S.yearsKnob = 0; },
  home: () => driveLat(A.SITES[S.site].lat, false),
  // A2: the southern hemisphere: the latitude motor drives the pole height to the mirror of the theatre's latitude (Hayden 40.78 N -> 40.78 S)
  // at the motor's top speed, like an operator turning the latitude speed up and pressing reverse; pressed again it drives back north.
  south: () => { const t = A.SITES[S.site].lat, goingSouth = homeTo !== null ? homeTo < 0 : S.lat < 0; driveLat(goingSouth ? t : -t, true); },
  // A2: house lights fade down to off, and back up to the level they had before the show (HOUSE_FADE_S seconds each way)
  housedown: () => { if (P.house > 0.01 && !houseFade) preShowHouse = P.house; else if (houseFade && houseFade.to > 0) preShowHouse = houseFade.to; houseFade = { from: P.house, to: 0, t: 0 }; },
  houseup: () => { houseFade = { from: P.house, to: preShowHouse, t: 0 }; },
  labels: () => { S.labels = !S.labels; },
  // B2 (items 90-98)
  constel: () => { S.constOn = !S.constOn; },                       // item 90: constellation lines and names together
  plabels: () => { S.plabels = !S.plabels; },                       // item 91: planet names
  season: (k) => {                                                  // item 93: 9 pm local on the day of the equinox or solstice, this year; seasons follow the hemisphere
    const tz = A.SITES[S.site].tz, c = A.calendar(S.days, tz), south = S.lat < 0;
    const MD = { spring: [3, 20], summer: [6, 21], fall: [9, 22], winter: [12, 21] }, SW = { spring: 'fall', fall: 'spring', summer: 'winter', winter: 'summer' };
    const [m, d] = MD[south ? SW[k] : k], t = new Date(Date.UTC(2000, m - 1, d, 21 - tz, 0, 0)); t.setUTCFullYear(c.year);
    seasonGlide(t.getTime()); toast(`${k[0].toUpperCase() + k.slice(1)}${south ? ' (southern hemisphere)' : ''}: ${MONTHS[m - 1]} ${d}, ${c.year}, 9 pm`); },
  dateText: () => {                                                 // item 94: the sky's date and time into the horizon text, typed again
    S.textMsg = skyDateString(); dateLive = true;                   // B3 (item 101): it then follows the date until the text is typed over
    $('txt').value = S.textMsg; G.setText(S.textMsg, S.textDir); S.textOn = false; ACT.text(); },
  setPlace: () => {                                                 // item 95: the theatre's latitude and longitude
    const la = parseFloat($('inLat').value), lo = parseFloat($('inLon').value);
    if (!(Math.abs(la) <= 90) || !(Math.abs(lo) <= 180)) { toast('Latitude from −90 to 90 (north +), longitude from −180 to 180 (east +).'); return; }
    A.SITES.custom = { name: `Your place (${la.toFixed(2)}°, ${lo.toFixed(2)}°)`, lat: la, lon: lo, tz: Math.round(lo / 15) };   // time zone from the longitude (a choice: real zones differ)
    let o = $('site').querySelector('option[value="custom"]'); if (!o) { o = document.createElement('option'); o.value = 'custom'; $('site').appendChild(o); }
    o.textContent = A.SITES.custom.name; S.site = 'custom'; $('site').value = 'custom';
    S.run.latitude.dir = 0; homeTo = null; S.lat = la; A.derive(); toast(`Theatre set to latitude ${la.toFixed(2)}°, longitude ${lo.toFixed(2)}° (clock time zone UT${A.SITES.custom.tz < 0 ? '−' : '+'}${Math.abs(A.SITES.custom.tz)}).`); },
  shower: () => { S.shower = !S.shower; },                          // item 96: Geminid meteor shower on/off
  meteor: () => { if (!G.spawnMeteor(false)) toast('No room for a meteor above the horizon.'); },   // item 97: one meteor
  moonOn: () => { P.moon = P.moon > 0.01 ? 0 : 0.9; },
  compass: () => { document.body.classList.toggle('nocompass'); },   // B6 (item 110)
  // B5 (item 105): time speed. The rates are set on the existing motors: daily motion for minutes and hours a second, coupled annual
  // motion for whole days at the same time of night (so the Moon's phase changes from night to night), and a glide to the next dawn.
  t1: () => timePace(1), t10: () => timePace(10), t60: () => timePace(60),
  days: () => { S.run.daily.dir = 0; S.coupled = true; const a = A.AXES.annual; S.run.annual.knob = Math.log(1 / a.lo) / Math.log(a.hi / a.lo); S.run.annual.dir = 1; toast('Day by day: one day a second at the same time of night.'); },
  dawn: () => { const d = nextDawn(); if (d === null) { toast('No dawn in the next 2 days here (polar day or night).'); return; }
    glide = { d0: S.days, N: 0, r: d - S.days, t: 0, dur: 2 + 4 * (d - S.days) }; const c = A.calendar(d, A.SITES[S.site].tz);
    toast(`Dawn: ${MONTHS[c.month - 1]} ${c.day}, ${String(c.hour).padStart(2, '0')}:${String(c.minute).padStart(2, '0')} (Sun 6° below the horizon)`); },
  // B5 (item 106): aurora off -> low in the north -> overhead -> off
  aurora: () => { S.aurora = S.aurora === 'off' ? 'north' : S.aurora === 'north' ? 'overhead' : 'off'; },
  // B5 (item 108): the nuclear burst in low Earth orbit; pressed while it runs, it ends (3 s fade)
  nuke: () => { if (S.nukeT >= 0 && S.nukeOff < 0) S.nukeOff = 0; else { S.nukeT = 0; S.nukeOff = -1; } },              // item 98: our Moon (its phase comes from the date)
  text: () => { S.textOn = !S.textOn; if (S.textOn) { S.textN = 0; S.textWait = 0.4; } if (S.textOn && !S.textMsg.trim()) toast('Type the text in the Horizon text box first.'); },   // A4; A5: Show starts the typing again
  // A14 (item 65): each effect is an on/off switch. A switch pressed by hand also cancels that effect's auto cue until Reset.
  world: () => setMode(S.mode === 'alien' ? 'earth' : 'alien'),   // B1 (item 85): the Alien world button: Earth (the default) or the alien world
  seven: () => { const F = S.fx; F.hand.seven = true; if (F.sevenT >= 0) F.sevenT = -1; else { F.sevenT = SAT.seven; F.age7 = 0; } },   // A14: first line on (spread across its path, emerging one by one) or off (A5-A13: sent the line again)
  moon2: () => { S.fx.hand.moon2 = true; S.fx.moon2To = S.fx.moon2To > 0 ? 0 : 1; },   // A8 (item 37): the half-size moon like ours, out or in (A5-A7: the large moon, removed in A8)
  // A20 (items 75-79): the new effects, each its own on/off switch (on at start and Reset). Switching the row or the rosette on starts it from the beginning.
  pl3: () => { S.fx.pl3 = !S.fx.pl3; },
  fast: () => { const F = S.fx; F.fast = !F.fast; if (F.fast) F.fastT = 0; },
  ros: () => { const F = S.fx; F.ros = !F.ros; if (F.ros) F.rosT = 0; },
  belt: () => { S.fx.belt = !S.fx.belt; },
  frag: () => { S.fx.frag = !S.fx.frag; },
  line2: () => { const F = S.fx; F.hand.line = true; if (F.lineT >= 0) F.lineT = -1; else { F.lineT = SAT.line; F.ageL = 0; } },   // A14: second line on or off (A8-A13: sent the line again)
  backlights: () => { const up = !(backFade ? backFade.to > 0 : P.back > 0.01); backFade = { from: P.back, to: up ? 0.8 : 0, t: 0 }; },   // A6: reveal the dome's frame
  couple: () => { S.coupled = !S.coupled; },
  meridian: () => { S.coords.meridian = !S.coords.meridian; },
  equator: () => { S.coords.equator = !S.coords.equator; },
  ecliptic: () => { S.coords.ecliptic = !S.coords.ecliptic; },
  picture: () => savePicture(),
  midi: () => startMidi(),
  bar: () => document.body.classList.toggle('nobar'),
};
for (const k of ['spring', 'summer', 'fall', 'winter']) ACT[k] = () => ACT.season(k);
// B6 (item 110): a compass strip at the bottom of the picture: the direction the camera looks (azimuth, from north through east) and
// how high it looks. Ticks every 5 deg, labels every 45 deg, 120 deg of horizon across the strip. Our Moon is marked on it when it is up.
const COMPASS_NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
function compassName(az) { return ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(((az % 360) + 360) % 360 / 45) % 8]; }
function drawCompass() {
  const cv = $('compass'); if (document.body.classList.contains('nocompass')) return;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, d = G.camDir, span = 120, pxd = W / span;
  g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(20,22,24,0.55)'; g.fillRect(0, 0, W, H - 14);
  g.font = '11px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let a = Math.ceil((d.az - span / 2) / 5) * 5; a <= d.az + span / 2; a += 5) {
    const x = W / 2 + (a - d.az) * pxd, aw = ((a % 360) + 360) % 360, big = aw % 45 === 0;
    g.strokeStyle = big ? 'rgba(240,236,224,0.9)' : 'rgba(240,236,224,0.45)'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, big ? 9 : 5); g.stroke();
    if (big) { g.fillStyle = aw === 0 ? '#ff8a70' : 'rgba(240,236,224,0.95)'; g.fillText(COMPASS_NAMES[aw / 45], x, 19); }
  }
  const mAz = G.bodyAz.moon, mAlt = G.bodyAlt.moon;
  if (P.moon > 0.01 && S.mode !== 'alien' && mAlt > 0 && mAz !== undefined) { let da = ((mAz - d.az + 540) % 360) - 180;
    const x = W / 2 + Math.max(-span / 2, Math.min(span / 2, da)) * pxd; g.fillStyle = '#f0ece0'; g.beginPath(); g.arc(x, 26, 3, 0, 7); g.fill();
    if (Math.abs(da) > span / 2) { g.fillText(da < 0 ? '◀' : '▶', x + (da < 0 ? 9 : -9), 26); } }
  g.fillStyle = '#f2b552'; g.beginPath(); g.moveTo(W / 2 - 5, 0); g.lineTo(W / 2 + 5, 0); g.lineTo(W / 2, 7); g.fill();
  g.fillStyle = 'rgba(240,236,224,0.9)'; g.fillText(`${Math.round(d.az) % 360}° ${compassName(d.az)} · looking ${Math.round(d.alt)}° ${d.alt >= 0 ? 'up' : 'down'}${P.moon > 0.01 && S.mode !== 'alien' && mAlt > 0 ? ' · ● Moon' : ''}`, W / 2, H - 6);
}
function timePace(minPerSec) {   // B5 (item 105): daily motion at this many minutes of clock time per second
  const a = A.AXES.daily, r = minPerSec * 360.98564736629 / 1440; S.run.annual.dir = 0; S.run.daily.knob = Math.log(r / a.lo) / Math.log(a.hi / a.lo); S.run.daily.dir = 1;
  toast(`Time: ${minPerSec < 60 ? minPerSec + ' min' : minPerSec / 60 + ' hour'} a second.`); }
function sunAlt(d) {   // B5: the Sun's altitude at clock reading d (days from J2000), at the current latitude
  const save = S.days; S.days = d; A.derive(); const s = A.bodies(d).sun, e = A.EPS * A.D2R, l = s.lon * A.D2R, b = s.lat * A.D2R;
  const x = Math.cos(b) * Math.cos(l), y = Math.cos(b) * Math.sin(l), z = Math.sin(b), yq = y * Math.cos(e) - z * Math.sin(e), zq = y * Math.sin(e) + z * Math.cos(e);
  const h = A.altAz(A.wrap360(Math.atan2(yq, x) * A.R2D), Math.asin(zq) * A.R2D).alt; S.days = save; A.derive(); return h; }
function nextDawn() {   // the next time the Sun rises through 6 deg below the horizon (civil dawn), searched minute by minute over 2 days
  const step = 1 / 1440; let prev = sunAlt(S.days + step);
  for (let d = S.days + 2 * step; d < S.days + 2; d += step) { const h = sunAlt(d); if (prev < -6 && h >= -6) return d; prev = h; }
  return null; }
// B3 (item 100): the season buttons glide there instead of jumping. The time of day moves smoothly to 9 pm while the date steps a whole
// day at a time (like the coupled annual motion: the sky turns about 1 degree a day, it does not spin round once a day); 4 s, eased.
let glide = null;
const GLIDE_S = 4;
function seasonGlide(ms) { const d1 = A.daysFromDate(ms), D = d1 - S.days, N = Math.round(D); glide = { d0: S.days, N, r: D - N, t: 0 }; }
// B3 (item 101): while the horizon text is the sky's date (Date & time), it follows the date and time
let dateLive = false;
function skyDateString() {
  const c = A.calendar(S.days, A.SITES[S.site].tz), h12 = ((c.hour + 11) % 12) + 1;
  return `${MONTHS[c.month - 1]} ${c.day}, ${c.year}   ${h12}:${String(c.minute).padStart(2, '0')} ${c.hour < 12 ? 'AM' : 'PM'}`;
}   // B2 (item 93): one button each
for (const k in A.AXES) { ACT[k + '+'] = motor(k, 1); ACT[k + '-'] = motor(k, -1); ACT[k + '0'] = motor(k, 0); }
// A19 (items 71-73): the alien world is the only mode (Earth, Southern Reach and War in Space removed). setMode('alien') is kept
// as the start/Reset of the alien world: made-up sky, its own moon (ours off) and its satellites, all up at once.
// B1 (item 85): two worlds again. 'earth' (the default at start): our stars (the Earth star plates), our Moon, Sun and planets, the
// photographic Milky Way (item 88), no alien effects. 'alien': the A19/A20 alien world, chosen with the Alien world button.
function setMode(m) {
  const F = S.fx;
  S.mode = m === 'alien' ? 'alien' : 'earth'; F.hand = {}; delete F.age7; delete F.ageL;   // A14: Reset clears the hand switches; both lines use the shared emerge clock again
  F.satAge = 0;   // A13: the satellites emerge again
  if (S.mode === 'alien') { S.alien = true; Object.assign(F, { t: 0, sevenT: SAT.seven, lineT: SAT.line, moon2: 1, moon2To: 1, moon2Sky: null, pl3: true, fast: false, fastT: -60, ros: false, rosT: 0, belt: true, frag: true }); }   // B1 (item 86): fast satellites and rosette start off   // A20 (items 75-79): the rest on at once; item 81: the fast row's first pass starts 60 s after it is switched on   // A11 (item 52): moon and satellites on at once
  else { S.alien = false; Object.assign(F, { t: 0, sevenT: -1, lineT: -1, moon2: 0, moon2To: 0, moon2Sky: null, pl3: false, fast: false, fastT: -60, ros: false, rosT: 0, belt: false, frag: false }); }   // B1 (items 85, 87): Earth: no alien effects
  S.textOn = false;   // A11 (item 57): horizon text off by default (X or Horizon text starts it)
}
// B1 (item 87): the alien world's own effects work only in the alien world (their switches are hidden in Earth mode, and keys/MIDI do nothing there)
for (const k of ['seven', 'moon2', 'pl3', 'fast', 'ros', 'belt', 'frag', 'line2']) { const f = ACT[k]; ACT[k] = () => { if (S.mode === 'alien') f(); }; }
let homeTo = null;     // the latitude "return": drive to the home latitude and stop there (UPP 23/5 had automatic returns; for the Model VI it is a guess)
let latKnobSave = null;   // A2: the latitude speed knob before the Southern hemisphere button turned it to full
function driveLat(t, fast) {
  if (fast) { if (latKnobSave === null) latKnobSave = S.run.latitude.knob; S.run.latitude.knob = 1; }
  S.run.latitude.dir = Math.sign(t - S.lat) || 0; homeTo = S.run.latitude.dir ? t : null;
  if (!homeTo && latKnobSave !== null) { S.run.latitude.knob = latKnobSave; latKnobSave = null; }
}
const TEXT_FADE_S = 1.5;   // A4: horizon text fade in/out, seconds (choice)
const TYPE_CPS = 7;       // A5: letters typed a second (choice); A7 typed irregularly; A8 (item 40): regular again, one letter every 1/7 s
const SAT = { seven: 8600, line: 0, sevenWrap: 29500, lineWrap: 8400 };   // A16 (item 68): the lines are 2.5x longer, so each takes longer to pass before it comes round again   // A13 (item 62): the 12-moon line starts spread across the sky and comes round again after an hour   // A13 (item 62): the twelve satellites start spread over the whole line and emerge one by one (F.satAge)   // A11 (item 52): where the two lines of satellites start (all up), and when each line comes round again (choices)
const FX_CUE = { seven: 20, line: 100 };   // A5: show-clock cues, seconds after start or Reset (choice): the seven moons; A8: the second line, the nebula
const MOON2_FADE_S = 3;              // A8: fades (choices)
const BACK_FADE_S = 6;    // A6: back lights fade up or down in 6 s (choice)
let backFade = null;
const HOUSE_FADE_S = 8;   // A2: seconds for a house-light fade, down or up (choice, see the .md)
let houseFade = null, preShowHouse = P.house;

// ------------------------------------------------------------------ the console (built here so the layout is in one place)
const LAMPS = ['stars', 'milky', 'sun', 'moon', 'planets', 'coords', 'cove', 'house', 'smoke', 'exit', 'aisle', 'text', 'back', 'starblur'];   // A18: Star blur knob back (a real image blur)   // A17: nebula and Star blur knobs removed   // A15 (item 67): Star blur knob   // A13 (item 61): nebula knobs   // A10 (item 51): twinkle removed   // A6: back lights   // A4: text   // A3: aisle lights
function knobHTML(id, label, small) { return `<div class="knob${small ? ' sm' : ''}" id="k_${id}" data-k="${id}" title="${label}: drag up/down, wheel; double-click resets"><div class="cap"><i></i></div><span>${label}</span><b id="kv_${id}"></b></div>`; }
$('lamps').innerHTML = LAMPS.map(k => knobHTML(k, A.NAMES[k])).join('');
$('motions').innerHTML = Object.keys(A.AXES).map(k => `<div class="mrow"><span class="mname">${A.AXES[k].name}</span>
  <button class="pb" id="b_${k}-" data-a="${k}-" title="Reverse">◀</button><button class="pb stop" id="b_${k}0" data-a="${k}0" title="Stop">■</button><button class="pb" id="b_${k}+" data-a="${k}+" title="Forward">▶</button>
  ${knobHTML('spd_' + k, 'Speed', true)}<em id="rv_${k}"></em></div>`).join('');
$('yearsK').innerHTML = knobHTML('years', 'Years');
$('site').innerHTML = Object.entries(A.SITES).map(([k, s]) => `<option value="${k}">${s.name}</option>`).join('');
$('site').onchange = (e) => { S.site = e.target.value; ACT.restart(); syncUI(); };
$('view').innerHTML = G.VIEW_NAMES.map(v => `<option value="${v}">${v[0].toUpperCase() + v.slice(1)}</option>`).join('') + '<option value="">(free)</option>';
$('view').onchange = (e) => { if (e.target.value) G.setView(e.target.value); };
// A4: horizon text
$('txt').value = S.textMsg; $('txtDir').value = S.textDir; G.setText(S.textMsg, S.textDir);   // A5: the initial line
$('txt').oninput = (e) => { dateLive = false; S.textMsg = e.target.value; G.setText(S.textMsg, S.textDir); };
$('txt').onkeydown = (e) => { if (e.key === 'Enter') { e.target.blur(); if (!S.textOn) { ACT.text(); syncUI(); } } };
$('txtDir').onchange = (e) => { S.textDir = e.target.value; G.setText(S.textMsg, S.textDir); };
$('fps').value = String(FPS); $('fps').onchange = (e) => { FPS = +e.target.value; prepareRecorder(); };
document.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => { ACT[b.dataset.a](); syncUI(); }));
$('barBtn').onclick = () => ACT.bar();
$('expo').oninput = (e) => { P.exposure = +e.target.value; };

const KDEF = {};
for (const k of LAMPS) KDEF[k] = P[k];
for (const k in A.AXES) KDEF['spd_' + k] = S.run[k].knob;
KDEF.years = 0.5;
// the Years knob is bipolar: 0..1 on the widget, centre (0.5) = stop
const kget = (id) => (id === 'years' ? (S.yearsKnob + 1) / 2 : id.startsWith('spd_') ? S.run[id.slice(4)].knob : P[id]);
const kset = (id, v) => { v = Math.max(0, Math.min(1, v));
  if (id === 'years') { const y = 2 * v - 1; S.yearsKnob = Math.abs(y) < A.YEARS.dead ? 0 : y; }
  else if (id.startsWith('spd_')) S.run[id.slice(4)].knob = v; else { P[id] = v; if (id === 'house') houseFade = null; if (id === 'back') backFade = null; } };
document.querySelectorAll('.knob').forEach(el => {
  const id = el.dataset.k; let drag = null;
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); drag = { y: e.clientY, v: kget(id) }; e.preventDefault(); });
  el.addEventListener('pointermove', (e) => { if (!drag) return; kset(id, drag.v + (drag.y - e.clientY) / 160); syncUI(); });
  el.addEventListener('pointerup', () => { drag = null; }); el.addEventListener('pointercancel', () => { drag = null; });
  el.addEventListener('wheel', (e) => { e.preventDefault(); kset(id, kget(id) - Math.sign(e.deltaY) * 0.03); syncUI(); }, { passive: false });
  el.addEventListener('dblclick', () => { kset(id, KDEF[id]); syncUI(); });
});

const p2 = (x) => String(x).padStart(2, '0');
function hms(deg) { const h = A.wrap360(deg) / 15, H = Math.floor(h), M = Math.floor((h - H) * 60), Sx = Math.floor(((h - H) * 60 - M) * 60); return `${p2(H)}h ${p2(M)}m ${p2(Sx)}s`; }
let lastSync = 0;
function syncUI() {
  lastSync = performance.now();
  document.querySelectorAll('.knob').forEach(el => {
    const id = el.dataset.k, v = kget(id); el.querySelector('.cap').style.transform = `rotate(${-135 + 270 * v}deg)`;
    $('kv_' + id).textContent = id === 'years' ? fmtYears() : id.startsWith('spd_') ? fmtRate(id.slice(4)) : Math.round(v * 100);
  });
  for (const k in A.AXES) {
    const r = S.run[k];
    $(`b_${k}+`).classList.toggle('lit', r.dir > 0); $(`b_${k}-`).classList.toggle('lit', r.dir < 0); $(`b_${k}0`).classList.toggle('lit', r.dir === 0);
    $('rv_' + k).textContent = Math.abs(r.v) > 1e-4 ? (r.v > 0 ? '▶ ' : '◀ ') + Math.abs(r.v).toPrecision(2) : '';
  }
  $('b_couple').classList.toggle('lit', S.coupled); $('b_couple').textContent = S.coupled ? 'Coupled' : 'Uncoupled';
  for (const c of ['meridian', 'equator', 'ecliptic']) $('b_' + c).classList.toggle('lit', S.coords[c]);
  $('ro_lat').textContent = (S.lat >= 0 ? 'N ' : 'S ') + Math.abs(S.lat).toFixed(2) + '°';
  $('ro_lst').textContent = hms(S.lst);
  const tz = A.SITES[S.site].tz, cl = A.calendar(S.days, tz), cu = A.calendar(S.days, 0);
  $('ro_date').textContent = fmtCal(cl) + (cl.gregorian ? '' : ' Jul.');
  $('ro_time').textContent = `${p2(cl.hour)}:${p2(cl.minute)} UT${tz < 0 ? '−' : '+'}${Math.abs(tz)}`;
  $('ro_ut').textContent = `${fmtCal(cu)} ${p2(cu.hour)}:${p2(cu.minute)}`;
  $('ro_year').textContent = S.year.toFixed(1);
  $('ro_warn').textContent = accuracyNote(S.year);
  $('b_south').classList.toggle('lit', homeTo !== null ? homeTo < 0 : S.lat < 0);
  $('b_labels').classList.toggle('lit', S.labels);
  // B2
  $('b_const').classList.toggle('lit', !!S.constOn); $('b_plabels').classList.toggle('lit', !!S.plabels); $('b_shower').classList.toggle('lit', !!S.shower);
  { const ab = $('b_aurora'); ab.classList.toggle('lit', S.aurora !== 'off'); ab.textContent = 'Aurora: ' + ({ off: 'OFF', north: 'NORTH', overhead: 'OVERHEAD' })[S.aurora]; }   // B5
  $('b_nuke').classList.toggle('lit', S.nukeT >= 0 && S.nukeOff < 0);
  { const dv = S.run.daily.v, av = S.run.annual.v, mps = dv / 360.98564736629 * 1440;   // B5 (item 105): the pace of the clock
    $('timeSt').textContent = Math.abs(av) > 0.01 ? `Time: ${Math.abs(av).toPrecision(2)} day${Math.abs(av) >= 1.5 ? 's' : ''} a second${av < 0 ? ', backward' : ''}` : Math.abs(mps) > 0.01 ? `Time: ${Math.abs(mps) >= 60 ? (Math.abs(mps) / 60).toPrecision(2) + ' hr' : Math.abs(mps).toPrecision(2) + ' min'} a second${mps < 0 ? ', backward' : ''}` : 'Time: stopped'; }
  $('b_compass').classList.toggle('lit', !document.body.classList.contains('nocompass'));   // B6
  $('b_moonOn').classList.toggle('lit', P.moon > 0.01); $('b_moonOn').textContent = P.moon > 0.01 ? 'Our Moon: ON' : 'Our Moon: OFF';
  { const b = G.bodyState.moon, alt = G.bodyAlt.moon;
    $('moonSt').textContent = !b ? '' : `${Math.round((1 - Math.cos(b.elong * Math.PI / 180)) / 2 * 100)} % lit, ${b.waxing ? 'waxing' : 'waning'} · ${alt > 0 ? 'up, ' + alt.toFixed(0) + '° high, in the ' + compassName(G.bodyAz.moon) : 'below the horizon now'}`; }
  for (const [b, on] of [['b_seven', S.fx.sevenT >= 0], ['b_line2', S.fx.lineT >= 0], ['b_moon2', S.fx.moon2To > 0], ['b_back', backFade ? backFade.to > 0 : P.back > 0.01], ['b_pl3', !!S.fx.pl3], ['b_fast', !!S.fx.fast], ['b_ros', !!S.fx.ros], ['b_belt', !!S.fx.belt], ['b_frag', !!S.fx.frag]]) { $(b).classList.toggle('lit', on); $(b).textContent = on ? 'ON' : 'OFF'; }   // A14 (item 65): every effect switch says ON or OFF
  document.body.classList.toggle('earth', S.mode !== 'alien'); $('b_world').classList.toggle('lit', S.mode === 'alien'); $('b_world').textContent = S.mode === 'alien' ? 'Alien world: ON' : 'Alien world: OFF';   // B1 (items 85, 87)
  // A19: the Mode plate is removed   // $('modeSt').textContent = S.mode === 'war' ? (S.fx.warT < G.WAR.len ? `War in Space: ${S.fx.warT.toFixed(1)} of ${G.WAR.len} s` : 'War in Space: ended, holding black. Choose a mode') : S.mode === 'alien' ? 'Planetarium mode for alien world' : 'Planetarium mode for Earth';
  { const F = S.fx; $('fxSt').textContent = F.sevenT < 0 && !F.hand.seven && F.t < FX_CUE.seven ? `Auto cue: first line on in ${Math.max(0, Math.ceil(FX_CUE.seven - F.t))} s` : F.lineT < 0 && !F.hand.line && F.t < FX_CUE.line ? `Auto cue: second line on in ${Math.ceil(FX_CUE.line - F.t)} s` : 'Auto cues done (Reset starts them again)'; }   // A14: names match the switches
  $('b_text').classList.toggle('lit', S.textOn); $('b_text').textContent = S.textOn ? 'Hide text' : 'Show text';
  $('b_housedown').classList.toggle('lit', !!houseFade && houseFade.to === 0); $('b_houseup').classList.toggle('lit', !!houseFade && houseFade.to > 0);
  $('site').value = S.site; $('view').value = G.viewName; $('expo').value = P.exposure;
  $('b_record').classList.toggle('on', REC.recording); $('b_record').textContent = REC.recording ? 'Stop rec' : 'Record';
  $('recSt').textContent = REC.recording && take ? `● ${take.w}×${take.h} @ ${take.fps} · ${take.codec}` : `Movie: ${recSize().join('×')} @ ${FPS} fps · ${recReady}`;
  $('midiSt').textContent = midi.status;
}
function fmtCal(c) { const y = c.year < 0 ? '−' + String(-c.year).padStart(4, '0') : String(c.year).padStart(4, '0'); return `${y}-${p2(c.month)}-${p2(c.day)}`; }
function fmtYears() { const r = A.yearsRate(); if (!r) return 'stop'; const a = Math.abs(r); return (r > 0 ? '▶ ' : '◀ ') + (a >= 100 ? a.toFixed(0) : a.toFixed(1)) + ' yr/s'; }
// what the date range does to the accuracy (measured against JPL Horizons, qa/DATE_CHECK.md)
function accuracyNote(y) {
  if (y >= 1800 && y <= 2050) return '';
  if (y >= -3000 && y <= 3000) return 'Outside 1800–2050: planet and moon positions lose accuracy (see About, "Dates")';
  return 'Far from today: planets and moon are only indicative; precession is the linear rate (see About, "Dates")';
}
function fmtRate(k) { const v = A.rate(k); return (v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2)) + ' ' + A.AXES[k].unit; }

// ------------------------------------------------------------------ pointer on the picture: look around
const pointers = new Map(); let drag = null, pinch = null;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; drag = null; return; }
  drag = { lx: e.clientX, ly: e.clientY, pan: e.button === 2 || e.shiftKey };
});
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); G.zoom(pinch.d / d); pinch.d = d; return; }
  if (!drag) return;
  const mx = e.clientX - drag.lx, my = e.clientY - drag.ly; if (drag.pan) G.pan(mx, my); else G.orbit(mx, my);
  drag.lx = e.clientX; drag.ly = e.clientY;
});
function endPointer(e) { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; drag = null; syncUI(); }
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); G.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
canvas.addEventListener('dblclick', () => { G.setView('seat'); syncUI(); });

// ------------------------------------------------------------------ keys
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'd') ACT['daily+'](); else if (k === 'e') ACT['daily-']();
  else if (k === 'y') ACT['annual+'](); else if (k === 't') ACT['annual-']();
  else if (k === 'l') ACT['latitude+'](); else if (k === 'k') ACT['latitude-']();
  else if (k === 'p') ACT['precession+'](); else if (k === 'o') ACT['precession-']();
  else if (k === ' ') { e.preventDefault(); ACT.allstop(); }
  else if (k === 'm') ACT.meridian(); else if (k === 'q') ACT.equator(); else if (k === 'c') ACT.ecliptic();
  else if (k === 'n') ACT.labels(); else if (k === 'x') ACT.text(); else if (k === 'j') ACT.seven(); else if (k === 'b') ACT.moon2(); else if (k === 'a') ACT.line2(); else if (k === 'w') ACT.backlights(); else if (k === '7') ACT.pl3(); else if (k === '8') ACT.fast(); else if (k === '9') ACT.ros(); else if (k === '0') ACT.belt(); else if (k === 'z') ACT.frag();   /* A20 */ else if (k === 's') ACT.south(); else if (k === 'g') ACT.housedown(); else if (k === 'u') ACT.houseup();
  else if (k === 'r') ACT.restart(); else if (k === 'v') ACT.record();
  else if (k === 'h') ACT.bar(); else if (k === 'i' || k === '?') ACT.info();
  else if (k >= '1' && k <= String(G.VIEW_NAMES.length)) G.setView(G.VIEW_NAMES[+k - 1]);
  else if (k === 'f') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); }
  else return;
  syncUI();
});

// ------------------------------------------------------------------ MIDI (the CT45 layer)
const midi = { hub: null, status: 'MIDI off', order: new Map() };
const KNOB_PARAMS = ['spd_daily', 'spd_annual', 'spd_latitude', 'spd_precession', 'years', 'stars', 'milky', 'sun', 'moon', 'planets', 'cove', 'house', 'smoke', 'text', 'back', 'starblur'];   // A18: Star blur back   // A17: nebula and Star blur knobs removed   // A10: Twinkle knob removed; A13: nebula knobs added at the end
const BUTTON_ACTIONS = [['Daily ▶', ACT['daily+']], ['Daily ◀', ACT['daily-']], ['Annual ▶', ACT['annual+']], ['Annual ◀', ACT['annual-']],
  ['Latitude ▶', ACT['latitude+']], ['Latitude ◀', ACT['latitude-']], ['Precession ▶', ACT['precession+']], ['Precession ◀', ACT['precession-']],
  ['All stop', ACT.allstop], ['Meridian', ACT.meridian], ['Equator', ACT.equator], ['Ecliptic', ACT.ecliptic], ['Record', ACT.record],
  ['Next view', () => G.setView(G.VIEW_NAMES[(G.VIEW_NAMES.indexOf(G.viewName) + 1) % G.VIEW_NAMES.length])], ['Reset', ACT.restart],
  ['House lights down', ACT.housedown], ['House lights up', ACT.houseup], ['Labels', ACT.labels], ['Southern hemisphere', ACT.south], ['Horizon text', ACT.text], ['First line of moons on/off', ACT.seven], ['Second moon on/off', ACT.moon2], ['Second line of moons on/off', ACT.line2], ['Back lights', () => ACT.backlights()], ['Planets on/off', ACT.pl3], ['Fast satellites on/off', ACT.fast], ['Rosette on/off', ACT.ros], ['Asteroid belt on/off', ACT.belt], ['Moon fragments on/off', ACT.frag], ['Alien world on/off', () => ACT.world()], ['Constellations', ACT.constel], ['Planet names', ACT.plabels], ['Spring', () => ACT.season('spring')], ['Summer', () => ACT.season('summer')], ['Fall', () => ACT.season('fall')], ['Winter', () => ACT.season('winter')], ['Date into text', ACT.dateText], ['Meteor shower', ACT.shower], ['One meteor', ACT.meteor], ['Our Moon', ACT.moonOn], ['Aurora', ACT.aurora], ['Nuclear burst', ACT.nuke], ['1 min/s', ACT.t1], ['10 min/s', ACT.t10], ['1 hr/s', ACT.t60], ['Day by day', ACT.days], ['Dawn', ACT.dawn]];   // B5: added at the end   // B2: added at the end   // B1: added at the end   // A20: added at the end, so the others keep their numbers
$('midiHelp').innerHTML = `Knobs, encoders, faders (in the order the device lists them): ${KNOB_PARAMS.map(k => k === 'years' ? 'Years (centre = stop)' : k.startsWith('spd_') ? A.AXES[k.slice(4)].name + ' speed' : A.NAMES[k]).join(', ')}, then round again.<br>
  Buttons, in order: ${BUTTON_ACTIONS.map(a => a[0]).join(', ')}.`;
function ctlIndex(dev, ctl, types) {
  const key = dev.id + '|' + types.join(','); let list = midi.order.get(key);
  if (!list || !list.includes(ctl)) { list = (dev.profile.controls || []).filter(c => types.includes(c.type) && !c.parent).map(c => c.id); if (!list.includes(ctl)) list.push(ctl); midi.order.set(key, list); }
  return list.indexOf(ctl);
}
function onMidi(e) {
  const d = e.device;
  if (['encoder', 'knob', 'fader', 'bender'].includes(e.type)) {
    const k = KNOB_PARAMS[ctlIndex(d, e.control, ['encoder', 'knob', 'fader', 'bender']) % KNOB_PARAMS.length];
    if (e.type === 'encoder' && e.delta !== undefined) kset(k, kget(k) + e.delta * 0.02);
    else if (e.type === 'bender') kset(k, (e.value + 1) / 2); else kset(k, e.value);
  } else if (e.type === 'button' && e.action === 'press') BUTTON_ACTIONS[ctlIndex(d, e.control, ['button']) % BUTTON_ACTIONS.length][1]();
  syncUI();
}
async function startMidi() {
  if (!window.CT45 || !navigator.requestMIDIAccess) { midi.status = 'No Web MIDI in this browser (use Chrome or Edge)'; syncUI(); return; }
  if (!midi.hub) { midi.hub = new CT45.MidiHub(); midi.hub.on('input', onMidi);
    midi.hub.on('connect', () => { midi.status = 'MIDI: ' + midiNames(); syncUI(); }); midi.hub.on('disconnect', () => { midi.status = 'MIDI: ' + (midiNames() || 'no devices'); syncUI(); }); }
  try { const r = await midi.hub.start(); midi.status = r.ok ? ('MIDI on: ' + (midiNames() || 'no devices yet, plug one in')) : ('MIDI: ' + r.error); }
  catch (err) { midi.status = 'MIDI: ' + err.message; }
  syncUI();
}
function midiNames() { try { return [...midi.hub.devices.values()].map(d => d.name).join(', '); } catch (_) { return ''; } }

// ------------------------------------------------------------------ the frame loop
const perf = { fps: 0, acc: 0, n: 0 };
let lastTick = 0, due = 0;
function frame(dt) {
  A.step(dt);
  if (glide) {   // B3 (item 100)
    glide.t = Math.min(1, glide.t + dt / (glide.dur || GLIDE_S)); const f = glide.t * glide.t * (3 - 2 * glide.t);   // B5: the dawn glide has its own length
    S.days = glide.d0 + glide.r * f + Math.round(glide.N * f); A.derive(); if (glide.t >= 1) glide = null; }
  if (dateLive) { const s = skyDateString(); if (s !== S.textMsg) { S.textMsg = s; $('txt').value = s; G.setText(s, S.textDir); } }   // B3 (item 101)
  if (homeTo !== null) { const r = S.run.latitude; if (r.dir === 0 || Math.sign(homeTo - S.lat) !== r.dir) { S.lat = r.dir === 0 ? S.lat : homeTo; r.dir = 0; r.v = 0; homeTo = null;
    if (latKnobSave !== null) { r.knob = latKnobSave; latKnobSave = null; } } }
  { const tgt = S.textOn ? 1 : 0; if (S.textFade !== tgt) S.textFade = Math.max(0, Math.min(1, S.textFade + Math.sign(tgt - S.textFade) * dt / TEXT_FADE_S)); }   // A4
  if (S.textOn) { S.textWait -= dt; for (let k = 0; k < 50 && S.textWait <= 0; k++) { S.textN += 1; S.textWait += 1 / TYPE_CPS; } }   // A5: typing; A7: whole letters; A8: at a regular beat
  if (S.nukeT >= 0) S.nukeT += dt; else S.nukeOff = -1; if (S.nukeOff >= 0) S.nukeOff += dt;   // B5 (item 108): the burst runs in show time
  S.metT += dt;   // B2: meteor clock (show time, so a recording gets them exactly)
  { const F = S.fx, t0 = F.t; F.t += dt;   // A5: the show clock and its cues; the effects run in show time, so a recording gets them exactly
    if (S.mode === 'alien') { if (t0 < FX_CUE.seven && F.t >= FX_CUE.seven && F.sevenT < 0 && !F.hand.seven) F.sevenT = 0; if (t0 < FX_CUE.line && F.t >= FX_CUE.line && F.lineT < 0 && !F.hand.line) F.lineT = 0; }   // A14: not if switched by hand   // A9: cues only in alien mode
    F.satAge += dt; if (F.age7 !== undefined) F.age7 += dt; if (F.ageL !== undefined) F.ageL += dt; if (F.sevenT >= 0) F.sevenT += dt; if (F.lineT >= 0) F.lineT += dt; F.fastT = (F.fastT || 0) + dt; F.rosT = (F.rosT || 0) + dt;   // A20
    if (F.sevenT > SAT.sevenWrap) F.sevenT = 0; if (F.lineT > SAT.lineWrap) F.lineT = 0;   // A11: the satellites keep coming round; A14: in every mode, so a line switched on stays on
    if (F.moon2 !== F.moon2To) F.moon2 = Math.max(0, Math.min(1, F.moon2 + Math.sign(F.moon2To - F.moon2) * dt / MOON2_FADE_S)); }
  if (backFade) { backFade.t += dt; const u = Math.min(1, backFade.t / BACK_FADE_S), e = u * u * (3 - 2 * u); P.back = backFade.from + (backFade.to - backFade.from) * e; if (u >= 1) backFade = null; }   // A6
  if (houseFade) { houseFade.t += dt; const u = Math.min(1, houseFade.t / HOUSE_FADE_S), e = u * u * (3 - 2 * u); P.house = houseFade.from + (houseFade.to - houseFade.from) * e; if (u >= 1) houseFade = null; }
  G.render(); drawCompass();   // B6 (item 110)
  if (performance.now() - lastSync > 150) syncUI();
}
function tick(now) {
  requestAnimationFrame(tick);
  if (REC.recording && take) {
    if (now - lastTick < 1000 / FPS - 2) return;
    if (take.busy()) return;
    lastTick = now; frame(1 / FPS); take.add(null);
    $('recTime').textContent = `${Math.floor(take.seconds / 60)}:${String(Math.floor(take.seconds) % 60).padStart(2, '0')}`;
  } else {
    if (now < due - 2) return;
    due = now - due > 1000 / FPS ? now + 1000 / FPS : due + 1000 / FPS;
    const dt = lastTick ? Math.min(0.1, Math.max(0.001, (now - lastTick) / 1000)) : 1 / FPS;
    lastTick = now; frame(dt);
  }
  perf.acc += 1; if (now - perf.n > 500) { perf.fps = perf.acc * 1000 / (now - perf.n || 1); perf.acc = 0; perf.n = now;
    $('fpsSt').textContent = `Achieved: ${perf.fps.toFixed(1)} fps (target ${FPS})`;
    if (document.body.classList.contains('info')) {
      const pa = G.polarAxis(), pol = G.projectStar(424);
      $('hud').textContent = `${LABEL}  ·  ${perf.fps.toFixed(0)} fps · ${canvas.width}×${canvas.height} px\n` +
        `polar axis alt ${pa.alt.toFixed(2)}° az ${pa.az.toFixed(1)}° (latitude ${S.lat.toFixed(2)}°)\n` +
        `Polaris on the dome: alt ${pol.onDome.alt.toFixed(2)}° (uncompensated rays from the globe: ${pol.onDomeRaw.alt.toFixed(2)}°)\n${midi.status}`;
    }
  }
}

// B2 (item 92): over the sky the mouse cursor becomes the lecturer's arrow pointer (projected on the dome)
{ const cv = G.renderer.domElement;
  cv.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); const on = G.pointAt((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1)); cv.style.cursor = on ? 'none' : ''; });
  cv.addEventListener('pointerleave', () => { G.pointAt(null); cv.style.cursor = ''; }); }
$('lampsHead').onclick = () => { const o = $('lampsPlate').classList.toggle('open'); $('lampsHead').textContent = (o ? '▾' : '▸') + ' Lamps (light levels, blur…)'; };   // B2 (item 99)
$('inLat').value = A.SITES[S.site].lat.toFixed(4); $('inLon').value = A.SITES[S.site].lon.toFixed(4);   // B2 (item 95)
// ------------------------------------------------------------------ start
if (innerWidth < 760 || qs.get('bar') === '0') document.body.classList.add('nobar');
if (innerWidth < 760) document.body.classList.add('nocompass');   // B6 (item 110): off on phones (harness 6), the Compass button shows it
if (qs.get('info') === '1') document.body.classList.add('info');
if (qs.get('view')) G.setView(qs.get('view'));
fit(); ACT.housedown(); setMode('earth'); syncUI();   // B1 (item 85): start on Earth   // A11 (item 52): start in the alien world   // A6 (item 28): the house lights go down as the program starts (8 s fade to off)
// Harness 10.1.1: MIDI is requested only when the Connect MIDI button is pressed (no start at load)
requestAnimationFrame(tick);
// ------------------------------------------------------------------ the axis check (QA): the 3-D mechanism against spherical trigonometry
/** For many latitudes, sidereal times and precession years, every named star is placed by the mechanism (latitude -> daily -> tilt ->
 *  precession -> globe) and by the analytic formulas in _astro.js (altAz); the largest disagreement is reported. Then a pixel test:
 *  with all other light off and the projector hidden, the screen must be lit where the mechanism puts Polaris, Vega and Capella. */
function check() {
  const hrs = Object.keys(window.CT83_STARS.named).map(Number), save = { lat: S.lat, lst: S.lst, year: S.year, alien: S.alien, mode: S.mode }, saveP = Object.assign({}, P);
  S.alien = false; S.mode = 'earth';   // A8: the check measures the Earth star plates (A9: and the Earth mode, so our Moon's lamp rules)
  const out = { checks: 0, maxErrDeg: 0, worst: null, polarAxisMaxErrDeg: 0, maxUncompensatedParallaxDeg: 0, dailyTrace: [], pixel: [] };
  for (const lat of [-89, -60, -33.9, 0, 20, 34.12, 40.78, 41.87, 60, 89]) for (const lst of [0, 45, 90, 135, 180, 225, 270, 315]) for (const year of [2000, 2026, -10000, 14000]) {
    S.lat = lat; S.lst = lst; S.year = year; G.update();
    out.polarAxisMaxErrDeg = Math.max(out.polarAxisMaxErrDeg, G.angDist(G.polarAxis(), { alt: lat, az: 0 }));   // the pole: due north, altitude = latitude
    for (const hr of hrs) {
      const p = G.projectStar(hr), e = Math.max(G.angDist(p.axis, p.want), G.angDist(p.onDome, p.want)); out.checks++;
      if (e > out.maxErrDeg) { out.maxErrDeg = e; out.worst = { hr, name: p.name, lat, lst, year }; }
      if (p.want.alt > 5) out.maxUncompensatedParallaxDeg = Math.max(out.maxUncompensatedParallaxDeg, G.angDist(p.onDomeRaw, p.want));
    }
  }
  S.lat = 40.7813; S.year = 2026;
  for (let lst = 0; lst < 360; lst += 30) { S.lst = lst; G.update(); const p = G.projectStar(424), v = G.projectStar(7001); out.dailyTrace.push({ lst, polarisAlt: +p.onDome.alt.toFixed(3), polarisAz: +p.onDome.az.toFixed(3), vegaAlt: +v.onDome.alt.toFixed(3), vegaWantAlt: +v.want.alt.toFixed(3), vegaAz: +v.onDome.az.toFixed(3), vegaWantAz: +v.want.az.toFixed(3) }); }
  // pixel test
  S.fx.hide = true;   // A5: no effects in the pixel test
  S.lst = 280; Object.assign(P, { back: 0, text: 0, milky: 0, sun: 0, moon: 0, planets: 0, cove: 0, house: 0, smoke: 0, exit: 0, coords: 0 });
  const gl = G.renderer.getContext(), v3 = new THREE.Vector3(), viewSave = G.viewName; G.parts.proj.visible = false;
  for (const hr of [424, 7001, 1708]) {
    G.update(); const p = G.projectStar(hr); if (!p.visible) { out.pixel.push({ hr, name: p.name, note: 'below horizon' }); continue; }
    const a = p.onDome.alt * Math.PI / 180, z = p.onDome.az * Math.PI / 180, dx = Math.sin(z) * Math.cos(a), dy = Math.sin(a), dz = -Math.cos(z) * Math.cos(a);
    G.lookAtDir(dx + 0.03, dy, dz); G.render();          // star slightly off the centre of the picture
    v3.set(dx, dy, dz).multiplyScalar(G.LAY.R * 0.997).project(G.camera);
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = Math.round((v3.x + 1) / 2 * W), py = Math.round((v3.y + 1) / 2 * H);
    const N = 9, buf = new Uint8Array(N * N * 4); gl.readPixels(px - 4, py - 4, N, N, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    let best = 0, bx = 0, by = 0; for (let i = 0; i < N * N; i++) { const L = buf[i * 4] + buf[i * 4 + 1] + buf[i * 4 + 2]; if (L > best) { best = L; bx = i % N - 4; by = Math.floor(i / N) - 4; } }
    const far = new Uint8Array(4); gl.readPixels(px + 40, py + 37, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, far);
    out.pixel.push({ hr, name: p.name, alt: +p.onDome.alt.toFixed(2), az: +p.onDome.az.toFixed(2), screen: [px, py], peakRGBsum: best, peakOffsetPx: [bx, by], elsewhereRGBsum: far[0] + far[1] + far[2] });
  }
  G.parts.proj.visible = true; S.fx.hide = false; Object.assign(S, save); Object.assign(P, saveP); G.setView(viewSave || 'seat'); G.update();
  return out;
}
if (qs.get('check') === '1') setTimeout(() => console.log('CT83 axis check ' + JSON.stringify(check())), 500);
window.CT83 = { check, A, G, S, P, act: ACT, syncUI, savePicture, frame, get take() { return take; }, get lastMovie() { return lastMovie; }, get recReady() { return recReady; } };
})();
