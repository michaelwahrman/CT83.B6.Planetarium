/* © 2026 Michael Wahrman. All rights reserved.
 * Disclaimer: These mini-applications are sketches, not final or well-tested code. They are intended to be finger exercises to judge the utility of AI coding for a variety of real-time and/or animated applications. Because some of them are at least somewhat entertaining, I make them available in order to increase the perceived well-being of my fellow biped mammals. Use with caution. Remember that you get what you pay for, generally speaking. No fitness for purpose is implied. Comments, hopefully complements, can be sent to michael.wahrman@gmail.com. Tips are gratefully accepted.
 */
/* CT83.B6.Planetarium — the picture: the domed theatre, the Zeiss Model VI dumbbell with its four axes, the stars, sun, moon and
 * planets projected onto the dome FROM THE PROJECTOR (rays from each star globe and from each planet-cage projector, so the
 * parallax of the real two-globe design is reproduced), the coordinate circles, the smoke in the projector beams (A2: 'Smoke', was 'Haze') and the EXIT signs.
 *
 * Coordinates: metres; origin at the dome centre on the springline (horizon) plane; +x east, +y up, +z south, -z north.
 * Measured / documented sizes and what is estimated are listed in CT83.B6.Planetarium.md ("Geometry") — most sizes are estimates.
 * three.js r186 (bundled in lib/). All textures are drawn in code; nothing is loaded from outside.
 * (c) 2026 Michael Wahrman. All rights reserved.
 */
'use strict';
(function (global) {
const A = global.CT83A, D2R = A.D2R;
const V3 = THREE.Vector3;

// ------------------------------------------------------------------ dimensions (see the .md for sources and estimates)
const LAY = {
  R: 11.43,          // dome radius: 75 ft dome (Hayden, Griffith; Adler 68 ft) — documented for those theatres in general, not measured here
  FLOOR: -2.95,      // floor below the springline: chosen so the instrument is 4.6 m tall from the floor (planetariums-database.org)
  GR: 0.375,         // star-globe radius: estimate (photos; the Jena 23/6 globes were 29 in = 0.74 m across)
  GD: 1.275,         // instrument centre to star-globe centre: estimate from photo proportions (overall dumbbell length about 3.3 m)
  CAGE: [0.40, 0.95], // planet cage, distance along the dumbbell axis: estimate
  CAGE_R: 0.27,
  DRUM_R: 0.42, DRUM_H: 0.62,   // central (polar-axis) body: estimate
  COMP: true,        // star plates and planet optics compensated for the globe's offset in a dome of this radius (assumption, ISSUES Q2)
  FORK_X: 0.95, FORK_Y: -2.0,   // trunnion bearings and fork cross-beam: estimate / guess (the theatre mounting is not documented)
};
const R = LAY.R;
let mwPhoto = false;     // A5: true once a photographic Milky Way (window.CT83_MILKYWAY, equirectangular, galactic) is loaded. Not used in A5:
                         // Michael stopped the ESO trial ('Forget the milky way, I will generate an image for you'); the hook is kept for his image
const MW_PHOTO = 0.35;   // A5: brightness of the photographic Milky Way at full dimmer (set by eye)
const MW_GLOW = 0.02;   // A7 (item 32): one third of A6's 0.06
// A6 was 0.06. // A5: 0.08 -> 0.06 (Michael: less bright), with more detail. A3: brightness of the Milky Way glow at full dimmer (a picture choice, set by eye; no measured surface brightness is used)

// ------------------------------------------------------------------ small helpers
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const glowTex = canvasTex(128, 128, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(255,255,255,0.45)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.08)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
}, false);
function glow(color, size, opacity) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity }));
  s.scale.set(size, size, 1); return s;
}
const mat = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.55, metalness: 0.25 }, o));

function create(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 80);

  // ---------------------------------------------------------------- lights (house lights, cove, a little starlight)
  const hemi = new THREE.HemisphereLight(0xffe2c0, 0x5a4a3c, 0); scene.add(hemi);
  const amb = new THREE.AmbientLight(0x8090b0, 0); scene.add(amb);

  // ---------------------------------------------------------------- the theatre
  const room = new THREE.Group(); scene.add(room);
  const domeMat = mat(0x8e8e8a, { roughness: 1, metalness: 0, side: THREE.BackSide });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 48, 0, Math.PI * 2, 0, Math.PI / 2), domeMat); room.add(dome);
  // cove light on the dome: additive glow that falls off with height above the springline
  const coveU = { uCol: { value: new THREE.Color(1.0, 0.72, 0.42) }, uLevel: { value: 0 }, uStar: { value: 0 }, uHouse: { value: 0 } };
  const domeGlow = new THREE.Mesh(new THREE.SphereGeometry(R * 0.999, 128, 48, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: coveU, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 uCol; uniform float uLevel, uStar, uHouse; varying vec3 vP;
      void main(){ float e = asin(clamp(vP.y/${R.toFixed(3)},0.,1.)); vec3 c = uCol*uLevel*(exp(-e/0.12)*0.9 + exp(-e/0.5)*0.25) + vec3(0.55,0.6,0.75)*uStar*0.012 + vec3(0.62,0.58,0.52)*uHouse*(0.55 + 0.25*e);
        gl_FragColor = vec4(c,1.);
#include <colorspace_fragment>

      }` }));
  room.add(domeGlow);
  // A6 (item 30): the dome is a perforated screen (transparent when lit from behind, as real planetarium domes are), mounted on a
  // hemispherical frame. Behind it is the shell of the building, lit by the new BACK LIGHTS. Drawn as light seen THROUGH the dome: for each
  // dome point the ray from the eye is carried on to the frame's sphere (0.35 m outside the dome) and, past it, to the shell (1.5 m
  // outside); the frame's ribs (meridians every 15 deg, rings every 15 deg of altitude, 10 cm wide) block the light of the shell and show as
  // dark lines, with parallax. Unlit (back lights 0) the dome looks solid. Frame layout, rib size, distances, transmission: my choices.
  const backU = { uI: { value: 0 }, uR: { value: R }, uRF: { value: R + 0.35 }, uRS: { value: R + 1.5 }, uRib: { value: 0.10 } };
  const domeBack = new THREE.Mesh(new THREE.SphereGeometry(R * 0.9985, 128, 48, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: backU, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float uI, uR, uRF, uRS, uRib; varying vec3 vW;
      float hit(vec3 o, vec3 d, float r){ float b = dot(o,d), c = dot(o,o) - r*r; return -b + sqrt(max(b*b - c, 0.)); }
      float ribs(vec3 p, float r){            // 1 on a rib of the frame, 0 between (anti-aliased by the screen-space width)
        vec3 n = normalize(p); float alt = degrees(asin(clamp(n.y, -1., 1.))), az = degrees(atan(n.x, -n.z));
        float wAlt = degrees(uRib/r), wAz = degrees(uRib/(r*max(cos(radians(alt)), 0.05)));
        float dA = abs(mod(alt + 7.5, 15.) - 7.5), dZ = abs(mod(az + 7.5, 15.) - 7.5);
        float fA = fwidth(alt) + 1e-4, fZ = fwidth(az) + 1e-4;
        float ring = 1. - smoothstep(wAlt*0.5 - fA, wAlt*0.5 + fA, dA);
        float merid = (1. - smoothstep(wAz*0.5 - fZ, wAz*0.5 + fZ, dZ)) * step(alt, 82.5);
        float hub = 1. - smoothstep(0.6 - fA, 0.6 + fA, abs(alt - 82.5));
        return max(max(ring * step(1., alt), merid), hub);
      }
      void main(){
        if (uI <= 0.) discard;
        vec3 d = normalize(vW - cameraPosition), o = cameraPosition;
        vec3 pf = o + d*hit(o, d, uRF), ps = o + d*hit(o, d, uRS);
        float alt = asin(clamp(normalize(ps).y, 0., 1.));
        vec3 shell = vec3(1.0, 0.86, 0.66) * (0.25 + 0.75*exp(-alt*2.2));    // lamps low behind the cove, washing up the shell
        float rib = ribs(pf, uRF);
        vec3 c = shell*(1. - rib) + vec3(0.05, 0.045, 0.04)*rib;               // ribs: dark against the lit shell
        gl_FragColor = vec4(c*uI, 1.);
#include <colorspace_fragment>
      }` }));
  domeBack.frustumCulled = false; room.add(domeBack);
  // cove: fascia (its top edge is the horizon you see), ledge, wall below
  const darkWood = mat(0x2e241d, { roughness: 0.8, metalness: 0 });
  const fascia = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.5, R - 0.5, 0.75, 128, 1, true), mat(0x1c1a18, { roughness: 0.9, metalness: 0, side: THREE.DoubleSide }));
  fascia.position.y = -0.225; room.add(fascia);
  const ledge = new THREE.Mesh(new THREE.RingGeometry(R - 0.5, R, 128), mat(0x181614, { side: THREE.DoubleSide, metalness: 0 })); ledge.rotation.x = -Math.PI / 2; ledge.position.y = -0.6; room.add(ledge);
  const wallH = -0.6 - LAY.FLOOR;
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, wallH, 128, 1, true), mat(0x5e4a3b, { roughness: 0.85, metalness: 0, side: THREE.BackSide }));
  wall.position.y = LAY.FLOOR + wallH / 2; room.add(wall);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 96), mat(0x5a4840, { roughness: 1, metalness: 0 })); floor.rotation.x = -Math.PI / 2; floor.position.y = LAY.FLOOR; room.add(floor);

  // seats: concentric rows facing the projector, aisles at the four doors
  const DOOR_AZ = [45, 135, 225, 315];
  const seatPos = [];
  for (let r = 4.3; r < R - 1.3; r += 1.0) {
    const n = Math.floor(2 * Math.PI * r / 0.62);
    for (let i = 0; i < n; i++) {
      const az = i / n * 360; if (DOOR_AZ.some(d => Math.abs(((az - d + 540) % 360) - 180) * D2R * r < 0.75)) continue;
      seatPos.push([r, az]);
    }
  }
  const seatGeo = new THREE.BoxGeometry(0.5, 0.12, 0.48), backGeo = new THREE.BoxGeometry(0.5, 0.62, 0.08);
  const seatMat = mat(0x8a2e2e, { roughness: 0.95, metalness: 0 });
  const seats = new THREE.InstancedMesh(seatGeo, seatMat, seatPos.length), backs = new THREE.InstancedMesh(backGeo, seatMat, seatPos.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler();
  seatPos.forEach(([r, az], i) => {
    const a = az * D2R, x = Math.sin(a) * r, z = -Math.cos(a) * r; e3.set(-0.08, Math.atan2(x, z), 0); q.setFromEuler(e3);
    m4.compose(new V3(x, LAY.FLOOR + 0.42, z), q, new V3(1, 1, 1)); seats.setMatrixAt(i, m4);
    const bx = x + Math.sin(a) * 0.26, bz = z - Math.cos(a) * 0.26; e3.set(-0.32, Math.atan2(x, z), 0); q.setFromEuler(e3);
    m4.compose(new V3(bx, LAY.FLOOR + 0.78, bz), q, new V3(1, 1, 1)); backs.setMatrixAt(i, m4);
  });
  room.add(seats, backs);
  // A3: aisle lights — a small amber lamp low on the end of each seat row, both sides of the four aisles (item 16: "possibly aisle
  // lights"). Generic: their form, colour and spacing are not taken from any theatre. They have their own dimmer on the Lamps plate.
  const aisleGlows = [], aisleLampMat = new THREE.MeshBasicMaterial({ color: 0xffb060 });
  const aisleGeo = new THREE.BoxGeometry(0.1, 0.05, 0.03);
  for (const d of DOOR_AZ) for (let r = 4.3; r < R - 1.3; r += 1.0) for (const s of [-1, 1]) {
    const a = (d + s * (0.78 / r) / D2R) * D2R, x = Math.sin(a) * r, z = -Math.cos(a) * r;
    const lamp = new THREE.Mesh(aisleGeo, aisleLampMat); lamp.position.set(x, LAY.FLOOR + 0.18, z); lamp.rotation.y = Math.atan2(x, z) + s * Math.PI / 2; room.add(lamp);
    const g = glow(0xffa050, 0.9, 0); g.position.set(x - s * Math.cos(a) * 0.05, LAY.FLOOR + 0.12, z - s * Math.sin(a) * 0.05); room.add(g); aisleGlows.push(g);
  }
  // projector rail
  const rail = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.025, 6, 96), mat(0x6b5a40, { metalness: 0.6 })); rail.rotation.x = Math.PI / 2; rail.position.y = LAY.FLOOR + 0.9; room.add(rail);

  // doors and EXIT signs (red-lettered illuminated signs, as in US theatres of the period — the design is generic, not of a particular theatre)
  const exitTex = canvasTex(256, 96, (g, w, h) => {
    g.fillStyle = '#2a0f0c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff3a26'; g.font = 'bold 70px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', w / 2, h / 2 + 3);
  });
  const exits = [];
  for (const az of DOOR_AZ) {
    const a = az * D2R, dir = new V3(Math.sin(a), 0, -Math.cos(a)), yaw = Math.atan2(-dir.x, -dir.z);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.15), mat(0x120d0b, { roughness: 1, metalness: 0 }));
    door.position.copy(dir.clone().multiplyScalar(R - 0.02)).setY(LAY.FLOOR + 1.075); door.rotation.y = yaw; room.add(door);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.1), [mat(0x222222), mat(0x222222), mat(0x222222), mat(0x222222),
      new THREE.MeshBasicMaterial({ map: exitTex, color: 0xffffff }), mat(0x222222)]);
    box.position.copy(dir.clone().multiplyScalar(R - 0.1)).setY(LAY.FLOOR + 2.45); box.rotation.y = yaw; room.add(box);
    const front = dir.clone().multiplyScalar(R - 0.2).setY(LAY.FLOOR + 2.45);
    const g1 = glow(0xff2a14, 0.9, 0.55), g2 = glow(0xff2010, 3.2, 0.12); g1.position.copy(front); g2.position.copy(front); room.add(g1, g2);
    const pl = new THREE.PointLight(0xff2a14, 0, 7, 2); pl.position.copy(dir.clone().multiplyScalar(R - 0.5)).setY(LAY.FLOOR + 2.3); room.add(pl);
    exits.push({ box, g1, g2, pl });
  }
  // operator's console (position at the south side is a guess; its form is generic)
  const desk = new THREE.Group(); desk.position.set(0, LAY.FLOOR, R - 1.35); room.add(desk);
  const deskBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.7), mat(0x2c2f33, { roughness: 0.7 })); deskBody.position.y = 0.45; desk.add(deskBody);
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.62), mat(0x3d4a44, { roughness: 0.6 })); deskTop.position.set(0, 0.97, -0.02); deskTop.rotation.x = 0.35; desk.add(deskTop);
  const deskLamp = glow(0xff3020, 0.5, 0.35); deskLamp.position.set(0, 1.15, 0); desk.add(deskLamp);
  const deskLight = new THREE.PointLight(0xff4030, 0.35, 2.5, 2); deskLight.position.set(0, 1.4, 0.1); desk.add(deskLight);

  // ---------------------------------------------------------------- the projector
  const blue = mat(0x2d5aa6, { roughness: 0.4, metalness: 0.35 });       // the blue of the preserved Model VI units in Stuttgart and Mannheim (Commons photos)
  const black = mat(0x1d1f22, { roughness: 0.5, metalness: 0.4 });
  const steel = mat(0x55585e, { roughness: 0.35, metalness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.05, metalness: 0.9 });
  const proj = new THREE.Group(); scene.add(proj);

  // fixed mounting: pedestal, fork cross-beam and arms (guess: the theatre lift/mount of a Model VI is not documented in the sources found)
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, LAY.FORK_Y - LAY.FLOOR, 32), black); ped.position.y = (LAY.FORK_Y + LAY.FLOOR) / 2; proj.add(ped);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(LAY.FORK_X * 2 + 0.2, 0.22, 0.42), blue); beam.position.y = LAY.FORK_Y; proj.add(beam);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, -LAY.FORK_Y + 0.25, 0.38), blue); arm.position.set(s * LAY.FORK_X, LAY.FORK_Y / 2 + 0.12, 0); proj.add(arm);
    const brg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 32), black); brg.rotation.z = Math.PI / 2; brg.position.set(s * LAY.FORK_X, 0, 0); proj.add(brg);
  }
  // latitude scale on the east bearing (ticks every 10 deg) and its fixed pointer
  const latScaleTex = canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#d8d4c8'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 2, 0, 7); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 2;
    for (let d = -90; d <= 90; d += 5) { const a = (d - 90) * D2R, r1 = w / 2 - 4, r2 = r1 - (d % 30 === 0 ? 30 : d % 10 === 0 ? 20 : 10); g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * r1, w / 2 + Math.sin(a) * r1); g.lineTo(w / 2 + Math.cos(a) * r2, w / 2 + Math.sin(a) * r2); g.stroke(); }
  });

  const latG = new THREE.Group(); proj.add(latG);                 // axis 1: latitude (about x)
  const latDial = new THREE.Mesh(new THREE.CircleGeometry(0.16, 48), new THREE.MeshStandardMaterial({ map: latScaleTex, roughness: 0.6 }));
  latDial.position.set(LAY.FORK_X + 0.135, 0, 0); latDial.rotation.y = Math.PI / 2; latG.add(latDial);
  const ptr = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.05, 0.012), mat(0xd02020)); ptr.position.set(LAY.FORK_X + 0.14, 0.17, 0); proj.add(ptr);
  for (const s of [-1, 1]) { const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, LAY.FORK_X - LAY.DRUM_R + 0.05, 24), steel); tr.rotation.z = Math.PI / 2; tr.position.x = s * (LAY.FORK_X + LAY.DRUM_R) / 2; latG.add(tr); }
  // the central body, axis = the polar axis (local y of latG)
  const zeissTex = canvasTex(1024, 128, (g, w, h) => {
    g.fillStyle = '#2d5aa6'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2f2f2'; g.font = 'bold 64px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const x of [w * 0.25, w * 0.75]) g.fillText('ZEISS', x, h / 2 + 2);
  });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(LAY.DRUM_R, LAY.DRUM_R, LAY.DRUM_H, 48, 1, true), black); latG.add(drum);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(LAY.DRUM_R + 0.012, LAY.DRUM_R + 0.012, 0.16, 48, 1, true), new THREE.MeshStandardMaterial({ map: zeissTex, roughness: 0.45, metalness: 0.3 }));
  latG.add(band);

  const dailyG = new THREE.Group(); latG.add(dailyG);            // axis 2: daily motion (about the polar axis, y)
  const tickTex = canvasTex(1024, 64, (g, w, h) => { g.fillStyle = '#1d1f22'; g.fillRect(0, 0, w, h); g.fillStyle = '#cfcfc8'; for (let i = 0; i < 72; i++) g.fillRect(i / 72 * w, 0, i % 6 === 0 ? 5 : 2, i % 6 === 0 ? h : h * 0.5); });
  for (const s of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(LAY.DRUM_R + 0.03, LAY.DRUM_R + 0.03, 0.09, 48), [new THREE.MeshStandardMaterial({ map: tickTex, roughness: 0.5, metalness: 0.4 }), blue, blue]);
    col.position.y = s * (LAY.DRUM_H / 2 + 0.045); dailyG.add(col);
  }
  // fixed tilt from the polar frame to the ecliptic frame: P (equatorial of date -> daily-local) times Rx(obliquity)
  const tiltG = new THREE.Group(); tiltG.matrixAutoUpdate = false; dailyG.add(tiltG);
  const Pm = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
  tiltG.matrix.copy(Pm).multiply(new THREE.Matrix4().makeRotationX(A.EPS * D2R));
  const precG = new THREE.Group(); tiltG.add(precG);             // axis 3: precession (about the dumbbell = ecliptic axis, local z)
  const starFrame = new THREE.Group(); starFrame.matrixAutoUpdate = false; starFrame.matrix.makeRotationX(-A.EPS * D2R); precG.add(starFrame); // J2000 equatorial inside the globes

  // the dumbbell
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, LAY.GD * 2 - LAY.GR, 24), black); spine.rotation.x = Math.PI / 2; precG.add(spine);
  const precRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 12, 48), steel); precG.add(precRing); precRing.position.z = LAY.DRUM_H * 0.5 + 0.06;
  const precRing2 = precRing.clone(); precRing2.position.z = -precRing.position.z; precG.add(precRing2);
  const ports = [];                // lens ports of both globes, for shutters, lens glow and beams
  const beamU = { uI: { value: 0 } };
  const beamMat = new THREE.ShaderMaterial({
    uniforms: beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying float vS; varying vec3 vN, vV; void main(){ vS = position.y; vec4 mv = modelViewMatrix*vec4(position,1.);
      vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uI; varying float vS; varying vec3 vN, vV;
      void main(){ float s = vS; float f = 1./(1.+ s*s*0.9) ; float rim = pow(abs(dot(vN,vV)), 1.6);
        gl_FragColor = vec4(vec3(1.0,0.9,0.75)*uI*f*rim*0.012, 1.);
#include <colorspace_fragment>

      }` });
  const BEAM_L = 10, BEAM_HALF = 19 * D2R;      // beam drawn 10 m long; field of each star projector ~38 deg (16 fields per hemisphere) — estimate
  const beamGeo = new THREE.ConeGeometry(Math.tan(BEAM_HALF) * BEAM_L, BEAM_L, 32, 1, true);
  beamGeo.translate(0, -BEAM_L / 2, 0); beamGeo.rotateX(Math.PI);           // apex at the origin, opening along +y; vS = distance along the beam
  const globes = [];
  function makeGlobe(sgn) {
    const g = new THREE.Group(); g.position.z = sgn * LAY.GD; precG.add(g);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(LAY.GR, 48, 32), blue));
    // 16 star-field projectors per globe (count: IPS Planetarian 6/1973, "as in the larger Zeiss instruments"); the layout is an estimate
    const dirs = [[0, 0]]; for (let i = 0; i < 5; i++) dirs.push([36, i * 72 + 36]); for (let i = 0; i < 10; i++) dirs.push([72, i * 36]);
    for (const [pa, az] of dirs) {
      const d = new V3(Math.sin(pa * D2R) * Math.cos(az * D2R), Math.sin(pa * D2R) * Math.sin(az * D2R), sgn * Math.cos(pa * D2R));
      const holder = new THREE.Group(); holder.position.copy(d.clone().multiplyScalar(LAY.GR)); holder.quaternion.setFromUnitVectors(new V3(0, 1, 0), d); g.add(holder);
      const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.05, 28), blue); cell.position.y = 0.012; holder.add(cell);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.05, 24), new THREE.MeshStandardMaterial({ color: 0x0b0d12, emissive: 0xffe6c0, emissiveIntensity: 0, roughness: 0.05, metalness: 0.9 }));
      lens.rotation.x = -Math.PI / 2; lens.position.y = 0.038; holder.add(lens);
      const flap = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.008, 24), black); flap.position.y = 0.043; holder.add(flap);   // the shutter
      const beam = new THREE.Mesh(beamGeo, beamMat); beam.position.y = 0.04; beam.frustumCulled = false; holder.add(beam);
      const lg = glow(0xffe0b0, 0.16, 0); lg.position.y = 0.05; holder.add(lg);
      ports.push({ holder, lens, flap, beam, lg, sgn });
    }
    // small bright-star projectors (positions illustrative only)
    for (let i = 0; i < 14; i++) {
      const pa = 20 + (i * 47) % 70, az = i * 137.5, d = new V3(Math.sin(pa * D2R) * Math.cos(az * D2R), Math.sin(pa * D2R) * Math.sin(az * D2R), sgn * Math.cos(pa * D2R));
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.06, 10), black); sp.position.copy(d.clone().multiplyScalar(LAY.GR + 0.025)); sp.quaternion.setFromUnitVectors(new V3(0, 1, 0), d); g.add(sp);
    }
    // the small auxiliary sphere seen beside each globe in the photos (its function is not documented in the sources found)
    const ax = new V3(0.78, 0, sgn * -0.25).normalize(), aux = new THREE.Mesh(new THREE.SphereGeometry(0.12, 32, 20), blue);
    aux.position.copy(ax.clone().multiplyScalar(LAY.GR + 0.16)); g.add(aux);
    const auxArm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 12), black); auxArm.position.copy(ax.clone().multiplyScalar(LAY.GR + 0.05)); auxArm.quaternion.setFromUnitVectors(new V3(0, 1, 0), ax); g.add(auxArm);
    // plate ring where the globe meets the cage
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 40), black); plate.rotation.x = Math.PI / 2; plate.position.z = -sgn * (LAY.GR - 0.03); g.add(plate);
    globes.push(g); return g;
  }
  makeGlobe(1); makeGlobe(-1);
  // planet cages: open frames with slanted struts (as in the photos), and the projectors for sun, moon and planets on arms
  const annual = {};                 // body -> { arm (turns about the axis), tilt (latitude), lens }
  const CAGE_BODIES = { 1: ['sun', 'mercury', 'venus', 'mars'], [-1]: ['moon', 'jupiter', 'saturn'] };   // split between the two cages: guess
  for (const sgn of [1, -1]) {
    const [z0, z1] = LAY.CAGE;
    for (const z of [z0, z1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(LAY.CAGE_R, 0.018, 8, 48), black); ring.position.z = sgn * z; precG.add(ring); }
    const N = 10, curve = [];
    for (let i = 0; i < N; i++) {
      const a0 = i / N * Math.PI * 2, a1 = a0 + 0.7, p0 = new V3(Math.cos(a0) * LAY.CAGE_R, Math.sin(a0) * LAY.CAGE_R, sgn * z0), p1 = new V3(Math.cos(a1) * LAY.CAGE_R, Math.sin(a1) * LAY.CAGE_R, sgn * z1);
      const len = p0.distanceTo(p1), st = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, len, 6), black);
      st.position.copy(p0).add(p1).multiplyScalar(0.5); st.quaternion.setFromUnitVectors(new V3(0, 1, 0), p1.clone().sub(p0).normalize()); precG.add(st); curve.push(st);
    }
    CAGE_BODIES[sgn].forEach((k, i, arr) => {
      const z = sgn * (z1 - 0.07 - i * (z1 - z0 - 0.14) / Math.max(1, arr.length - 1));
      const arm = new THREE.Group(); arm.position.z = z; precG.add(arm);
      const tilt = new THREE.Group(); arm.add(tilt);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 16), steel); hub.rotation.x = Math.PI / 2; arm.add(hub);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(k === 'sun' || k === 'moon' ? 0.045 : 0.032, k === 'sun' || k === 'moon' ? 0.045 : 0.032, 0.17, 16), k === 'sun' || k === 'moon' ? blue : steel);
      barrel.rotation.z = -Math.PI / 2; barrel.position.x = 0.12; tilt.add(barrel);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(k === 'sun' || k === 'moon' ? 0.035 : 0.022, 16), new THREE.MeshStandardMaterial({ color: 0x0b0d12, emissive: 0xfff0d8, emissiveIntensity: 0 }));
      lens.rotation.y = Math.PI / 2; lens.position.x = 0.206; tilt.add(lens);
      annual[k] = { arm, tilt, lens };
    });
  }

  // ---------------------------------------------------------------- the projected sky
  const ST = global.CT83_STARS;
  const STAR_BLUR_PX = 3.0;   // A18: Star blur knob at 100 = an image-space Gaussian of sigma 3 screen px (choice); A15's per-star version is gone
  const eps = A.EPS * D2R, eclPole = new V3(0, -Math.sin(eps), Math.cos(eps));     // ecliptic north pole in J2000 equatorial
  const starU = {
    uRot: { value: new THREE.Matrix3() }, uGN: { value: new V3() }, uGS: { value: new V3() }, uR: { value: R * 0.997 },
    uLamp: { value: 1 }, uComp: { value: 1 }, uPix: { value: 600 }, uK: { value: 55 }, uExp: { value: 1 }, uBlur: { value: 0 }, uCol: { value: new THREE.Color(1.0, 0.92, 0.80) },
  };
  // A10 (item 51): the A8 twinkle is removed (it looked like a mistake).
  const starVS = `attribute float aMag; attribute float aHemi; attribute vec3 aTint; uniform mat3 uRot; uniform vec3 uGN, uGS; uniform float uR, uLamp, uPix, uK, uExp, uComp, uBlur;
    varying float vA; varying vec3 vT;   // A20 (item 80): vT = the star's own tint (1,1,1 = the plate's warm white, as before)
    void main(){ vT = aTint;
      vec3 d = normalize(uRot*position); vec3 o = aHemi > 0. ? uGN : uGS;
      float b = dot(o,d), c = dot(o,o) - uR*uR, t = -b + sqrt(max(b*b - c, 0.));
      vec3 hit = uComp > 0.5 ? d*uR : o + t*d;     // compensated plates: the star lands where a projector at the centre would put it
      vec4 mv = modelViewMatrix*vec4(hit,1.); gl_Position = projectionMatrix*mv;
      float flux = pow(10., -0.4*(aMag - 1.)) * uLamp * uExp;
      float phys = uPix * (0.004 + 0.010*sqrt(min(flux,30.))) / max(-mv.z, 0.1);       // projected star image on the dome, metres -> pixels
      float ps = max(max(2.5, phys), sqrt(uK*flux)*0.6);   // A11 (item 58): smaller images (min 2.5 px), bright stars grow less; was 3.5 and 0.9   // A11 (item 53): at least 3.5 px (was 1.6), so the star's Gaussian is about 0.7 px wide and does not flicker between pixels when the sky or camera moves; brightness is kept (alpha scales as 1/size^2)
      vA = pow(clamp(uK*flux/(ps*ps)*0.9, 0., 6.), 1.5);   // A11 (item 58): wider dynamic range: faint stars fainter, bright cores allowed to burn white (was linear, clamped at 1.4)
      if (uBlur > 0.) { float sg = 0.158*ps, sg2 = sqrt(sg*sg + uBlur*uBlur), ps2 = sg2/0.158; vA *= (ps*ps)/(ps2*ps2); ps = ps2; }   // A15 (item 67): a Gaussian blur of uBlur px (sigma) on each star's core; total light kept
      if (hit.y < 0.0 || uLamp <= 0.) { vA = 0.; ps = 0.; }       // below the horizon: the shutter / the cove
      gl_PointSize = ps;
    }`;
  const starFS = `uniform vec3 uCol; varying float vA; varying vec3 vT;
    void main(){ vec2 p = gl_PointCoord*2.-1.; float r2 = dot(p,p); if (r2>1.) discard; float a = vA*(exp(-r2*5.) + 0.05*exp(-r2*1.2));   // A11: a tight core and a faint halo
      vec3 c = uCol*vT*a; float tw = clamp(length(vT - 1.)*3., 0., 1.), mx = max(c.r, max(c.g, c.b));
      if (tw > 0. && mx > 1.) c = mix(c, c/mx, tw);   // A20 (item 80): a tinted star's bright core is clipped keeping its colour (otherwise it burns white and the tint is lost); untinted stars (tw = 0) are exactly as before
      gl_FragColor = vec4(c,1.);
#include <colorspace_fragment>

    }`;
  function starPoints(pos, mag, U, tint) {
    const n = mag.length, hemi = new Float32Array(n);
    if (!tint) tint = new Float32Array(n * 3).fill(1);   // A20: no tint = white (the Earth plates and the Milky Way points are unchanged)
    for (let i = 0; i < n; i++) hemi[i] = pos[i * 3] * eclPole.x + pos[i * 3 + 1] * eclPole.y + pos[i * 3 + 2] * eclPole.z >= 0 ? 1 : -1;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aMag', new THREE.Float32BufferAttribute(mag, 1)); geo.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 3)); geo.setAttribute('aHemi', new THREE.Float32BufferAttribute(hemi, 1));
    const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: starVS, fragmentShader: starFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, m); pts.frustumCulled = false; scene.add(pts); return pts;
  }
  const sPos = new Float32Array(ST.n * 3), sMag = new Float32Array(ST.n);
  for (let i = 0; i < ST.n; i++) { sPos[i * 3] = ST.d[i * 5]; sPos[i * 3 + 1] = ST.d[i * 5 + 1]; sPos[i * 3 + 2] = ST.d[i * 5 + 2]; sMag[i] = ST.d[i * 5 + 3]; }
  const stars = starPoints(sPos, sMag, starU);
  // A8 (item 38): a made-up star field with no constellation anyone knows, as if seen from a world much closer to the galactic centre,
  // so more crowded: 40,000 stars (the real plates above: 9,096) down to magnitude 7.0. Even away from the Milky Way there are about
  // twice as many as in our sky, and about 3 times as many bright ones; the rest are bunched toward the galactic plane and much more toward the centre (in Sagittarius, as the Milky Way glow is drawn). Fixed numbers
  // (a seeded generator), so it is the same sky every time. Shown on its own star plates (the Earth plates stay for the axis check and the
  // Earth stars button). Not a model of any real place: a picture choice.
  const alienStars = (() => {
    const N = 40000, pos = new Float32Array(N * 3), mag = new Float32Array(N);
    const gp = { ra: 192.85948 * D2R, dec: 27.12825 * D2R }, gc = { ra: 266.40510 * D2R, dec: -28.936175 * D2R };
    const zG = new V3(Math.cos(gp.dec) * Math.cos(gp.ra), Math.cos(gp.dec) * Math.sin(gp.ra), Math.sin(gp.dec));
    const xG = new V3(Math.cos(gc.dec) * Math.cos(gc.ra), Math.cos(gc.dec) * Math.sin(gc.ra), Math.sin(gc.dec)); xG.sub(zG.clone().multiplyScalar(xG.dot(zG))).normalize();
    const yG = zG.clone().cross(xG);
    let seed = 8675309; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
    for (let i = 0; i < N; i++) {
      let l, b; const u = rnd();
      if (u < 0.45) { const z = rnd() * 2 - 1; l = rnd() * 2 * Math.PI; b = Math.asin(z); }                      // all over the sky
      else if (u < 0.78) { l = rnd() * 2 * Math.PI; b = gauss() * (6 + 10 * Math.pow(Math.cos(l / 2), 4)) * D2R; }   // the disc, thicker toward the centre
      else { l = gauss() * 18 * D2R; b = gauss() * 13 * D2R; }                                                     // the bulge round the centre
      const v = xG.clone().multiplyScalar(Math.cos(b) * Math.cos(l)).add(yG.clone().multiplyScalar(Math.cos(b) * Math.sin(l))).add(zG.clone().multiplyScalar(Math.sin(b)));
      pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      mag[i] = 7.0 + Math.log10(Math.max(rnd(), 1e-6)) / 0.45;   // counts grow 2.8 times a magnitude fainter
    }
    // A20 (item 80): some stars faintly coloured: about 1 in 10 a reddish giant, about 1 in 10 blue-white. A separate generator, so the
    // places and magnitudes above are exactly A19's sky. The tint multiplies the plate's warm white; a bright star's core still burns
    // white, so the colour shows mostly in its halo and in the fainter stars (choice: faint, as asked).
    // The generator above repeats, so many stars sit exactly on top of others (as in A8-A19); the tint is therefore taken from a hash of
    // the star's place, not its number, so the copies of one star get the same colour (otherwise red and blue copies add up to white).
    const tint = new Float32Array(N * 3).fill(1); const hf = (x) => { const v = Math.sin(x) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < N; i++) { const h0 = pos[i * 3] * 127.1 + pos[i * 3 + 1] * 311.7 + pos[i * 3 + 2] * 74.7, u = hf(h0), k = 0.6 + 0.4 * hf(h0 + 17.3);   // k: how strong the tint is, 0.6-1
      if (u < 0.10) { tint[i * 3] = 1.0; tint[i * 3 + 1] = 1 - 0.50 * k; tint[i * 3 + 2] = 1 - 0.72 * k; }          // red giant: orange-red
      else if (u < 0.20) { tint[i * 3] = 1 - 0.45 * k; tint[i * 3 + 1] = 1 - 0.15 * k; tint[i * 3 + 2] = 1 + 0.40 * k; } }   // blue
    const pts = starPoints(pos, mag, starU, tint); pts.visible = false; return pts;
  })();
  // Milky Way: a band of faint points along the galactic plane (procedural — a liberty: the real Milky Way projectors used drawn plates)
  const mwU = Object.assign({}, starU, { uBlur: { value: 0 }, uLamp: { value: 0.7 }, uK: { value: 30 }, uCol: { value: new THREE.Color(0.85, 0.85, 0.95) } });
  {
    const NG = 26000, pos = new Float32Array(NG * 3), mag = new Float32Array(NG);
    const gp = { ra: 192.85948 * D2R, dec: 27.12825 * D2R }, gc = { ra: 266.40510 * D2R, dec: -28.936175 * D2R };
    const zG = new V3(Math.cos(gp.dec) * Math.cos(gp.ra), Math.cos(gp.dec) * Math.sin(gp.ra), Math.sin(gp.dec));
    let xG = new V3(Math.cos(gc.dec) * Math.cos(gc.ra), Math.cos(gc.dec) * Math.sin(gc.ra), Math.sin(gc.dec)); xG.sub(zG.clone().multiplyScalar(xG.dot(zG))).normalize();
    const yG = zG.clone().cross(xG);
    let seed = 1234567; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
    for (let i = 0; i < NG; i++) {
      let l, w; do { l = rnd() * 2 * Math.PI; w = 0.35 + 0.65 * Math.pow(Math.cos(l / 2), 2); } while (rnd() > w);   // brighter toward the centre
      const b = gauss() * (4 + 5 * Math.pow(Math.cos(l / 2), 4)) * D2R;
      const v = xG.clone().multiplyScalar(Math.cos(b) * Math.cos(l)).add(yG.clone().multiplyScalar(Math.cos(b) * Math.sin(l))).add(zG.clone().multiplyScalar(Math.sin(b)));
      pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; mag[i] = 7.6 + rnd() * 1.6;
    }
    var milky = starPoints(pos, mag, mwU);
    // A3: the points above are each far below what the eye sees (about 1 % of a pixel's brightness), so in A1/A2 the Milky Way was
    // effectively invisible. A3 adds the diffuse glow of the band on the dome: for every dome point, the direction is taken back into
    // the star globes' J2000 frame (the same rotation as the stars, so it turns with daily motion, latitude and precession), and the
    // brightness is a band about the galactic plane: the same width and centre-to-anticentre fall-off as the points, mottled by noise.
    // Procedural, a liberty (the real Milky Way projectors used drawn plates); no dark rifts or star clouds are drawn.
    var mwGlowU = { uMW: { value: null }, uPhoto: { value: 0 }, uRot: starU.uRot, uI: { value: 0 }, uCol: { value: new THREE.Color(0.80, 0.83, 0.95) }, uXG: { value: xG }, uYG: { value: yG }, uZG: { value: zG } };
    var mwGlow = new THREE.Mesh(new THREE.SphereGeometry(R * 0.996, 256, 96, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: mwGlowU, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform mat3 uRot; uniform float uI, uPhoto; uniform vec3 uCol, uXG, uYG, uZG; uniform sampler2D uMW; varying vec3 vP;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
                     mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
        const mat3 RO = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);   // turns each octave so the noise lattice does not show
        float fbm(vec3 p){ float t = 0., a = 0.5; for (int i = 0; i < 6; i++) { t += a*vn(p); p = RO*p*2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return t/0.984; }
        float rfbm(vec3 p){ float t = 0., a = 0.55; for (int i = 0; i < 4; i++) { t += a*(1. - abs(2.*vn(p) - 1.)); p = RO*p*2.1 + vec3(3.1, 1.3, 7.7); a *= 0.5; } return t/1.03; }
        float cld(float l, float b, float l0, float b0, float wl, float wb){   // a soft patch at galactic (l0, b0), widths in degrees
          float dl = degrees(l) - l0; dl = dl - 360.*floor((dl + 180.)/360.); float db = degrees(b) - b0;
          return exp(-0.5*(dl*dl/(wl*wl) + db*db/(wb*wb))); }
        void main(){
          vec3 n = normalize(vP); if (n.y < 0.0 || uI <= 0.) discard;
          vec3 p = transpose(uRot) * n;                                  // dome direction -> J2000 equatorial (the globes' frame)
          float b = asin(clamp(dot(p, uZG), -1., 1.)), l = atan(dot(p, uYG), dot(p, uXG));
          // A5 (item 20): more detail and contrast. A narrower band, the central bulge, the brighter star clouds and the dark dust lanes
          // (the Great Rift from Cygnus to Ophiuchus, the Coalsack) at their approximate galactic places, and six octaves of noise down to
          // about 0.2 deg. Places from general knowledge, not measured; the brightness is still set by eye (MW_GLOW).
          float c2 = pow(cos(l*0.5), 2.), sig = radians(3. + 5.*c2*c2);
          float band = (0.22 + 0.78*c2) * exp(-0.5*b*b/(sig*sig));
          band += 0.9*cld(l, b, 0., -2., 11., 7.);                                              // the bulge (Sagittarius, Ophiuchus, Scorpius)
          band += 0.55*cld(l, b, 2.5, -4., 4., 3.) + 0.45*cld(l, b, 12., -0.8, 1.5, 1.2)         // Large and Small Sagittarius star clouds
                + 0.55*cld(l, b, 27., -2.5, 3., 2.5) + 0.40*cld(l, b, 77., 1.5, 7., 3.5)         // Scutum and Cygnus star clouds
                + 0.25*cld(l, b, 290., -1., 12., 3.) + 0.25*cld(l, b, 330., -1., 10., 3.);       // Carina and Norma, Centaurus
          // A5 (Michael's second note: not enough detail, less bright): clumpy star clouds from high-contrast multi-scale noise, and the
          // dust as thin dark FILAMENTS (ridged noise) across the whole band, thickest in the inner galaxy, plus the Great Rift and the Coalsack.
          vec3 g = vec3(dot(p, uXG), dot(p, uYG), dot(p, uZG));                                   // galactic frame
          vec3 gs = vec3(g.xy, g.z*2.);                                                           // squeezed across the plane: streaks along it
          vec3 w = gs + 0.06*vec3(fbm(gs*9.), fbm(gs*9. + 5.), fbm(gs*9. + 9.));                 // domain warp
          float big = fbm(w*6.), mid = fbm(w*21. + 11.), fine = fbm(p*80. + 23.), grain = vn(p*380.);
          float clump = (0.35 + 1.5*big*big) * (0.6 + 0.8*mid) * (0.7 + 0.6*fine) * (0.55 + 0.9*grain*grain);
          float lr = degrees(l), rift = smoothstep(-8., 6., lr) * (1. - smoothstep(70., 88., lr));
          float lane = exp(-0.5*pow((degrees(b) - 1.2 - 1.5*sin(radians(lr*3.)))/2.3, 2.));
          float near = exp(-0.5*pow(degrees(b)/(3. + 4.*c2), 2.)) * (0.35 + 0.65*c2);          // where the dust lies: near the plane, more inward
          float lanesD = 0.9*smoothstep(0.55, 0.95, rfbm(w*11. + 2.)) + 0.4*smoothstep(0.6, 0.95, rfbm(w*32. + 8.));   // dust lanes: streaky, two scales
          float dust = near*lanesD*1.2 + rift*lane*(0.6 + 1.0*smoothstep(0.35, 0.7, fbm(w*16. + 3.))) + 1.6*cld(l, b, 301., -1., 3., 2.5);
          float I = band * clump * exp(-2.6*dust);
          I = pow(I, 1.3);                                                                                   // contrast
          vec3 C = uCol * uI * I;
          // A5 (after Michael's 'Yes, fetch it'): the photographic Milky Way, ESO/S. Brunier (eso0932a, CC BY 4.0), stars removed
          // (tools/make_milkyway.py). Equirectangular in galactic coordinates: centre = galactic centre, longitude to the left, north up.
          if (uPhoto > 0.) C = texture2D(uMW, vec2(fract(0.5 - l/6.2831853), 0.5 + b/3.1415927)).rgb * uPhoto;
          gl_FragColor = vec4(C, 1.);
#include <colorspace_fragment>
        }` }));
    mwGlow.frustumCulled = false; scene.add(mwGlow);
    if (window.CT83_MILKYWAY) { const img = new Image(); img.onload = () => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace;
      t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; mwGlowU.uMW.value = t; mwPhoto = true; }; img.src = window.CT83_MILKYWAY; }
  }

  // sun, moon, planets: discs on the dome where the ray from each cage projector meets it
  const bodyMat = (col, kind) => new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(col) }, uI: { value: 1 }, uSun: { value: new THREE.Vector3(0, 0, 1) }, uKind: { value: kind } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 uCol; uniform float uI, uKind; uniform vec3 uSun; varying vec2 vU;
      void main(){ float r = length(vU); vec3 c;
        if (uKind < 0.5) {            // sun: disc (1/6 of the quad) with a soft halo
          float rd = r*6.; c = uCol*uI*(smoothstep(1.05,0.95,rd)*1.6 + 0.10*exp(-rd*0.9));
        } else if (uKind < 1.5) {     // moon with its phase
          // B6 (item 109): the disc fills the inner 1/1.8 of the quad; outside it a soft glow that grows with the lit fraction
          float rr = r*1.8, fr = (1. + uSun.z)*0.5;
          if (rr > 1.) { if (r > 1.) discard; c = uCol*uI*0.07*fr*exp(-(rr - 1.)*4.5)*smoothstep(1.,0.85,r); }
          else { vec3 n = vec3(vU*1.8, sqrt(max(0.,1.-rr*rr))); float lit = smoothstep(-0.04,0.04,dot(n,uSun));
          c = uCol*uI*(lit*(0.85+0.15*n.z) + 0.012) * smoothstep(1.,0.96,rr); }
        } else { c = uCol*uI*exp(-r*r*5.); }
        gl_FragColor = vec4(c,1.);
#include <colorspace_fragment>

      }` });
  const quad = new THREE.PlaneGeometry(1, 1);
  // B6 (item 109): our Moon is drawn MOON_X times its true size (0.52 deg). At true size it was about 5 pixels across in the normal views
  // and looked like one more star. A show liberty (a real Zeiss Moon projector throws it at true size); ISSUES Q77.
  const MOON_X = 4;
  // A5 (item 22): the planets at their TRUE angular size (from the distance, A.bodies), with their phase, flattening, the pole (and
  // Saturn's rings) turned as on the sky, and a colour and a simple drawn surface each. At true size a planet is far smaller than a
  // pixel in every normal view (Jupiter 30-50", one pixel of the Seat view is about 270"), so it shows as a point of its colour; its disc
  // and surface only show when zoomed in (wheel; A5 zooms down to a 0.2 deg field). Point and disc carry the same light.
  // Surfaces are drawn, not maps: Mercury grey mottled, Venus plain cream, Mars orange with dark patches and white polar caps, Jupiter
  // its belts and zones, Saturn pale bands and the A, B and C rings with the Cassini division. Not drawn: the Great Red Spot, the real
  // Martian markings (no rotation), ring shadows, and the change of brightness with distance and phase (BODY_MAG is fixed, as before).
  const BODY_COL = { sun: 0xfff2d8, moon: 0xf0ece0, mercury: 0xb8ada0, venus: 0xfff3d6, mars: 0xf09058, jupiter: 0xf0dcbc, saturn: 0xead39a };
  const PL_TYPE = { mercury: 0, venus: 1, mars: 2, jupiter: 3, saturn: 4 };
  const POLE = { mercury: [281.01, 61.42], venus: [272.76, 67.16], mars: [317.68, 52.89], jupiter: [268.06, 64.50], saturn: [40.59, 83.54] };   // north pole RA, Dec (J2000, IAU WGCCRE)
  const poleJ = {}; for (const k in POLE) { const [a, d] = POLE[k].map(x => x * D2R); poleJ[k] = new V3(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)); }
  const planetMat = (k, o = {}) => new THREE.ShaderMaterial({   // A20: o = {col, type, flat} for the alien planets (item 75); uHalo 0 = as before
    uniforms: { uCol: { value: new THREE.Color(o.col ?? BODY_COL[k]) }, uI: { value: 1 }, uSun: { value: new V3(0, 0, 1) }, uPole: { value: new V3(0, 1, 0) },
      uQ: { value: 3 }, uRpx: { value: 0.1 }, uType: { value: o.type ?? PL_TYPE[k] }, uFlat: { value: o.flat ?? A.FLAT[k] }, uHalo: { value: 0 }, uTD: { value: new THREE.Color(...(o.td ?? [1, 1, 1])) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 uCol, uSun, uPole; uniform float uI, uQ, uRpx, uType, uFlat, uHalo; uniform vec3 uTD; varying vec2 vU;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
      float fb(vec3 p){ return 0.5*vn(p) + 0.3*vn(p*2.1+5.) + 0.2*vn(p*4.3+9.); }
      vec3 band(float lat){   // Jupiter: zones (light) and belts (dark) by planetographic latitude, degrees
        vec3 Z = vec3(0.98, 0.90, 0.76), B = vec3(0.56, 0.38, 0.26), P = vec3(0.66, 0.62, 0.58);
        float belt = smoothstep(6., 8., lat)*(1.-smoothstep(17., 19., lat)) + 0.7*smoothstep(6., 8., -lat)*(1.-smoothstep(19., 21., -lat))
                   + 0.5*smoothstep(24., 26., lat)*(1.-smoothstep(30., 32., lat)) + 0.5*smoothstep(26., 28., -lat)*(1.-smoothstep(32., 34., -lat));
        return mix(mix(Z, B, belt), P, smoothstep(40., 60., abs(lat)));
      }
      void main(){
        vec2 ppx = vU*uQ; float rp = length(ppx);
        vec3 pt = uCol*exp(-rp*rp/1.25);                          // unresolved: a point about 2 px across, of the planet's colour
        vec3 dc = vec3(0.);
        if (uRpx > 0.6) {
          vec2 d = ppx/uRpx;                                      // in equatorial radii
          vec3 pl = normalize(uPole); vec2 pp = pl.xy; float pz = pl.z;
          vec2 e1 = length(pp) > 1e-4 ? normalize(pp) : vec2(0., 1.), e2 = vec2(e1.y, -e1.x);
          float kb = sqrt((1.-uFlat)*(1.-uFlat)*(1.-pz*pz) + pz*pz);   // apparent polar/equatorial ratio
          float a = dot(d, e2), bq = dot(d, e1)/kb, rr = a*a + bq*bq;
          float edge = 1.5/uRpx, globe = smoothstep(1., 1. - edge, sqrt(rr));
          vec3 col = vec3(0.);
          if (rr < 1.) {
            vec3 n = vec3(a*vec3(e2, 0.) + bq*vec3(e1, 0.)) + vec3(0., 0., sqrt(1. - rr));
            float lat = degrees(asin(clamp(dot(n, pl), -1., 1.)));
            float lit = smoothstep(-0.04, 0.04, dot(n, normalize(uSun))), limb = 0.55 + 0.45*pow(n.z, 0.5);
            vec3 s;
            if (uType < 0.5) s = vec3(0.72, 0.67, 0.61)*(0.75 + 0.5*fb(n*7.));
            else if (uType < 1.5) s = vec3(1.0, 0.95, 0.84);
            else if (uType < 2.5) s = mix(vec3(0.95, 0.52, 0.30), vec3(0.45, 0.25, 0.16), smoothstep(0.5, 0.75, fb(n*3.+2.)));
            else if (uType < 3.5) s = band(lat + 2.5*(fb(n*9.) - 0.5));
            else s = mix(vec3(0.95, 0.85, 0.60), vec3(0.70, 0.66, 0.58), smoothstep(30., 70., abs(lat))) * (0.94 + 0.12*sin(radians(lat)*22.));
            if (uType > 1.5 && uType < 2.5) s = mix(s, vec3(1.), smoothstep(74., 80., abs(lat)));   // Mars: polar caps
            col = s*lit*limb*globe;
          }
          if (uType > 3.5 && abs(pz) > 1e-3) {                    // Saturn's rings in the plane normal to the pole
            vec3 q = vec3(d, -(d.x*pl.x + d.y*pl.y)/pz); float rq = length(q);
            float op = 0.3*step(1.24, rq)*step(rq, 1.53) + 0.95*step(1.53, rq)*step(rq, 1.95) + 0.08*step(1.95, rq)*step(rq, 2.03) + 0.65*step(2.03, rq)*step(rq, 2.27);
            vec3 rc = vec3(0.85, 0.78, 0.62)*op;
            if (rr < 1. && q.z < 0.) rc = vec3(0.);              // behind the globe
            col = (rr < 1. && q.z >= 0.) ? mix(col, rc/max(op, 1e-3), op) : col + rc;
          }
          dc = col*uTD;   // A20: uTD tints the disc (1,1,1 = as before)
        }
        float res = smoothstep(0.9, 1.6, uRpx);                   // from point to disc as the disc grows past about a pixel
        gl_FragColor = vec4(mix(uI*pt, min(0.8*uI, 0.9)*dc, res) + uHalo*uCol*exp(-max(rp/max(uRpx, 0.5) - 1., 0.)*3.)*smoothstep(0.9, 1.0, rp/max(uRpx, 0.5)), 1.);   // A20: uHalo, a glow round a bright alien planet   // a resolved disc is capped below white so its surface shows (a liberty)
#include <colorspace_fragment>
      }` });
  const bodyMesh = {};
  for (const k of A.BODIES) { const m = new THREE.Mesh(quad, k in PL_TYPE ? planetMat(k) : bodyMat(BODY_COL[k], k === 'sun' ? 0 : 1)); m.frustumCulled = false; scene.add(m); bodyMesh[k] = m; }

  // coordinate circles: meridian (fixed), celestial equator (turns with the daily axis), ecliptic (with the dumbbell). Projected from the centre.
  const circMat = (col) => new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(col) }, uI: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float vY; void main(){ vec4 w = modelMatrix*vec4(position,1.); vY = w.y; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'uniform vec3 uCol; uniform float uI; varying float vY; void main(){ if (vY < 0.02) discard; gl_FragColor = vec4(uCol*uI,1.);\n#include <colorspace_fragment>\n}' });
  function circle(plane) {
    const pts = []; for (let i = 0; i <= 720; i++) { const t = i / 720 * Math.PI * 2, c = Math.cos(t) * R * 0.995, s = Math.sin(t) * R * 0.995; pts.push(plane === 'xz' ? new V3(c, 0, s) : plane === 'xy' ? new V3(c, s, 0) : new V3(0, c, s)); }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }
  const meridian = new THREE.Line(circle('yz'), circMat(0xff7a50)); scene.add(meridian);
  const equator = new THREE.Line(circle('xz'), circMat(0x6fb0ff)); dailyG.add(equator);
  const ecliptic = new THREE.Line(circle('xy'), circMat(0xffd36a)); precG.add(ecliptic);
  for (const l of [meridian, equator, ecliptic]) l.frustumCulled = false;

  // ---------------------------------------------------------------- A2: name labels (the Labels button). A presentation aid, NOT a Zeiss
  // projector: the labels are placed where the star or planet lands on the dome, just to its right. The stars labelled are the 21
  // "first-magnitude" stars (every star brighter than V 1.4 in the catalogue; Alpha Centauri counted once) and Polaris; IAU proper names.
  const LABEL_STARS = { 2491: 'Sirius', 2326: 'Canopus', 5459: 'Rigil Kentaurus', 5340: 'Arcturus', 7001: 'Vega', 1708: 'Capella', 1713: 'Rigel',
    2943: 'Procyon', 472: 'Achernar', 2061: 'Betelgeuse', 5267: 'Hadar', 7557: 'Altair', 4730: 'Acrux', 1457: 'Aldebaran', 6134: 'Antares',
    5056: 'Spica', 2990: 'Pollux', 8728: 'Fomalhaut', 7924: 'Deneb', 4853: 'Mimosa', 3982: 'Regulus', 424: 'Polaris' };
  const LABEL_PLANETS = { mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn' };
  function labelSprite(text, col) {   // about 2.5 deg tall, starting just right of the object; drawn over the dome (no depth test) so the flat label is not cut by the curved dome
    const fs = 40, font = `500 ${fs}px "Segoe UI", Arial, sans-serif`, mg = document.createElement('canvas').getContext('2d'); mg.font = font;
    const w = Math.ceil(mg.measureText(text).width) + 28, h = 56;
    const tex = canvasTex(w, h, (g) => { g.font = font; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(text, 14, h / 2 + 1); });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, opacity: 0.8 }));
    const H = 0.5; sp.scale.set(H * w / h, H, 1); sp.center.set(-0.06, 0.5); sp.renderOrder = 10; sp.visible = false; sp.frustumCulled = false; scene.add(sp); return sp;
  }
  const labels = [];
  for (const hr in LABEL_STARS) { const i = ST.hr.indexOf(+hr); if (i >= 0) labels.push({ sp: labelSprite(LABEL_STARS[hr], '#c9d6ee'), p: new V3(ST.d[i * 5], ST.d[i * 5 + 1], ST.d[i * 5 + 2]) }); }
  for (const k in LABEL_PLANETS) labels.push({ sp: labelSprite(LABEL_PLANETS[k], '#f1d9a6'), body: k });
  const labV = new V3();
  function updateLabels() {
    const S = A.S, P = A.P;
    for (const l of labels) {
      if (l.body) { const m = bodyMesh[l.body]; l.sp.visible = !!S.plabels && m.visible; if (l.sp.visible) l.sp.position.copy(m.position).multiplyScalar(0.985); continue; }   // B2 (item 91): planet names have their own button
      if (!S.labels) { l.sp.visible = false; continue; }
      labV.copy(l.p).applyMatrix3(starU.uRot.value).normalize();
      l.sp.visible = labV.y > 0.015 && P.stars > 0 && !S.alien;   /* A8: the names are of Earth stars */ l.sp.position.copy(labV).multiplyScalar(R * 0.985);
    }
  }

  // ---------------------------------------------------------------- B2 (item 90): constellation lines and names. A presentation aid,
  // not the Zeiss star plates (theatres used separate figure projectors). Data: d3-celestial by Olaf Frohn (BSD 3-clause),
  // data/constellations.js (tools/make_constellations.py): J2000 unit vectors in the star frame, so they turn with the stars exactly
  // as the labels do. Earth only (the alien sky has no constellations).
  const CON = window.CT83_CONST || { seg: [], names: [] };
  const conGeo = new THREE.BufferGeometry(); conGeo.setAttribute('position', new THREE.Float32BufferAttribute(CON.seg.map(x => x * R * 0.99), 3));
  const conLines = new THREE.LineSegments(conGeo, circMat(0x86aee0)); conLines.matrixAutoUpdate = false; conLines.frustumCulled = false; conLines.renderOrder = 4; conLines.visible = false; scene.add(conLines);
  const conLabels = CON.names.map(c => { const sp = labelSprite(c.n.toUpperCase(), '#8fb2dc'); sp.center.set(0.5, 0.5); sp.material.opacity = 0.7; return { sp, p: new V3(c.p[0], c.p[1], c.p[2]) }; });
  function updateConst(ex) {
    const S = A.S, on = !!S.constOn && !S.alien;
    conLines.visible = on;
    if (on) { conLines.matrix.setFromMatrix3(starU.uRot.value); conLines.matrixWorldNeedsUpdate = true; conLines.material.uniforms.uI.value = 0.5 * ex; }
    for (const l of conLabels) {
      if (!on) { l.sp.visible = false; continue; }
      labV.copy(l.p).applyMatrix3(starU.uRot.value).normalize(); l.sp.visible = labV.y > 0.03; l.sp.position.copy(labV).multiplyScalar(R * 0.985);
    }
  }

  // ---------------------------------------------------------------- B2 (item 92): the lecturer's arrow pointer, a small projector of a
  // light arrow; over the sky it replaces the mouse cursor. About 4 deg long on the dome, tip at the point.
  const ptrTex = canvasTex(128, 128, (g) => {
    g.translate(8, 8); g.shadowColor = 'rgba(255,215,140,0.9)'; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 74); g.lineTo(19, 57); g.lineTo(33, 90); g.lineTo(46, 84); g.lineTo(32, 52); g.lineTo(57, 52); g.closePath();
    g.fillStyle = 'rgba(255,244,205,0.95)'; g.fill();
  });
  const lecPtr = new THREE.Sprite(new THREE.SpriteMaterial({ map: ptrTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  lecPtr.center.set(8 / 128, 1 - 8 / 128); lecPtr.renderOrder = 12; lecPtr.visible = false; lecPtr.frustumCulled = false; scene.add(lecPtr);
  const ptrRay = new THREE.Raycaster(), ptrV2 = new THREE.Vector2(), PTR_DEG = 4;
  function pointAt(nx, ny) {   // mouse in normalized device coordinates, or null; true when the pointer is on the dome above the horizon
    if (nx === null) { lecPtr.visible = false; return false; }
    ptrRay.setFromCamera(ptrV2.set(nx, ny), camera);
    const h = domeHit(ptrRay.ray.origin, ptrRay.ray.direction, true);
    if (!(h.y > R * 0.02)) { lecPtr.visible = false; return false; }
    lecPtr.position.copy(h).multiplyScalar(0.985); const sz = R * PTR_DEG * D2R; lecPtr.scale.set(sz, sz, 1); lecPtr.visible = true; return true;
  }

  // ---------------------------------------------------------------- B2 (items 96-97): meteors (show effect, not the Zeiss). They burn in
  // the air, so they are fixed to the horizon, not the stars. A shower's meteors run away from its radiant, which turns with the stars:
  // the Geminids, IMO 2026 calendar: radiant RA 112 deg, Dec +33 deg (J2000), V = 35 km/s (slow, so long and lasting, about 0.4-1.2 s).
  // Path lengths, durations and the shower rate (one every 1.2 s on average, far more than a real ZHR 150) are choices for the show.
  const MET = { max: 8, n: 90, radiant: (() => { const a = 112 * D2R, d = 33 * D2R; return new V3(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)); })(), every: 1.2 };
  const metPos = new Float32Array(MET.max * MET.n * 3), metI = new Float32Array(MET.max * MET.n), metS = new Float32Array(MET.max * MET.n);
  const metGeo = new THREE.BufferGeometry(); metGeo.setAttribute('position', new THREE.BufferAttribute(metPos, 3)); metGeo.setAttribute('aI', new THREE.BufferAttribute(metI, 1)); metGeo.setAttribute('aS', new THREE.BufferAttribute(metS, 1));
  const metU = { uPx: { value: 1 } };
  const metPts = new THREE.Points(metGeo, new THREE.ShaderMaterial({ uniforms: metU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float aI, aS; uniform float uPx; varying float vI; void main(){ vI = aI; gl_PointSize = aS*uPx; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying float vI; void main(){ float r = length(gl_PointCoord - 0.5)*2.; if (r > 1. || vI <= 0.) discard; gl_FragColor = vec4(vec3(1.0, 0.95, 0.86)*vI*exp(-r*r*3.), 1.);\n#include <colorspace_fragment>\n}' }));
  metPts.frustumCulled = false; metPts.renderOrder = 7; scene.add(metPts);
  const mets = []; let metLastT = null, metNext = 0;
  function spawnMeteor(shower, at) {   // at: optional world direction to start from (used by the test)
    const S = A.S, t0 = S.metT || 0; let P0 = null, tg = null, L = 0;
    const Rw = shower ? MET.radiant.clone().applyMatrix3(starU.uRot.value).normalize() : null;
    for (let tries = 0; tries < 60 && !P0; tries++) {
      const p = at && tries === 0 ? at.clone().normalize() : dirAA(Math.random() * 360, 15 + Math.random() * 60);
      if (Rw) { const ang = Math.acos(Math.max(-1, Math.min(1, p.dot(Rw)))); if (ang < 8 * D2R || ang > 75 * D2R) continue;
        tg = p.clone().addScaledVector(Rw, -Rw.dot(p)).normalize(); L = Math.min(25, Math.max(4, ang / D2R * 0.4)) * D2R; }
      else { tg = new V3().crossVectors(p, new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)).normalize(); if (tg.y > 0.2) tg.negate(); L = (6 + Math.random() * 16) * D2R; }
      P0 = p;
    }
    if (!P0) return false;
    mets.push({ P0, tg, L, t0, dur: 0.35 + L / D2R / 30, b: 0.7 + Math.random() * 0.8 });
    if (mets.length > MET.max) mets.shift();
    return true;
  }
  const metP = new V3();
  function updateMeteors(ex) {
    const S = A.S, t = S.metT || 0;
    if (metLastT === null) metLastT = t;
    if (S.shower) { if (t >= metNext) { spawnMeteor(true); metNext = t - MET.every * Math.log(1 - Math.random() * 0.98); } } else metNext = t;
    metLastT = t;
    for (let i = mets.length - 1; i >= 0; i--) if (t - mets[i].t0 > mets[i].dur * 1.3) mets.splice(i, 1);
    metI.fill(0);
    mets.forEach((m, j) => {
      const u = (t - m.t0) / m.dur, th = m.L * Math.min(Math.max(u, 0), 1), tl = m.L * 0.45;
      const env = Math.min(1, Math.max(0, u) / 0.12) * (u < 1 ? 1 : Math.max(0, 1 - (u - 1) / 0.3));
      for (let k = 0; k < MET.n; k++) {
        const f = k / (MET.n - 1), a = th - tl * f, idx = j * MET.n + k;
        if (a < 0) continue;
        metP.copy(m.P0).multiplyScalar(Math.cos(a)).addScaledVector(m.tg, Math.sin(a));
        if (metP.y < 0.005) continue;
        metPos[idx * 3] = metP.x * R * 0.99; metPos[idx * 3 + 1] = metP.y * R * 0.99; metPos[idx * 3 + 2] = metP.z * R * 0.99;
        metI[idx] = m.b * env * Math.pow(1 - f, 1.6) * (k === 0 ? 1.6 : 1) * ex; metS[idx] = 2 + 3.5 * (1 - f);
      }
    });
    metGeo.attributes.position.needsUpdate = metGeo.attributes.aI.needsUpdate = metGeo.attributes.aS.needsUpdate = true;
    metU.uPx.value = renderer.getPixelRatio();
  }

  // ---------------------------------------------------------------- B5 (items 106, 108): aurora and a nuclear burst in low Earth orbit.
  // Show effects in the air (fixed to the horizon, like the meteors), drawn on one additive layer just inside the dome by a shader that
  // looks along each dome direction from the dome centre. Both are PROCEDURAL; no aurora photograph or measured data is used (ISSUES Q72).
  // Aurora (research/2026-12-19_wikipedia_aurora): curtains are thin sheets of light standing on the field lines (drawn vertical: a
  // liberty, the real field dips 70-80 deg), with a sharp lower edge near 100 km, green O 557.7 nm from there up (falling off over
  // ~35 km), red O 630 nm higher (about 180-350 km), and a thin blue/purple N2+ 428 nm fringe at the lower edge in strong storms. Each
  // sheet is placed at a ground distance N (km) toward geographic north (not magnetic north: a liberty), with slow folds; the height seen
  // along a ray is h = D tan(alt) + D^2 / (2 x 6371 km), so the curtain's heights land at the right elevations for that distance, and
  // vertical rays converge at the zenith when the sheets are overhead (the corona form). Rays drift and flicker; sizes, speeds and
  // brightness are choices set by eye. 'north': a great storm seen from mid-latitudes, sheets 380-650 km to the north (green bottom at
  // about 12 deg, red tops to about 35 deg, a red glow low in the north). 'overhead': as seen under the auroral oval, sheets across the sky.
  // Nuclear burst (research/2026-12-19_wikipedia_starfish-prime): Starfish Prime, 1.4 Mt at 400 km, 9 July 1962, seen from Hawaii
  // 1,450 km away about 10 deg above the horizon. The timeline follows the Kwajalein eyewitness account (in "A 'Quick Look' at the
  // Technical Results of Starfish Prime", Aug 1962, quoted on that page): white flash -> expanding green ball -> white fingers rising to
  // ~40 deg in arcs bending toward the poles, gone in seconds -> concentric rings moving out and stopping ~50 deg up, then frozen
  // (within ~45 s) -> the burst point purple, then magenta, fading -> a dull red glow from 50 deg north and south of the burst's bearing,
  // spreading inward and upward until the sky toward the burst is red 100 deg wide and halfway to the zenith, with white arcs, for no less
  // than 90 minutes. Here the red holds NUKE.hold s then fades over NUKE.fade s (a compression, Q73). The green/red curtains toward the
  // burst follow the item's "ribbons of green and other colors"; their form is my choice. The burst is put due east (Q73).
  const NUKE = { az: 90, alt: 10, hold: 240, fade: 60 };
  const skyEvU = { uAur: { value: 0 }, uAurOver: { value: 0 }, uT: { value: 0 }, uNk: { value: -1 }, uNkOff: { value: 1 }, uB: { value: new V3(1, 0, 0) }, uEx: { value: 1 } };
  const skyEv = new THREE.Mesh(new THREE.SphereGeometry(R * 0.994, 192, 64, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: skyEvU, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uAur, uAurOver, uT, uNk, uNkOff, uEx; uniform vec3 uB; varying vec3 vP;
      const float RE = 6371.;
      float h1(float n){ return fract(sin(n*12.9898)*43758.5453); }
      float vn(float x){ float i = floor(x), f = fract(x); f = f*f*(3. - 2.*f); return mix(h1(i), h1(i + 1.), f); }
      float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); float a = h1(i.x + i.y*57.), b = h1(i.x + 1. + i.y*57.), c = h1(i.x + (i.y + 1.)*57.), d = h1(i.x + 1. + (i.y + 1.)*57.);
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
      // one curtain: ux = along the sheet, uy = toward it (horizontal unit vector parts), tA = tan(altitude), N = its ground distance (km)
      vec3 curtain(float ux, float uy, float tA, float N, float sd, float t, float strong){
        if (uy*N <= 0.) return vec3(0.);
        float D = N/uy, x = D*ux;
        for (int k = 0; k < 2; k++){ float Nw = N + 70.*sin(x/450. + sd*3.1 + t*0.04) + 22.*sin(x/120. + sd*7.3 - t*0.13); D = Nw/uy; x = D*ux; }
        if (D <= 0. || D > 2600.) return vec3(0.);
        float h = D*tA + D*D/(2.*RE), hb = 100. + 12.*vn(x/90. + sd*11.);
        float ray = pow(vn(x/5.5 + sd*50. + t*0.9), 4.)*2.0 + 0.5*pow(vn(x/35. + sd*20. - t*0.25), 2.);
        float env = smoothstep(0.3, 0.8, vn(x/380. + sd*9. + t*0.015)) * (0.75 + 0.25*sin(t*0.7 + x/300.));
        float g = smoothstep(hb - 3., hb + 3., h)*exp(-max(h - hb, 0.)/38.);
        float r = exp(-pow((h - 250.)/85., 2.))*smoothstep(hb + 10., hb + 60., h)*(0.55 + 0.45*strong);
        float b = strong*exp(-pow((h - hb - 2.)/5., 2.));
        float fp = min(1./max(abs(uy), 0.05), 6.);
        return (g*vec3(0.22, 1.0, 0.45)*2.4 + r*vec3(1.0, 0.13, 0.20)*0.4 + b*vec3(0.5, 0.3, 1.0)*1.2)*env*(0.12 + ray)*fp*0.05;
      }
      void main(){
        vec3 n = normalize(vP); float sa = clamp(n.y, 0.002, 1.), tA = sa/sqrt(1. - sa*sa + 1e-6);
        vec2 hz = normalize(vec2(n.x, -n.z) + 1e-6);   // (east, north)
        float ext = smoothstep(0., 0.08, sa);           // a little extinction at the horizon
        vec3 c = vec3(0.);
        if (uAur > 0.001){
          vec3 a = vec3(0.);
          if (uAurOver < 0.5){
            a += curtain(hz.x, hz.y, tA, 380., 1.0, uT, 0.6) + curtain(hz.x, hz.y, tA, 470., 2.0, uT*1.1, 0.4) + curtain(hz.x, hz.y, tA, 650., 3.0, uT*0.9, 0.3);
            float al = asin(sa); a += vec3(0.55, 0.05, 0.07)*0.05*exp(-al/0.25)*smoothstep(-0.3, 0.6, hz.y);   // red glow low in the north
          } else {
            a += curtain(hz.x, hz.y, tA, -260., 4.0, uT, 0.8) + curtain(hz.x, hz.y, tA, -70., 5.0, uT*1.2, 1.0) + curtain(hz.x, hz.y, tA, 110., 6.0, uT*0.9, 1.0) + curtain(hz.x, hz.y, tA, 330., 7.0, uT*1.05, 0.6);
          }
          c += a*uAur;
        }
        if (uNk >= 0.){
          float t = uNk, th = acos(clamp(dot(n, uB), -1., 1.));
          vec3 up = normalize(vec3(0., 1., 0.) - uB*uB.y), sd = cross(uB, up); vec3 v = n - uB*cos(th);
          float ph = atan(dot(v, sd), dot(v, up)), thd = degrees(th);
          vec3 k = vec3(1.)*8.*exp(-t/0.12);                                                         // the flash: the whole sky
          k += vec3(1., 0.97, 0.9)*(30.*exp(-t/0.5) + 3.*exp(-t/4.))*exp(-thd*thd/(2.*1.2*1.2));       // the burst point
          float rb = 16.*(1. - exp(-t/3.)), Ib = smoothstep(0.2, 1.2, t)*exp(-max(t - 8., 0.)/10.);
          k += vec3(0.3, 1., 0.5)*0.9*Ib*smoothstep(rb + 1., rb - 4., thd)*(0.55 + 0.45*vn2(vec2(ph*6., thd*0.4) + t*0.2));   // green ball
          float If = smoothstep(1., 3., t)*(1. - smoothstep(9., 18., t)), ef = 38.*smoothstep(1., 7., t);
          for (int i = 0; i < 6; i++){                                                                // white fingers bending to the poles
            float s0 = (i < 3 ? 1. : -1.), p0 = radians(3. + 6.*float(i - (i < 3 ? 0 : 3)));   // they rise nearly straight up, then arc over
            float pf = s0*(p0 + radians(110.)*pow(thd/40., 1.6)), dp = abs(ph - pf)*sin(th);       // toward north and south and come down
            k += vec3(0.92, 0.95, 1.)*0.8*If*exp(-pow(degrees(dp)/1.0, 2.))*smoothstep(ef, ef - 6., thd)*smoothstep(1., 4., thd);
          }
          float Ir = smoothstep(8., 13., t)*(0.45 + 0.55*exp(-max(t - 40., 0.)/40.))*uNkOff;
          for (int i = 0; i < 4; i++){                                                                // rings: out, then frozen
            float Rk = 14. + 11.*float(i), rr = Rk*(1. - exp(-max(t - 8., 0.)/7.));
            k += vec3(0.8, 0.86, 1.)*0.38*Ir*exp(-pow((thd - rr)/1.4, 2.))*(0.4 + 0.6*vn2(vec2(ph*10. + float(i)*5., 0.)));
          }
          float pm = smoothstep(25., 40., t)*(1. - smoothstep(55., 95., t));                          // purple, then magenta, at the burst
          k += mix(vec3(0.55, 0.3, 1.), vec3(1., 0.2, 0.75), smoothstep(35., 65., t))*1.6*pm*exp(-thd*thd/(2.*6.*6.));
          // the red sky: from 50 deg either side of the burst's bearing on the horizon, spreading in and up (45 s -> ~150 s)
          float azB = atan(uB.x, -uB.z), az = atan(n.x, -n.z), al = degrees(asin(sa));
          float dAz = degrees(abs(mod(az - azB + 3.14159265, 6.2831853) - 3.14159265));
          float g = 75.*smoothstep(45., 150., t), d1 = length(vec2(dAz - 50., al));
          float mask = smoothstep(g + 12., g - 12., d1)*smoothstep(75., 40., dAz)*smoothstep(58., 30., al);   // dAz is 0..180 either side, so d1 covers both seeds
          float Ired = smoothstep(45., 70., t)*uNkOff;
          k += vec3(0.62, 0.05, 0.04)*0.26*Ired*mask*(0.7 + 0.3*vn2(vec2(az*8., al*0.2) + t*0.01));
          // ribbons of green and red toward the burst: curtains in the burst's frame (bearing = 'north' of the curtain function)
          vec2 fB = normalize(vec2(uB.x, -uB.z)); float ux = hz.x*fB.y - hz.y*fB.x, uy = dot(hz, fB);
          float Irb = smoothstep(15., 35., t)*uNkOff;
          k += (curtain(ux, uy, tA, 700., 11., uT*1.3, 1.) + curtain(ux, uy, tA, 950., 12., uT*1.1, 1.) + curtain(ux, uy, tA, 1250., 13., uT, 1.))*1.4*Irb;
          c += k;
        }
        gl_FragColor = vec4(c*ext*uEx, 1.);
#include <colorspace_fragment>
      }` }));
  skyEv.frustumCulled = false; skyEv.renderOrder = 3; skyEv.visible = false; room.add(skyEv);
  let aurFade = 0, skyLastT = 0;
  function updateSkyEvents(ex, dt) {
    const S = A.S, want = S.aurora && S.aurora !== 'off' ? 1 : 0;
    aurFade += Math.sign(want - aurFade) * Math.min(Math.abs(want - aurFade), dt / 6);   // 6 s fade in and out
    skyEvU.uAur.value = aurFade; skyEvU.uAurOver.value = S.aurora === 'overhead' ? 1 : 0; skyEvU.uT.value = S.metT || 0; skyEvU.uEx.value = ex;
    let nk = -1, off = 1;
    if (S.nukeT >= 0) { nk = S.nukeT; const tEnd = 45 + NUKE.hold; off = nk < tEnd ? 1 : Math.max(0, 1 - (nk - tEnd) / NUKE.fade);
      if (S.nukeOff >= 0) off *= Math.max(0, 1 - S.nukeOff / 3);   // switched off: fades in 3 s
      if (off <= 0 && (nk > 100 || S.nukeOff >= 3)) { S.nukeT = -1; nk = -1; } }
    skyEvU.uNk.value = nk; skyEvU.uNkOff.value = off; skyEvU.uB.value.copy(dirAA(NUKE.az, NUKE.alt));
    skyEv.visible = aurFade > 0.001 || nk >= 0;
    return nk >= 0 ? 2.2 * Math.exp(-nk / 0.15) + 0.25 * Math.exp(-nk / 3) : 0;   // the flash lights the theatre
  }

  // ---------------------------------------------------------------- A4: horizon text from cove slide projectors
  // An AUXILIARY of the theatre, not part of the Zeiss (no Zeiss source kept here lists a text projector on the Model VI). Each slide
  // throws one line of text onto the dome in a band from 4 deg to 11 deg above the horizon, centred on a compass direction; 'all' puts a
  // copy at N, E, S and W, one per projector. The projectors themselves are not drawn (their place in the cove is not known).
  // A5 (items 21, 25): the text is TYPED letter by letter (S.textN letters so far, at TYPE_CPS a second, run by main) into a window of
  // 32 letters; once the window is full the line slides left and the oldest letters fade off the left edge. The line repeats after a
  // gap of 8 spaces. Smaller (letters 3 deg tall, band 5-8 deg) and dimmer than A4, in a typewriter face; additive light, so the stars
  // show through it. The 'slide' of each projector is the whole line; the window is drawn by the shader.
  const TXT = { a0: 5 * D2R, a1: 8 * D2R, W: 32, GAP: 8 };
  const textMeshes = [];
  const textU = { uTex: { value: null }, uN: { value: 0 }, uL: { value: 1 }, uW: { value: TXT.W }, uI: { value: 0 } };
  const textMat = new THREE.ShaderMaterial({ uniforms: textU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D uTex; uniform float uN, uL, uW, uI; varying vec2 vU;
      void main(){
        float x = vU.x*uW, s = max(0., uN - uW) + x;              // letter position in the endless line
        if (uI <= 0. || s >= floor(uN)) discard;                  // not typed yet
        float a = texture2D(uTex, vec2((mod(floor(s), uL) + fract(s))/uL, vU.y)).r;
        if (uN > uW) a *= smoothstep(0., 1.5, x);                 // leaving off the left edge
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.86)*a*uI, 1.);
#include <colorspace_fragment>
      }` });
  function setText(msg, where) {
    for (const m of textMeshes) { scene.remove(m); m.geometry.dispose(); } textMeshes.length = 0;
    if (textU.uTex.value) { textU.uTex.value.dispose(); textU.uTex.value = null; }
    msg = (msg || '').replace(/^\s+/, ''); if (!msg.trim()) return;
    const line = /\s$/.test(msg) ? msg : msg + ' '.repeat(TXT.GAP), L = line.length;   // A8 (item 41): a text that ends in spaces keeps them as its own gap
    const H = Math.max(40, Math.min(96, Math.floor(8000 / (L * 0.6))));                         // keep the strip under 8k pixels
    const font = `700 ${Math.round(H * 0.72)}px "Courier New", Courier, monospace`, mg = document.createElement('canvas').getContext('2d'); mg.font = font;
    const cw = Math.ceil(mg.measureText('M').width);
    const tex = canvasTex(cw * L, H, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, cw * L, H); g.font = font; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      for (let i = 0; i < L; i++) g.fillText(line[i], i * cw, H / 2 + 2); }, false);
    tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; textU.uTex.value = tex; textU.uL.value = L;
    const am = (TXT.a0 + TXT.a1) / 2, spanAz = TXT.W * (TXT.a1 - TXT.a0) * cw / H / Math.cos(am);   // letters keep their shape
    const centres = where === 'all' ? [0, 90, 180, 270] : [{ N: 0, E: 90, S: 180, W: 270 }[where] || 0];
    const NI = 64, NJ = 4;
    for (const c of centres) {
      const pos = [], uv = [], idx = [];
      for (let j = 0; j <= NJ; j++) for (let i = 0; i <= NI; i++) {
        const az = c * D2R - spanAz / 2 + spanAz * i / NI, al = TXT.a0 + (TXT.a1 - TXT.a0) * j / NJ, r = R * 0.994;
        pos.push(Math.sin(az) * Math.cos(al) * r, Math.sin(al) * r, -Math.cos(az) * Math.cos(al) * r); uv.push(i / NI, j / NJ);
      }
      for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { const a = j * (NI + 1) + i, b = a + 1, d = a + NI + 1, e = d + 1; idx.push(a, b, d, b, e, d); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
      const m = new THREE.Mesh(geo, textMat); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); textMeshes.push(m);
    }
  }

  // ---------------------------------------------------------------- A5: show effects (items 23, 24). AUXILIARY effect projectors of the
  // theatre, NOT the Zeiss; their places are not drawn. Fixed to the dome (they do not turn with the daily motion).
  const dirAA = (az, alt) => new V3(Math.sin(az * D2R) * Math.cos(alt * D2R), Math.sin(alt * D2R), -Math.cos(az * D2R) * Math.cos(alt * D2R));
  // Seven small moons in a line: they come up over the horizon at azimuth 200 (SSW), cross the western sky on a great circle that peaks
  // at 35 deg altitude at azimuth 290, and set at azimuth 20 (NNE). A6 (item 26): much smaller, brighter, further apart and slower:
  // 0.2 deg across (A5 0.7), 10 deg apart (3.5), 1.5 deg a second (4), gain 6 (3).
  // A7 (item 31): each moon much smaller (0.08 deg, A6 0.2), much slower (0.5 deg a second, A6 1.5), and the line irregular and much
  // more spread: 12 places 9 deg apart of which only 7 hold a moon (places 2, 5, 6, 8 and 9 are empty, as if moons there were lost),
  // and each moon is pushed off its place by a fixed small amount along the line (up to 1.6 deg) and across it (up to 0.35 deg).
  // A8 (item 36): bigger, and each its own size: 0.12 to 0.30 deg across (A7 0.08 for all).
  // A11 (item 59): ten satellites, much further apart (gaps 7-25 deg, uneven, over 162 deg), about half the size, 6 times slower (0.08 deg/s)
  // A13 (item 62): twelve satellites strung along the line across half the sky (from 8 to 172 deg along it at the start), in groups with
  // clear gaps (the widest 28 deg), moving 4 times slower again (0.02 deg/s, 1.2 deg a minute); each emerges (fades in over 2 s) in turn, 3 s apart.
  // A16 (item 68): spread out (gaps x2.5, so only 4-5 are up at a time) and much smaller (1/3 the size); a little brighter per area so they still show.
  const FX7 = { n: 12, sizes: [0.11, 0.13, 0.10, 0.14, 0.11, 0.13, 0.10, 0.13, 0.11, 0.10, 0.12, 0.11], speed: 0.02, I: 18.0, A: dirAA(200, 0), C: dirAA(290, 35),
    at: [0, 30, 52, 110, 140, 160, 230, 255, 282, 352, 375, 410],      // degrees behind the first moon along the line
    order: [5, 0, 9, 3, 11, 7, 1, 10, 4, 8, 2, 6],                 // A13: the order they emerge in
    off: [0.10, -0.30, 0.22, -0.05, 0.35, -0.18, 0.28, -0.12, 0.18, -0.25, 0.06, -0.20] };                  // degrees off the line (across it)
  FX7.N = new V3().crossVectors(FX7.A, FX7.C).normalize();                  // the line's pole (to step across the line)
  FX7.span = FX7.at[FX7.n - 1];
  const fx7Mat = (seed) => new THREE.ShaderMaterial({ uniforms: { uI: { value: 0 }, uSeed: { value: seed } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vU; varying float vY; void main(){ vU = uv*2.-1.; vY = (modelMatrix*vec4(position,1.)).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uI, uSeed; varying vec2 vU; varying float vY;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        if (vY < 0.) discard;                                     // below the horizon (the cove)
        vec2 d = vU*4.; float r = length(d);                       // the quad is 4 moon radii each way (room for the glow)
        vec3 c = vec3(0.);
        if (r < 1.) { vec3 n = vec3(d, sqrt(1. - r*r)); float m = 0.6*vn(n*3. + uSeed) + 0.4*vn(n*9. + uSeed*2.);
          c = vec3(0.92, 0.90, 0.86)*(0.62 + 0.45*smoothstep(0.35, 0.65, m))*(0.8 + 0.2*n.z); }
        c *= smoothstep(1., 0.94, r);
        c += vec3(0.85, 0.88, 1.0)*0.16*exp(-max(r - 1., 0.)*2.2)*step(1., r);   // glow (A6: tighter)
        gl_FragColor = vec4(c*uI, 1.);
#include <colorspace_fragment>
      }` });
  const fx7 = []; for (let i = 0; i < FX7.n; i++) { const m = new THREE.Mesh(quad, fx7Mat(i * 7.31 + 1.3)); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; scene.add(m); fx7.push(m); }
  // A8 (item 35): the damaged (burned-out) moon of A5-A7 is removed. Its picture file (assets/moon_large.js) is kept but no longer loaded.

  // A8 (item 43): a SECOND line of moons in another plane: up at azimuth 330 (NNW), highest at 50 deg at azimuth 240 (WSW), down at
  // azimuth 150 (SSE), so it crosses the first line's path. Closer, so bigger (0.5-0.65 deg) and faster (1 deg a second); evenly
  // spaced 5 deg apart. Each moon's brightness rises and falls regularly, as if it were spinning with one side darker than the other:
  // gain x (0.2 + 0.8 x (0.5 + 0.5 cos(2 pi t / period))), periods 2.6-5.2 s. Cued 100 s after start or Reset; key A.
  // A13 (item 62, Michael: "the 5"): this line now has 12 moons, spread over 165 deg of its path (half the sky) with uneven gaps (5-26 deg),
  // smaller (0.22-0.34 deg, A8 0.5-0.65), 20 times slower (0.05 deg/s, A8 1), starting spread across the sky; each emerges (fades in over 2 s) in turn, 3 s apart.
  // A16 (item 68): spread out (gaps x2.5) and much smaller (1/3 the size).
  const FXL = { n: 12, sizes: [0.10, 0.08, 0.11, 0.09, 0.07, 0.11, 0.09, 0.08, 0.11, 0.08, 0.10, 0.08], speed: 0.05, start: 172, I: 3.0, A: dirAA(330, 0), C: dirAA(240, 50),
    at: [0, 18, 82, 102, 115, 180, 200, 252, 268, 332, 380, 412], order: [3, 8, 0, 10, 5, 1, 11, 6, 2, 9, 4, 7],
    period: [3.1, 4.3, 2.6, 5.2, 3.7, 4.8, 2.9, 3.4, 5.0, 2.7, 4.1, 3.9], phase: [0.0, 1.9, 4.1, 2.7, 5.3, 0.8, 3.3, 1.2, 4.6, 2.2, 5.8, 0.4] };
  const fxl = []; for (let i = 0; i < FXL.n; i++) { const m = new THREE.Mesh(quad, fx7Mat(i * 5.17 + 40.2)); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; scene.add(m); fxl.push(m); }

  // Show effects that belong to the SKY (they turn with the daily motion like the stars): each is placed at a dome direction when it
  // starts, which is turned back into the star frame (J2000) and kept there.
  const toSky = (w) => w.clone().applyMatrix3(new THREE.Matrix3().copy(starU.uRot.value).transpose()).normalize();
  const fromSky = (e) => e.clone().applyMatrix3(starU.uRot.value).normalize();
  const noiseGL = `float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }`;
  const skyVS = 'varying vec2 vU; varying float vY; void main(){ vU = uv*2.-1.; vY = (modelMatrix*vec4(position,1.)).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }';

  // A8 (item 37): a moon that looks like ours, half its size (0.26 deg across; ours 0.52), FULL (no phase: a choice). Its face is drawn
  // (made up, not a map of our Moon): grey highland with darker "seas" and small bright craters. In the sky from the start, at azimuth
  // 268, altitude 40 (in front of the seat, above the projector), and then it turns with the stars. Button Second moon / key B fades it out and in.
  const M2 = { diam: 0.26, I: 0.6, az: 268, alt: 40 };
  const m2U = { uI: { value: 0 } };
  const moon2 = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: m2U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: skyVS,
    fragmentShader: `uniform float uI; varying vec2 vU; varying float vY;
      ${noiseGL}
      void main(){
        if (vY < 0. || uI <= 0.) discard;
        vec2 d = vU*3.; float r = length(d); vec3 c = vec3(0.);      // the quad is 3 moon radii each way
        if (r < 1.) { vec3 n = vec3(d, sqrt(1. - r*r));
          float sea = smoothstep(0.44, 0.64, 0.6*vn(n*2.3 + 3.1) + 0.3*vn(n*5.1 + 7.7) + 0.1*vn(n*11. + 2.2));
          float cr = smoothstep(0.80, 0.93, vn(n*22. + 1.3));
          c = vec3(0.93, 0.91, 0.86)*(1. - 0.5*sea + 0.25*cr)*(0.88 + 0.12*n.z); }
        c *= smoothstep(1., 0.96, r);
        c += vec3(0.85, 0.87, 0.95)*0.05*exp(-max(r - 1., 0.)*3.)*step(1., r);
        gl_FragColor = vec4(c*uI, 1.);
#include <colorspace_fragment>
      }` }));
  moon2.frustumCulled = false; moon2.visible = false; moon2.renderOrder = 6; scene.add(moon2);

  // ---------------------------------------------------------------- A20 (items 75-79): more of the alien sky. Show effects, not the Zeiss.
  // Every size, place, speed and brightness below is a choice (Michael gave none). Sky-fixed ones (planets, belt, fragments) turn with the
  // stars, like the second moon; the satellites (row and rosette) move on their own paths fixed to the dome, like the two lines of moons.
  // The alien planets' plane: the great circle through two dome directions taken at the first frame (in the seat's western sky), kept in the star frame.
  const ECL = { p1: [245, 28], p2: [300, 20] };
  let eclU = null, eclV = null;
  const eclDir = (deg) => eclU.clone().multiplyScalar(Math.cos(deg * D2R)).addScaledVector(eclV, Math.sin(deg * D2R));
  function makeEcl() { eclU = toSky(dirAA(...ECL.p1)); eclV = toSky(dirAA(...ECL.p2)); eclV.addScaledVector(eclU, -eclV.dot(eclU)).normalize(); }
  // Item 75: three planets, like Mars (red), Jupiter (large and bright, with a glow) and Saturn (rings), drawn by the A5 planet shader.
  // Far bigger than our planets look from Earth (a liberty, so the colour, the bands and the rings are seen from a seat): Mars-like 0.30 deg,
  // Jupiter-like 0.70 deg, Saturn-like globe 0.50 deg (rings 1.1 deg); our Moon is 0.52 deg. Spread along their plane, so they rise and set at different times.
  const SAT_LON = 150;   // A20 item 82: the ringed planet moved from 0 (up in the west at the start) to another part of the sky, below the horizon at the start; dimmer (1.6 -> 0.7)
  const PL3 = [
    { name: 'red', type: 2, col: 0xf07040, flat: 0.006, diam: 0.30, lon: 205, I: 1.3, td: [1.0, 0.55, 0.42], halo: 0.0, pole: [0.2, 0.95, 0.25] },
    { name: 'giant', type: 3, col: 0xf6e2c0, flat: 0.065, diam: 0.70, lon: 62, I: 2.6, halo: 0.55, pole: [0.15, 0.98, 0.12] },
    { name: 'ringed', type: 4, col: 0xead39a, flat: 0.098, diam: 0.50, lon: SAT_LON, I: 0.7, halo: 0.0, pole: [0.35, 0.85, 0.40] } ];
  const pl3 = PL3.map(p => { const m = new THREE.Mesh(quad, planetMat('mars', p)); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; scene.add(m);
    m.material.uniforms.uPole.value.set(...p.pole).normalize(); m.material.uniforms.uSun.value.set(0.25, 0.1, 0.96).normalize(); m.material.uniforms.uHalo.value = p.halo; return m; });
  // Items 76-77: satellites as small bright points of fixed size on screen (3.5 px, times the pixel ratio), positions written every frame.
  const satPtsMat = () => new THREE.ShaderMaterial({ uniforms: { uI: { value: 1 }, uPs: { value: 3 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float aI; uniform float uPs; varying float vA; void main(){ vA = position.y < 0. ? 0. : aI; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize = uPs; }',
    fragmentShader: `uniform float uI; varying float vA; void main(){ if (vA <= 0.) discard; vec2 p = gl_PointCoord*2.-1.; float r2 = dot(p,p); if (r2 > 1.) discard;
      gl_FragColor = vec4(vec3(0.95, 0.97, 1.0)*uI*vA*exp(-r2*3.), 1.);
#include <colorspace_fragment>
    }` });
  const satPts = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aI', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    const p = new THREE.Points(g, satPtsMat()); p.frustumCulled = false; p.visible = false; p.renderOrder = 7; scene.add(p); return p; };
  // Item 76: the old war and surveillance system: a row of 9 very small, bright satellites, 1.2 deg apart, fast (3 deg a second, about a minute
  // to cross the sky), one pass every 90 s on a different path each time (four paths in turn), nothing between passes.
  const FAST = { n: 9, gap: 4.0, speed: 3.0, every: 120, I: 2,   // A20 item 81: much dimmer (7 -> 2), much further apart (1.2 -> 4 deg); a pass every 120 s (was 90) so a gap still follows the longer row
    paths: [[190, 280, 40], [10, 280, 25], [100, 190, 70], [350, 260, 55]].map(([a0, a1, h]) => ({ A: dirAA(a0, 0), C: dirAA(a1, h) })) };
  const fastP = satPts(FAST.n);
  // Item 77: a rosette: two sets of 24 satellites on the same 8-petal rose (r = 11 deg x cos 4 theta) round a point at azimuth 305,
  // altitude 30; one set goes round one way, the other the opposite way, half a petal apart, so they weave through each other.
  const ROS = { n: 24, rho: 11, k: 4, w: 0.25, C: dirAA(305, 30), I: 4 };   // A20 item 83: much slower (1.5 -> 0.25 deg a second); each satellite's brightness waxes and wanes, 0.15-1, over 100-170 s (below)
  ROS.e1 = new V3(0, 1, 0).cross(ROS.C).negate().normalize(); ROS.e2 = new V3().crossVectors(ROS.e1, ROS.C).negate().normalize();
  if (ROS.e2.y < 0) ROS.e2.negate();
  const rosP = satPts(ROS.n * 2);
  // Item 78: an asteroid belt: 14,000 faint points (magnitude 4.8-7.2) in a band (about 2.5 deg wide) along the planets' plane, a little warmer than the stars.
  // Built at the first frame (it needs the plane), drawn by the star shader so it turns with the sky and hides behind the projector.
  const beltU = Object.assign({}, starU, { uLamp: { value: 1 }, uK: { value: 40 }, uBlur: { value: 0 }, uCol: { value: new THREE.Color(0.92, 0.84, 0.72) } });
  let belt = null;
  function makeBelt() {
    const N = 14000, pos = new Float32Array(N * 3), mag = new Float32Array(N); let sd = 777; const r = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648;
    const nrm = new V3().crossVectors(eclU, eclV).normalize();
    for (let i = 0; i < N; i++) { const lon = r() * 360, g = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r()) * 1.25 * D2R;
      const v = eclDir(lon).multiplyScalar(Math.cos(g)).addScaledVector(nrm, Math.sin(g)).normalize(); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; mag[i] = 4.8 + 2.4 * Math.sqrt(r()); }
    belt = starPoints(pos, mag, beltU); belt.renderOrder = 5;
  }
  // Item 79: the fragments of a moon that no longer exists: 9 broken, irregular pieces of different sizes (0.12-0.8 deg) strung along an
  // arc of about 16 deg at azimuth 250, altitude 33 at the start, lit from one side; they turn with the stars.
  const FRAG = { az: 250, alt: 33, I: 0.75,
    bits: [[-7.4, 0.7, 0.22], [-4.8, -0.5, 0.45], [-2.6, 0.6, 0.15], [0, 0, 0.80], [2.0, -0.8, 0.30], [3.8, 0.4, 0.40], [5.4, -0.3, 0.12], [6.7, 0.9, 0.25], [8.1, -0.6, 0.18]] };
  const fragMat = (seed) => new THREE.ShaderMaterial({ uniforms: { uI: { value: 0 }, uSeed: { value: seed } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: skyVS,
    fragmentShader: `uniform float uI, uSeed; varying vec2 vU; varying float vY;
      ${noiseGL}
      void main(){
        if (vY < 0. || uI <= 0.) discard;
        vec2 d = vU*1.6; float a = atan(d.y, d.x), r = length(d);
        float edge = 0.62 + 0.30*vn(vec3(cos(a)*1.3, sin(a)*1.3, uSeed)) + 0.12*vn(vec3(cos(a)*4., sin(a)*4., uSeed + 7.)) - 0.18*step(0.55, fract(a*0.477 + uSeed));   // a jagged outline with flat broken faces
        if (r > edge) discard;
        float q = r/edge; vec3 n = normalize(vec3(d/edge, sqrt(max(0.05, 1. - q*q))) + 0.35*vec3(vn(vec3(d*6., uSeed)) - 0.5, vn(vec3(d*6. + 3., uSeed)) - 0.5, 0.));
        float lit = max(0., dot(n, normalize(vec3(0.75, 0.35, 0.55)))), tone = 0.75 + 0.5*vn(vec3(d*9., uSeed + 2.));
        vec3 c = vec3(0.86, 0.82, 0.76)*tone*(0.04 + lit)*smoothstep(edge, edge - 0.04, r);
        gl_FragColor = vec4(c*uI, 1.);
#include <colorspace_fragment>
      }` });
  const frags = FRAG.bits.map((b, i) => { const m = new THREE.Mesh(quad, fragMat(i * 3.7 + 1.1)); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; scene.add(m); return m; });
  let fragSky = null;
  const tmpN = new V3();
  function updateA20(F, on, ex) {
    if (!eclU) { makeEcl(); makeBelt(); const c = dirAA(FRAG.az, FRAG.alt), e1 = new V3(0, 1, 0).cross(c).negate().normalize(), e2 = new V3().crossVectors(e1, c).negate().normalize(); if (e2.y < 0) e2.negate();
      fragSky = FRAG.bits.map(([x, y]) => toSky(c.clone().addScaledVector(e1, x * D2R).addScaledVector(e2, y * D2R))); }
    const P = A.P, S = A.S;
    // 75: planets
    PL3.forEach((p, i) => { const m = pl3[i]; const w = fromSky(eclDir(p.lon)); m.visible = on && F.pl3 && w.y > 0.005; if (!m.visible) return;
      const h = w.multiplyScalar(R * 0.990); m.position.copy(h); m.lookAt(0, 0, 0);
      const mpp = camera.position.distanceTo(h) / starU.uPix.value, rpx = R * 0.990 * (p.diam / 2) * D2R / mpp, Q = Math.max(3.2, rpx * (p.type === 4 ? 2.35 : 1.15) * (p.halo > 0 ? 4 : 1));
      const U = m.material.uniforms; m.scale.setScalar(2 * Q * mpp); U.uQ.value = Q; U.uRpx.value = rpx; U.uI.value = p.I * ex; });
    // 76: the fast row
    { const a = fastP.geometry.attributes, ft = Math.max(0, F.fastT), t = F.fastT < 0 ? -1 : ft % FAST.every, path = FAST.paths[Math.floor(ft / FAST.every) % FAST.paths.length];   // item 81: fastT < 0 = the first pass has not started yet
      fastP.visible = on && F.fast; fastP.material.uniforms.uI.value = FAST.I * ex; fastP.material.uniforms.uPs.value = rosP.material.uniforms.uPs.value = 3.5 * renderer.getPixelRatio();
      for (let i = 0; i < FAST.n; i++) { const th = (t * FAST.speed - i * FAST.gap) * D2R, vis = t >= 0 && th > 0 && th < Math.PI;
        tmpN.copy(path.A).multiplyScalar(Math.cos(th)).addScaledVector(path.C, Math.sin(th)).multiplyScalar(R * 0.989); a.position.setXYZ(i, tmpN.x, tmpN.y, tmpN.z); a.aI.setX(i, vis ? 1 : 0); }
      a.position.needsUpdate = a.aI.needsUpdate = true; }
    // 77: the rosette
    { const a = rosP.geometry.attributes; rosP.visible = on && F.ros; rosP.material.uniforms.uI.value = ROS.I * ex;
      for (let s = 0; s < 2; s++) for (let i = 0; i < ROS.n; i++) {
        const th = (s ? -1 : 1) * F.rosT * ROS.w * D2R + i * 2 * Math.PI / ROS.n + s * Math.PI / (2 * ROS.k), r = ROS.rho * Math.cos(ROS.k * th) * D2R;
        tmpN.copy(ROS.C).multiplyScalar(Math.cos(r)).addScaledVector(ROS.e1, Math.sin(r) * Math.cos(th)).addScaledVector(ROS.e2, Math.sin(r) * Math.sin(th)).multiplyScalar(R * 0.989);
        const j = s * ROS.n + i; a.position.setXYZ(j, tmpN.x, tmpN.y, tmpN.z); const per = 100 + 70 * ((j * 0.618) % 1); a.aI.setX(j, 0.15 + 0.85 * (0.5 - 0.5 * Math.cos(2 * Math.PI * F.rosT / per + j * 2.4))); }   // item 83: slow wax and wane
      a.position.needsUpdate = a.aI.needsUpdate = true; }
    // 78: the belt
    belt.visible = on && F.belt && S.alien; beltU.uLamp.value = P.stars; beltU.uExp.value = ex;
    // 79: the fragments
    frags.forEach((m, i) => { const w = fromSky(fragSky[i]); m.visible = on && F.frag && w.y > 0; if (!m.visible) return;
      m.position.copy(w).multiplyScalar(R * 0.990); m.lookAt(0, 0, 0); m.scale.setScalar(R * 0.990 * FRAG.bits[i][2] * D2R * 1.6); m.material.uniforms.uI.value = FRAG.I * ex; });
  }

  // A19 (items 71, 74): the nebulae (A10-A16) and the War in Space spot with its forest outline (A9-A11) are removed.
  const smooth01 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

  function updateFx(ex) {
    const F = A.S.fx, on = !F.hide;   // A19: the alien world is the only mode
    for (let i = 0; i < FX7.n; i++) {
      const m = fx7[i], th = (F.sevenT * FX7.speed - FX7.at[i]) * D2R, q = FX7.off[i] * D2R;   // A7: irregular places
      m.visible = on && F.sevenT >= 0 && th > -0.02 && th < Math.PI + 0.02;
      if (!m.visible) continue;
      m.position.copy(FX7.A).multiplyScalar(Math.cos(th)).addScaledVector(FX7.C, Math.sin(th)).multiplyScalar(Math.cos(q)).addScaledVector(FX7.N, Math.sin(q)).multiplyScalar(R * 0.992); m.lookAt(0, 0, 0);
      m.scale.setScalar(R * 0.992 * FX7.sizes[i] * D2R * 4); m.material.uniforms.uI.value = FX7.I * ex * smooth01(((F.age7 ?? F.satAge) - FX7.order[i] * 3) / 2);   // A13: emerging; A14: own clock when switched on by hand
    }
    for (let i = 0; i < FXL.n; i++) {   // A8 (item 43): the second line, spinning
      const m = fxl[i], th = (FXL.start + F.lineT * FXL.speed - FXL.at[i]) * D2R;
      m.visible = on && F.lineT >= 0 && th > -0.03 && th < Math.PI + 0.03;
      if (!m.visible) continue;
      m.position.copy(FXL.A).multiplyScalar(Math.cos(th)).addScaledVector(FXL.C, Math.sin(th)).multiplyScalar(R * 0.991); m.lookAt(0, 0, 0);
      m.scale.setScalar(R * 0.991 * FXL.sizes[i] * D2R * 4);
      m.material.uniforms.uI.value = FXL.I * ex * smooth01(((F.ageL ?? F.satAge) - FXL.order[i] * 3) / 2) * (0.2 + 0.8 * (0.5 + 0.5 * Math.cos(2 * Math.PI * F.lineT / FXL.period[i] + FXL.phase[i])));
    }
    // A8: the second moon, kept in the star frame
    if (F.moon2Sky == null) F.moon2Sky = toSky(dirAA(M2.az, M2.alt)).toArray();
    const place = (m, arr, diam, k) => { m.position.copy(fromSky(new V3().fromArray(arr))).multiplyScalar(R * 0.990); m.lookAt(0, 0, 0); m.scale.setScalar(R * 0.990 * diam * D2R * k); };
    moon2.visible = on && F.moon2 > 0.001; if (moon2.visible) { place(moon2, F.moon2Sky, M2.diam, 3); m2U.uI.value = M2.I * F.moon2 * ex; }
    updateA20(F, on, ex);   // A20 (items 75-79)
  }

  // ---------------------------------------------------------------- views and camera control
  const VIEWS = {
    seat: { pos: [7.4, LAY.FLOOR + 1.15, 1.2], look: [-8, 1.6, -2.5], fov: 66 },
    sky: { pos: [0.9, LAY.FLOOR + 1.15, 6.3], look: [0, 9, -6], fov: 80 },
    projector: { pos: [2.4, -0.2, 2.6], look: [0, 0, 0], fov: 55 },
    console: { pos: [0, LAY.FLOOR + 1.6, R - 1.0], look: [0, 0.4, 0], fov: 62 },
    wide: { pos: [7.2, LAY.FLOOR + 1.6, 6.8], look: [0, 1.5, 0], fov: 74 },
    top: { pos: [0, R - 0.45, 0.6], look: [0, LAY.FLOOR, -0.4], fov: 92 },     // A3: just under the top of the dome, looking down on the projector, seats, desk and aisles
  };
  const VIEW_NAMES = Object.keys(VIEWS);
  const cam = { pos: new V3(), yaw: 0, pitch: 0, fov: 60 };
  let viewName = 'seat';
  function setView(n) {
    const v = VIEWS[n]; if (!v) return; viewName = n; cam.pos.set(...v.pos); cam.fov = v.fov;
    const d = new V3(...v.look).sub(cam.pos).normalize(); cam.yaw = Math.atan2(d.x, -d.z); cam.pitch = Math.asin(d.y);
  }
  setView('seat');   // B5 (item 104): back to the Seat camera at start (B4 item 103 had Sky)
  function applyCam() {
    camera.position.copy(cam.pos); camera.fov = cam.fov; camera.updateProjectionMatrix();
    const d = new V3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), -Math.cos(cam.yaw) * Math.cos(cam.pitch));
    camera.lookAt(cam.pos.clone().add(d));
  }
  const orbit = (dx, dy) => { cam.yaw -= dx * 0.004 * cam.fov / 60; cam.pitch = Math.max(-1.45, Math.min(1.5, cam.pitch + dy * 0.004 * cam.fov / 60)); viewName = ''; };
  const lookAtDir = (x, y, z) => { cam.pos.set(0, 0, 0); cam.fov = 20; cam.yaw = Math.atan2(x, -z); cam.pitch = Math.asin(y); viewName = ''; };   // for the check (eye at the dome centre)
  const pan = (dx, dy) => {
    const right = new V3(Math.cos(cam.yaw), 0, Math.sin(cam.yaw)), fwd = new V3(Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    cam.pos.addScaledVector(right, -dx * 0.01).addScaledVector(fwd, dy * 0.01);
    const r = Math.hypot(cam.pos.x, cam.pos.z); if (r > R - 0.6) { cam.pos.x *= (R - 0.6) / r; cam.pos.z *= (R - 0.6) / r; } viewName = '';
  };
  const zoom = (f) => { cam.fov = Math.max(0.2, Math.min(110, cam.fov * f)); };   // A5: down to a 0.2 deg field, to see the true-size planets

  // ---------------------------------------------------------------- per-frame
  const tmpM = new THREE.Matrix4(), tmpV = new V3(), tmpQ = new THREE.Quaternion();
  let PW = 1, PH = 1;
  function resize(w, h, pr) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h; PW = canvas.width; PH = canvas.height; }
  function sizeExact(w, h) { renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; PW = w; PH = h; }

  /** ray from o along d to the dome; null if it leaves below the springline */
  function domeHit(o, d, raw) {
    if (LAY.COMP && !raw) return d.clone().multiplyScalar(R * 0.997);
    const b = o.dot(d), c = o.lengthSq() - (R * 0.997) ** 2, t = -b + Math.sqrt(Math.max(b * b - c, 0)); const h = o.clone().addScaledVector(d, t); return h;
  }
  let bodyState = {}; const bodyAlt = {}, bodyAz = {};   // B6: bodyAz for the compass
  function update() {
    const S = A.S, P = A.P;
    const skyDt = Math.max(0, Math.min(0.5, (S.metT || 0) - skyLastT)); skyLastT = S.metT || 0;   // B5: show-time step for the aurora fade
    latG.rotation.x = (S.lat - 90) * D2R;
    dailyG.rotation.y = -S.lst * D2R;
    precG.rotation.z = A.psiDeg() * D2R;
    // annual motion: point every cage projector at its body
    const B = A.bodies(S.days); bodyState = B;
    for (const k of A.BODIES) { annual[k].arm.rotation.z = B[k].lon * D2R; annual[k].tilt.rotation.y = -B[k].lat * D2R; }
    scene.updateMatrixWorld(true);
    // star frame to world
    starU.uRot.value.setFromMatrix4(starFrame.matrixWorld);
    globes[0].getWorldPosition(starU.uGN.value); globes[1].getWorldPosition(starU.uGS.value);
    const ex = Math.pow(2, (P.exposure - 0.5) * 4);   // A19: War in Space removed
    stars.visible = !S.alien; alienStars.visible = S.alien;   // A10 (item 51): twinkle removed
    starU.uLamp.value = P.stars; starU.uExp.value = ex; starU.uBlur.value = 0; starBlurPx = P.starblur * STAR_BLUR_PX;   /* A18: the Star blur knob drives the real image blur below (all modes) */   /* A15 (item 67): the Star blur knob, alien-night stars only */ const mwPh = mwPhoto && !S.alien;   /* B1 (item 88): the NASA photographic Milky Way is Earth's; the alien world keeps the procedural glow */ mwU.uLamp.value = mwPh ? 0 : P.milky * 0.8 / 3;   /* A7 (item 32): the Milky Way points at one third too */ mwU.uExp.value = ex; mwGlowU.uI.value = P.milky * MW_GLOW * ex; mwGlowU.uPhoto.value = mwPh ? P.milky * MW_PHOTO * ex : 0;   // A5: the photograph replaces the procedural glow and points
    starU.uPix.value = PH / (2 * Math.tan(camera.fov * D2R / 2));
    // shutters, lens glow, beams
    const beamI = P.stars * P.smoke * ex;
    beamU.uI.value = beamI;
    for (const p of ports) {
      p.holder.getWorldQuaternion(tmpQ); tmpV.set(0, 1, 0).applyQuaternion(tmpQ);
      const open = tmpV.y > -0.12;                  // gravity shutter: closes when the projector points well below the horizon (threshold: guess)
      p.flap.visible = !open; p.beam.visible = open && beamI > 0.002;
      p.lens.material.emissiveIntensity = open ? P.stars * 0.35 * ex : 0; p.lg.material.opacity = open ? P.stars * 0.3 * ex : 0;
    }
    // sun, moon, planets
    const sunHit = new V3();
    for (const k of A.BODIES) {
      const a = annual[k], m = bodyMesh[k]; const o = new V3(); a.tilt.getWorldPosition(o);
      a.tilt.getWorldQuaternion(tmpQ); const d = new V3(1, 0, 0).applyQuaternion(tmpQ);
      const h = domeHit(o, d), lamp = k === 'sun' ? P.sun : k === 'moon' ? (S.mode === 'alien' ? 0 : P.moon) : P.planets;   // A9 (item 45): the alien world has its own moon, not ours
      bodyAlt[k] = Math.asin(h.y / h.length()) * 180 / Math.PI;   // B2 (item 98): for the Moon's status line
      bodyAz[k] = A.wrap360(Math.atan2(h.x, -h.z) * 180 / Math.PI);   // B6 (item 110)
      const vis = h.y > 0.02 && lamp > 0;
      m.visible = vis; a.lens.material.emissiveIntensity = lamp * 1.5 * ex;
      if (k === 'sun') sunHit.copy(h);
      if (!vis) continue;
      m.position.copy(h); m.lookAt(0, 0, 0);
      const dist = h.length();
      if (k === 'sun') { m.scale.setScalar(dist * 0.53 * D2R * 6); m.material.uniforms.uI.value = lamp * 2.0 * ex; }
      else if (k === 'moon') {
        m.scale.setScalar(dist * 0.52 * D2R * MOON_X * 1.8); m.material.uniforms.uI.value = lamp * 1.1 * ex;   // B6 (item 109): MOON_X times true size, x1.8 for the glow
        // phase: direction to the sun in the disc's plane, and the elongation
        const inv = m.matrixWorld.clone().invert(); m.updateMatrixWorld(); inv.copy(m.matrixWorld).invert();
        const sl = sunHit.clone().applyMatrix4(inv); const u = new THREE.Vector2(sl.x, sl.y).normalize(), el = B.moon.elong * D2R;
        m.material.uniforms.uSun.value.set(u.x * Math.sin(el), u.y * Math.sin(el), -Math.cos(el));
      } else {   // A5: true size (see planetMat)
        const f = Math.pow(10, -0.4 * (A.BODY_MAG[k] - 1)), U = m.material.uniforms, b = B[k];
        const mpp = camera.position.distanceTo(h) / starU.uPix.value;                 // metres of dome per pixel at this planet
        const rpx = dist * (b.diam / 2 / 3600 * D2R) / mpp, Q = Math.max(3.2, rpx * (k === 'saturn' ? 2.35 : 1.15));
        m.scale.setScalar(2 * Q * mpp); U.uQ.value = Q; U.uRpx.value = rpx; U.uI.value = lamp * 0.9 * Math.sqrt(f) * ex;
        m.updateMatrixWorld(); const inv = m.matrixWorld.clone().invert(), sl = sunHit.clone().applyMatrix4(inv), u = new THREE.Vector2(sl.x, sl.y).normalize(), ph = b.phase * D2R;
        U.uSun.value.set(u.x * Math.sin(ph), u.y * Math.sin(ph), Math.cos(ph));
        const pw = poleJ[k].clone().applyMatrix3(starU.uRot.value), q = new THREE.Quaternion(); m.getWorldQuaternion(q); U.uPole.value.copy(pw.applyQuaternion(q.invert()));
      }
    }
    // coordinate circles
    meridian.material.uniforms.uI.value = S.coords.meridian ? P.coords * ex : 0;
    equator.material.uniforms.uI.value = S.coords.equator ? P.coords * ex : 0;
    ecliptic.material.uniforms.uI.value = S.coords.ecliptic ? P.coords * ex : 0;
    updateLabels(); updateConst(ex); updateMeteors(ex);   // B2 (items 90, 96-97)
    const nkFlash = updateSkyEvents(ex, skyDt);   // B5 (items 106, 108)
    { const t = P.text * A.S.textFade * ex * 0.6; textU.uI.value = t; textU.uN.value = A.S.textN; for (const m of textMeshes) m.visible = t > 0.001; }   // A4; A5 typed, dimmer
    updateFx(ex);   // A5
    // room lighting
    renderer.toneMappingExposure = ex;
    hemi.intensity = P.house * 3.0 + P.cove * 0.35 + nkFlash;   // B5: + the burst's flash
    amb.intensity = 0.012 + P.stars * 0.02 + P.milky * 0.004;
    backU.uI.value = P.back * 0.55;   // A6: back lights seen through the perforated dome (transmission and level: my choice)
    hemi.intensity += P.back * 0.25;  // and a little of their light spills into the theatre through the dome
    coveU.uLevel.value = P.cove * 1.1; coveU.uStar.value = P.stars; coveU.uHouse.value = P.house;
    aisleLampMat.color.setRGB(1.0 * P.aisle, 0.69 * P.aisle, 0.38 * P.aisle); for (const g of aisleGlows) g.material.opacity = P.aisle * 0.7;
    for (const e of exits) { e.pl.intensity = P.exit * 1.4; e.g1.material.opacity = P.exit * 0.55; e.g2.material.opacity = P.exit * (0.05 + 0.18 * P.smoke); e.box.material[4].color.setScalar(P.exit); }
  }
  // A18 (item 71): a real Gaussian blur of the star image. The stars (Earth or alien plates) are drawn alone into their own image,
  // hidden behind the projector and other solid things exactly as before (a depth pass of the opaque objects first), then that image is
  // convolved with a 2-D Gaussian of sigma = knob x 3 px (screen pixels), done as two 1-D passes (across, then down; the Gaussian is
  // separable, so this is exact), weights exp(-x^2 / 2 sigma^2) out to 3 sigma, normalised to 1 so no light is lost or added, in linear
  // light, half-float so bright cores are not clipped before blurring. The result is added onto the rest of the frame. At 0 nothing changes.
  let starBlurPx = 0, blurRT = null;
  const blurCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), blurScene = new THREE.Scene();
  const blurU = { uTex: { value: null }, uDir: { value: new THREE.Vector2() }, uSig: { value: 1 } };
  const blurVS = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const blurFS = (out) => `uniform sampler2D uTex; uniform vec2 uDir; uniform float uSig; varying vec2 vU;
    void main(){ vec3 s = vec3(0.); float wsum = 0.; int n = int(ceil(3.*uSig));
      for (int i = -40; i <= 40; i++) { if (i < -n || i > n) continue; float x = float(i), w = exp(-x*x/(2.*uSig*uSig));
        s += w*texture2D(uTex, vU + uDir*x).rgb; wsum += w; }
      gl_FragColor = vec4(s/wsum, 1.);
${out ? '#include <colorspace_fragment>' : ''}
    }`;
  const blurMatH = new THREE.ShaderMaterial({ uniforms: blurU, vertexShader: blurVS, fragmentShader: blurFS(false), depthTest: false, depthWrite: false });
  const blurMatV = new THREE.ShaderMaterial({ uniforms: blurU, vertexShader: blurVS, fragmentShader: blurFS(true), depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending });
  const blurQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMatH); blurQuad.frustumCulled = false; blurScene.add(blurQuad);
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
  function renderBlurred() {
    const W = renderer.domElement.width, H = renderer.domElement.height;
    if (!blurRT || blurRT[0].width !== W || blurRT[0].height !== H) {
      if (blurRT) blurRT.forEach(rt => rt.dispose());
      blurRT = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: true }));
    }
    const live = [stars, alienStars].filter(p => p.visible);
    // 1. everything but the stars, to the screen
    live.forEach(p => p.visible = false); renderer.setRenderTarget(null); renderer.render(scene, camera);
    // 2. the stars alone, behind the solid things, into blurRT[0]
    const hidden = []; scene.traverse(o => { if (o.visible && (o.isMesh || o.isPoints || o.isLine || o.isSprite) && (o.material.transparent || o.isPoints || o.isLine || o.isSprite)) { o.visible = false; hidden.push(o); } });
    renderer.setRenderTarget(blurRT[0]); renderer.setClearColor(0x000000, 0); renderer.clear();
    const bg = scene.background; scene.background = null; scene.overrideMaterial = depthOnly; renderer.render(scene, camera); scene.overrideMaterial = null;
    hidden.forEach(o => o.visible = true);
    const solid = []; scene.traverse(o => { if (o.visible && (o.isMesh || o.isPoints || o.isLine || o.isSprite) && !live.includes(o)) { o.visible = false; solid.push(o); } });
    live.forEach(p => p.visible = true);
    const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(scene, camera); renderer.autoClear = ac;
    solid.forEach(o => o.visible = true); scene.background = bg;
    // 3. blur across into blurRT[1], then down and add onto the screen
    const sig = starBlurPx * renderer.getPixelRatio(); blurU.uSig.value = sig;
    blurQuad.material = blurMatH; blurU.uTex.value = blurRT[0].texture; blurU.uDir.value.set(1 / W, 0);
    renderer.setRenderTarget(blurRT[1]); renderer.clear(); renderer.render(blurScene, blurCam);
    blurQuad.material = blurMatV; blurU.uTex.value = blurRT[1].texture; blurU.uDir.value.set(0, 1 / H);
    renderer.setRenderTarget(null); renderer.autoClear = false; renderer.render(blurScene, blurCam); renderer.autoClear = ac;
  }
  function render() { applyCam(); update(); if (starBlurPx > 0.05 && (stars.visible || alienStars.visible)) renderBlurred(); else renderer.render(scene, camera); }   // A18: Star blur

  // ---------------------------------------------------------------- checks (used by the verification and the info line)
  /** where the projector puts a catalogue star (by HR number), and where it should be */
  function projectStar(hr) {
    const i = ST.hr.indexOf(hr); if (i < 0) return null;
    const p = new V3(ST.d[i * 5], ST.d[i * 5 + 1], ST.d[i * 5 + 2]);
    const d = p.clone().applyMatrix3(starU.uRot.value).normalize();
    const north = p.dot(eclPole) >= 0, o = (north ? starU.uGN.value : starU.uGS.value).clone();
    const h = domeHit(o, d), hRaw = domeHit(o, d, true);
    const aa = (v) => ({ alt: Math.asin(v.y / v.length()) / D2R, az: A.wrap360(Math.atan2(v.x, -v.z) / D2R) });
    const ra = Math.atan2(p.y, p.x) / D2R, dec = Math.asin(p.z) / D2R;
    return { hr, name: (ST.named[hr] || {}).name, globe: north ? 'north' : 'south', axis: aa(d), onDome: aa(h), onDomeRaw: aa(hRaw), visible: h.y >= 0, want: A.altAz(A.wrap360(ra), dec) };
  }
  const angDist = (a, b) => Math.acos(Math.max(-1, Math.min(1, Math.sin(a.alt * D2R) * Math.sin(b.alt * D2R) + Math.cos(a.alt * D2R) * Math.cos(b.alt * D2R) * Math.cos((a.az - b.az) * D2R)))) / D2R;
  function polarAxis() { const v = new V3(0, 1, 0).applyQuaternion(latG.getWorldQuaternion(new THREE.Quaternion())); return { alt: Math.asin(v.y) / D2R, az: A.wrap360(Math.atan2(v.x, -v.z) / D2R) }; }

  const tiltUp = (d) => { cam.pitch = Math.min(1.2, cam.pitch + d); };   // A11: the slow tilt up in the spot
  return { tiltUp, renderer, scene, camera, LAY, VIEW_NAMES, get viewName() { return viewName; }, get camDir() { return { az: A.wrap360(cam.yaw / D2R), alt: cam.pitch / D2R }; },   /* B6 (item 110) */ setView, lookAtDir, orbit, pan, zoom, resize, sizeExact, render, update,
    projectStar, angDist, polarAxis, setText, get bodyState() { return bodyState; }, bodyAlt, bodyAz, pointAt, spawnMeteor, NUKE,   // B5: NUKE (item 108)   // B2: bodyAlt (item 98), pointAt (92), spawnMeteor (97)
    parts: { proj, latG, dailyG, precG, globes, ports, annual, labels } };
}
global.CT83GL = { create };
})(window);
