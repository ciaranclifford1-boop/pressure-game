import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, lerp, smooth, damp, angDiff, terrainH, TKEYS, TSIZE, holdUsed, genTreasures, HEART, atm, fmtD, DOCK, OUTPOST, OUTPOSTS, STATION, TURRETS, SEATS, SEAT_NAME, BOSSES, bloodCost, levelOf, LEVELS, SHOP_ORDER, turretBaseYaw, TURRET_YAW, TURRET_PITCH, SITES, ZH, cliffShift, HAZARDS, MEGA, SEED, setSeed, newSeed, SEAT, LEAK_SLOTS, UPG, UPK, CTYPE, CTYPES, TTYPE, TREASURES, OBJ, CREW_COLORS, ZONES, zoneOf, collide, fmt$, SUBI, WORLD, LANDMARKS, CLAW, HOLO } from './util.js';
import { makeTextures, makeMaterials, buildSub, makeLeak, makePatch, makeDiver, poseDiver, makeCreature, makeTreasure, buildClaw, setClaw, T, M } from './assets.js';
import { buildWorld, U } from './world.js';
import { sonarLv, pingRange, newState, hostStep, pack, hostReset, wipeSave, clawWorld, tpos, saveData, applySave, readLocal, saveState, SAVE, heldType, SEATKEY, turretDir } from './sim.js';
import { initCloud, onUser, signIn, signOut, loadCloud, saveCloud, deleteCloud, CLOUD } from './cloud.js';
import { NET, connect, publish, others, hostWorld, elect } from './net.js';
import { initAudio, SFX, audioUpdate, setVolume } from './audio.js';

const $ = id => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
const bootMsg = m => { const e = $('bootmsg'); if (e) e.textContent = m; };

// ---------------- renderer ----------------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const DPR = Math.min(window.devicePixelRatio || 1, isTouch ? 1.35 : 1.5);
renderer.setPixelRatio(DPR); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x1878a0, .01);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .05, 1500); scene.add(camera);
const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .5;
const hemi = new THREE.HemisphereLight(0x9fe6ff, 0x24353a, 1.2); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xcff4ff, 2); sun.position.set(30, 100, 20); scene.add(sun);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .7, .5, .95); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uVig: { value: 1.3 }, uHurt: { value: 0 }, uUnder: { value: 0 }, uChrom: { value: .006 }, uGrain: { value: .035 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uT,uVig,uHurt,uUnder,uChrom,uGrain; varying vec2 vUv;
    void main(){ vec2 uv=vUv; if(uUnder>0.) uv+=vec2(sin(uv.y*22.+uT*2.2),cos(uv.x*19.+uT*1.8))*.004*uUnder;
      vec2 dc=uv-.5; float r2=dot(dc,dc); vec3 c;
      c.r=texture2D(tDiffuse,uv-dc*uChrom*r2*4.).r; c.g=texture2D(tDiffuse,uv).g; c.b=texture2D(tDiffuse,uv+dc*uChrom*r2*4.).b;
      float l=dot(c,vec3(.299,.587,.114));
      c=mix(c,c*vec3(.9,1.02,1.1),(1.-l)*.45); c=(c-.5)*1.05+.5; c=mix(vec3(l),c,1.12);
      c*=1.-r2*uVig;
      c=mix(c,c*vec3(.5,.95,1.05)+vec3(0.,.05,.08),uUnder*.85);
      c+=vec3(.55,.02,.02)*uHurt*smoothstep(.08,.5,r2);
      float n=fract(sin(dot(uv*(uT+1.),vec2(12.9898,78.233)))*43758.5453); c+=(n-.5)*uGrain;
      gl_FragColor=vec4(clamp(c,0.,1.),1.); }`
});
composer.addPass(grade);

// ---------------- build ----------------
makeTextures(); makeMaterials();
const W = buildWorld(scene);
const SUB = buildSub(); scene.add(SUB.group);
const CLAWM = buildClaw(); scene.add(CLAWM.group);
W.updateChunks(new THREE.Vector3(DOCK.x, 0, DOCK.z), 99);
const I = SUB.interior;

// first-person hands
const hands = new THREE.Group(); camera.add(hands);
{
  const glove = new THREE.MeshStandardMaterial({ color: 0x23292f, roughness: .7, fog: false });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x3d8bff, roughness: .6, fog: false });
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.05, .26, 4, 8), sleeve); arm.rotation.x = Math.PI / 2 - .3; arm.position.set(0, -.02, .12); hands.add(arm);
  const g = new THREE.Mesh(new THREE.SphereGeometry(.06, 10, 8), glove); g.scale.set(1, .8, 1.2); hands.add(g);
  const wr = new THREE.Group(); wr.position.set(0, .02, -.05); wr.rotation.x = -.5;
  { const hd = new THREE.Mesh(new THREE.BoxGeometry(.025, .025, .3), M.pipe); hd.position.set(0, 0, -.12); wr.add(hd); }
  const head = new THREE.Mesh(new THREE.TorusGeometry(.04, .014, 6, 12, Math.PI * 1.5), M.pipe); head.position.set(0, 0, -.28); head.rotation.x = Math.PI / 2; wr.add(head);
  hands.add(wr); hands.position.set(.2, -.2, -.34); hands.userData.wr = wr; hands.userData.sleeve = sleeve;
}

const hoseHand = new THREE.Group(); hands.add(hoseHand); hoseHand.visible = false;
{ const yel = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: .45, metalness: .3, fog: false }), blk = new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: .7, fog: false });
  const n = new THREE.Mesh(new THREE.CylinderGeometry(.03, .06, .4, 10), yel); n.rotation.x = Math.PI / 2; n.position.set(0, .02, -.2); hoseHand.add(n);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .5, 8), blk); tube.rotation.x = 1.1; tube.position.set(0, -.12, .12); hoseHand.add(tube); }
// ---------------- state ----------------
let S = newState();
let playing = false, T0 = 0, tNow = 0;
const P = { x: .4, z: 1.6, yaw: 0, pitch: 0, want: null, view: 'inside', bob: 0, stepT: 0, patch: -1, buy: [0, 0], fire: 0, ping: 0, wp: 0, name: 'Diver', color: CREW_COLORS[0], since: Date.now(), walk: 0, seatLook: 0, seatPitch: 0, orbit: 0, wantT: 0, shop: false, cm: false, grab: 0, ci: [0, 0, 0], ta: [0, 0], tf: false, tfc: 0, breath: 1, ko: 0, hose: false, vac: 0, jy: 0, jv: 0, viewing: false, take: 0, sell: 0, bb: 0, rel: 0, shopMode: 'ship' };
const RS = { x: S.sub[0], y: S.sub[1], z: S.sub[2], yaw: S.sub[3], fl: 0 }; // render-smoothed sub
let pingR = 500, seenMega = new Set(), seenSites = new Set(), discovered = new Set(), lastEv = 0, shake = 0, hurt = 0, flicker = 0, alarmT = 0, revealed = new Set(), pingAnim = -1, pingPos = [0, 0], blipT = -99, zoneShown = -1, chargeT = -99, lastBanner = 0;
const cam = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), init: false };

// ---------------- input ----------------
const K = {};
let mouseHeld = false, mouseLocked = false, dragLook = false, lastMX = 0, lastMY = 0, clickFire = false, ePressed = false, eHeld = false;
const touch = { mx: 0, my: 0, stickId: null, lookId: null, lx: 0, ly: 0, act: false, actEdge: false, fire: false, up: false, dn: false };
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (!K[e.code]) { if (e.code === 'KeyE') ePressed = true; if (e.code === 'KeyF') clickFire = true; if (e.code === 'KeyG') toggleClaw(); if (e.code === 'KeyB') releaseBlood(); if (e.code === 'KeyR' && P.mode === 'pilot') pilotPing(); if (e.code === 'Escape') { if (!closeOverlays()) togglePause(); } if (e.code === 'KeyM' && P.mode === 'nav') openMap(); }
  K[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { K[e.code] = false; });
addEventListener('blur', () => { for (const k in K) K[k] = false; });
canvas.addEventListener('mousedown', e => {
  if (!playing || isTouch) return;
  if (paused) return;
  if (!mouseLocked) { lockMouse(); dragLook = true; lastMX = e.clientX; lastMY = e.clientY; }
  if (e.button === 0) { mouseHeld = true; if (P.mode === 'pilot' || P.mode === 'claw') clickFire = true; if (P.mode === 'gun') P.tfc++; }
});
addEventListener('mouseup', () => { dragLook = false; mouseHeld = false; });
let lockAt = 0, quietUnlock = 0;
function lockMouse() { if (isTouch) return; try { const r = canvas.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(() => { try { const r2 = canvas.requestPointerLock(); if (r2 && r2.catch) r2.catch(() => { }); } catch (e) { } }); } catch (err) { try { canvas.requestPointerLock(); } catch (e) { } } }
document.addEventListener('pointerlockchange', () => {
  const was = mouseLocked; mouseLocked = document.pointerLockElement === canvas; if (mouseLocked) lockAt = performance.now();
  // the browser eats Esc while the mouse is captured, so losing the lock is our cue to pause
  if (was && !mouseLocked && playing && !paused && performance.now() > quietUnlock && !P.shop && $('mapov').hidden && $('winov').hidden) togglePause(true);
});
addEventListener('mousemove', e => {
  if (!playing) return;
  let dx = 0, dy = 0;
  if (paused) return;
  if (mouseLocked) { dx = e.movementX; dy = e.movementY; if (performance.now() - lockAt < 80) return; } else if (dragLook) { dx = e.clientX - lastMX; dy = e.clientY - lastMY; lastMX = e.clientX; lastMY = e.clientY; } else if (!isTouch && !P.shop && $('mapov').hidden && $('winov').hidden && $('netov').hidden) { dx = e.movementX || 0; dy = e.movementY || 0; } else return;
  // browsers occasionally report a huge bogus jump with pointer lock — drop those
  if (Math.abs(dx) > 180 || Math.abs(dy) > 180) return;
  const k = .0022 * PREF.sens; look(dx * k, dy * k * (PREF.inv ? -1 : 1));
});
function look(dx, dy) {
  if (P.mode === 'gun') { P.ta[0] = clamp(P.ta[0] - dx * .85, -TURRET_YAW, TURRET_YAW); P.ta[1] = clamp(P.ta[1] - dy * .85, TURRET_PITCH[0], TURRET_PITCH[1]); return; }
  if (P.ko > 0) return;
  if (P.mode === 'claw' || (P.mode === 'pilot' && P.cm)) { P.orbit -= dx; P.seatPitch = clamp(P.seatPitch - dy, -.7, .9); return; }
  if (P.mode === 'pilot' || P.viewing) { P.orbit -= dx; P.seatPitch = clamp(P.seatPitch - dy, -.6, .5); }
  else if (P.mode === 'walk') { P.yaw -= dx; P.pitch = clamp(P.pitch - dy, -1.45, 1.45); }
}
// touch
if (isTouch) {
  document.body.classList.add('touch'); $('keyhelp').innerHTML = '<span>Left stick: walk / steer</span><span>Drag right side: look</span><span>USE: sit, repair, terminal</span><span>▲▼ rise / dive</span>';
  const stick = $('stick'), knob = $('knob');
  const setKnob = (x, y) => { knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
  stick.addEventListener('touchstart', e => { const t = e.changedTouches[0]; touch.stickId = t.identifier; e.preventDefault(); stickMove(t); }, { passive: false });
  function stickMove(t) { const r = stick.getBoundingClientRect(); let x = (t.clientX - r.left - r.width / 2) / (r.width / 2), y = (t.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } touch.mx = x; touch.my = y; setKnob(x, y); }
  canvas.addEventListener('touchstart', e => { for (const t of e.changedTouches) { if (touch.lookId === null && t.clientX > innerWidth * .35) { touch.lookId = t.identifier; touch.lx = t.clientX; touch.ly = t.clientY; } } e.preventDefault(); }, { passive: false });
  addEventListener('touchmove', e => {
    for (const t of e.changedTouches) {
      if (t.identifier === touch.stickId) stickMove(t);
      else if (t.identifier === touch.lookId) { look((t.clientX - touch.lx) * .006, (t.clientY - touch.ly) * .006); touch.lx = t.clientX; touch.ly = t.clientY; }
    }
    if (playing) e.preventDefault();
  }, { passive: false });
  const endT = e => { for (const t of e.changedTouches) { if (t.identifier === touch.stickId) { touch.stickId = null; touch.mx = touch.my = 0; setKnob(0, 0); } if (t.identifier === touch.lookId) touch.lookId = null; } };
  addEventListener('touchend', endT); addEventListener('touchcancel', endT);
  const hold = (id, key) => { const b = $(id); b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); touch[key] = true; b.classList.add('pressed'); if (key === 'act') touch.actEdge = true; if (key === 'fire') clickFire = true; }, { passive: false }); const up = e => { touch[key] = false; b.classList.remove('pressed'); }; b.addEventListener('touchend', up); b.addEventListener('touchcancel', up); };
  hold('bAct', 'act'); hold('bFire', 'fire'); hold('bUp', 'up'); hold('bDn', 'dn');
  $('bClaw').addEventListener('touchstart', e => { e.preventDefault(); toggleClaw(); }, { passive: false });
  $('bBlood').addEventListener('touchstart', e => { e.preventDefault(); releaseBlood(); }, { passive: false });
  $('bPing').addEventListener('touchstart', e => { e.preventDefault(); pilotPing(); }, { passive: false });
}
function toggleView() { if (P.mode === 'pilot' && !P.cm) { P.view = P.view === 'inside' ? 'chase' : 'inside'; P.orbit = 0; SFX.ui(); } }
function pilotPing() { if (P.mode !== 'pilot') return; P.ping++; SFX.ui(); }
function releaseBlood() { if (P.mode !== 'pilot') return; P.rel++; }
function toggleClaw() { if (P.mode === 'pilot') { if (!P.cm && crewList().length > 1) { toast('With crew aboard, the claw is worked from the claw seat', 'info'); return; } P.cm = !P.cm; P.orbit = P.cm ? Math.PI / 2 : 0; P.seatPitch = P.cm ? .15 : 0; SFX.ui(); if (P.cm) toast('Claw control — move, lower, grab. G to return', 'info'); } }

// ---------------- crew / ids ----------------
const myId = () => NET.room ? NET.me : 'local';
function crewList() {
  const me = { id: myId(), p: myPresence(), me: true };
  const list = [me, ...others().map(o => ({ id: o.peer, p: o.presence.p }))];
  list.sort((a, b) => (a.p.since || 0) - (b.p.since || 0));
  return list.slice(0, 4);
}
function myPresence() {
  const inp = P.mode === 'pilot' ? P.inp : [0, 0, 0];
  return { n: P.name, since: P.since, x: +P.x.toFixed(2), z: +P.z.toFixed(2), yaw: +P.yaw.toFixed(2), want: P.want, in: inp, fire: P.fire, ping: P.ping, wp: P.wp, buy: P.buy, patch: P.patch, walk: +P.walk.toFixed(2), jy: +(P.jy || 0).toFixed(2), cm: P.mode === 'pilot' && P.cm ? 1 : 0, ci: P.ci, grab: P.grab, cap: P.cap ? 1 : 0, ta: [+P.ta[0].toFixed(3), +P.ta[1].toFixed(3)], tf: P.mode === 'gun' && P.tf ? 1 : 0, tfc: P.tfc, vac: P.vac ? 1 : 0, take: P.take, sell: P.sell, bb: P.bb, rel: P.rel };
}
P.inp = [0, 0, 0];

// ---------------- avatars ----------------
const avatars = new Map(); // id -> {m, x,z,yaw}
function avatar(id, name, color) {
  let a = avatars.get(id);
  if (!a || a.name !== name || a.color !== color) { if (a) I.remove(a.m); const m = makeDiver(name, color); I.add(m); a = { m, x: 0, z: 0, yaw: 0, name, color, seen: 0, init: false }; avatars.set(id, a); }
  return a;
}
// ---------------- creatures / leaks / shots ----------------
const cmodels = new Map(); const lmodels = new Map(); const patches = []; const shots = new Map();
const shotGeo = new THREE.SphereGeometry(.45, 10, 8); const shotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 5, 6) });
const sparks = []; for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0x9ff6ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); s.scale.setScalar(8); scene.add(s); sparks.push({ s, t: 0 }); }
function spark(x, y, z, c = 0x9ff6ff, size = 10) { const k = sparks.find(s => s.t <= 0) || sparks[0]; k.s.position.set(x, y, z); k.s.material.color.set(c); k.t = .5; k.size = size; }
const bubbles = (() => {
  const N = 260, p = new Float32Array(N * 3), life = new Float32Array(N), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.PointsMaterial({ size: .35, map: T.glow, color: 0xcff4ff, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); let k = 0;
  return { emit(x, y, z, n) { for (let i = 0; i < n; i++) { k = (k + 1) % N; p[k * 3] = x + (Math.random() - .5); p[k * 3 + 1] = y + (Math.random() - .5); p[k * 3 + 2] = z + (Math.random() - .5); life[k] = 2 + Math.random() * 2; } }, update(dt) { for (let i = 0; i < N; i++) { if (life[i] > 0) { life[i] -= dt; p[i * 3 + 1] += dt * (1.5 + Math.random()); p[i * 3] += (Math.random() - .5) * dt; } else p[i * 3 + 1] = 9999; } g.attributes.position.needsUpdate = true; } };
})();

// ---------------- sonar textures ----------------
const sctx = SUB.sonarCanvas.getContext('2d');
function drawSonar(t) {
  const g = sctx, w = 256, c = 128, R = 120, range = 160;
  g.fillStyle = '#021a0e'; g.fillRect(0, 0, w, w);
  g.strokeStyle = 'rgba(77,255,143,.35)'; g.lineWidth = 2; for (let r = 30; r <= R; r += 30) { g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); }
  g.beginPath(); g.moveTo(c - R, c); g.lineTo(c + R, c); g.moveTo(c, c - R); g.lineTo(c, c + R); g.stroke();
  const a = t * 2.2; const gr = g.createConicGradient ? g.createConicGradient(a - Math.PI / 2, c, c) : null;
  if (gr) { gr.addColorStop(0, 'rgba(77,255,143,.55)'); gr.addColorStop(.12, 'rgba(77,255,143,0)'); gr.addColorStop(1, 'rgba(77,255,143,0)'); g.fillStyle = gr; g.beginPath(); g.arc(c, c, R, 0, 7); g.fill(); }
  const [sx, , sz, yaw] = [RS.x, 0, RS.z, RS.yaw];
  const toS = (x, z) => { const dx = x - sx, dz = z - sz; const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw); return [c + lx / range * R, c + lz / range * R, Math.hypot(dx, dz)]; };
  const dot = (x, z, col, s = 5) => { const [px, py, d] = toS(x, z); if (d > range) return; g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 8; g.beginPath(); g.arc(px, py, s, 0, 7); g.fill(); g.shadowBlur = 0; };
  for (const id of revealed) { if (S.got.includes(id)) continue; const tr = TREASURES[id]; dot(tr.x, tr.z, '#ffc21a', 4); }
  for (const cr of S.cr) if (cr[6] !== 4) dot(cr[2], cr[4], '#ff4b4b', CTYPES[cr[1]] === 'levi' ? 9 : 5);
  for (const h of HAZARDS) { if (h.kind === 'debris' || Math.abs(h.x - sx) > range || Math.abs(h.z - sz) > range || (S.hz && S.hz.includes(h.id))) continue; dot(h.x, h.z, h.kind === 'mine' ? '#ff9a3c' : '#c77dff', h.kind === 'mine' ? 3 : 6); }
  for (const o of OUTPOSTS) dot(o.x, o.z, '#5fe3ff', 6); for (const q of (S.dyn || [])) dot(q[2], q[3], '#ff3a3a', 6); if (S.wp) dot(S.wp[0], S.wp[1], '#ffffff', 5);
  g.fillStyle = '#4dff8f'; g.beginPath(); g.moveTo(c, c - 8); g.lineTo(c + 6, c + 6); g.lineTo(c - 6, c + 6); g.fill();
  if (pingAnim >= 0) { g.strokeStyle = `rgba(77,255,143,${1 - pingAnim})`; g.lineWidth = 3; g.beginPath(); g.arc(c, c, pingAnim * R * 1.4, 0, 7); g.stroke(); }
  SUB.sonarTex.needsUpdate = true;
}

// ---------------- storage hold: what you've reeled in sits on the racks ----------------
let holdKey = '', holdModels = [], holdPos = new Map();
const hctx = SUB.holdCanvas.getContext('2d');
function updateHold() {
  const cap = UPG.cargo.vals[S.up[5]] || 6; const carried = new Set(Object.values(S.ca || {})); const key = JSON.stringify(S.cg) + '|' + cap + '|' + [...carried].join(','); if (key === holdKey) return; holdKey = key; holdPos = new Map();
  for (const m of holdModels) I.remove(m); holdModels = [];
  // fill bottom shelf first, back row then front; an item takes `size` consecutive spaces
  let cell = 0;
  for (const it of S.cg) {
    const [ti] = it; const type = TKEYS[ti], size = TSIZE[type] || 1; if (cell + size > SUB.hold.length) break;
    if (carried.has(it[2])) { cell += size; continue; }
    const a = SUB.hold[cell].p, b = SUB.hold[cell + size - 1].p; const m = makeTreasure({ type, rot: Math.random() * 6, x: 0, y: 0, z: 0 });
    m.userData.glow.scale.multiplyScalar(.2); m.userData.glow.material.opacity = .35; m.userData.col.visible = false;
    const box3 = new THREE.Box3().setFromObject(m.userData.inner); const sz = box3.getSize(new THREE.Vector3()); const fit = Math.min(.42 * Math.max(1, size / 2) / Math.max(sz.x, sz.z, .01), (size >= 4 ? 1.2 : .6) / Math.max(sz.y, .01));
    m.scale.setScalar(fit); m.position.set((a.x + b.x) / 2, a.y - .32 + (size >= 4 ? 0 : 0), (a.z + b.z) / 2); m.traverse(o => { if (o.material) o.material.fog = false; });
    I.add(m); holdModels.push(m); holdPos.set(it[2], m.position.clone()); cell += size;
  }
  SUB.hold.forEach((c, i) => { c.outline.visible = i < cap && i >= cell; });
  const g = hctx, W2 = 512, H2 = 288; g.fillStyle = '#06141b'; g.fillRect(0, 0, W2, H2); g.strokeStyle = '#ffc21a'; g.lineWidth = 6; g.strokeRect(3, 3, W2 - 6, H2 - 6);
  g.fillStyle = '#ffc21a'; g.font = '800 44px Barlow, Arial, sans-serif'; g.fillText('STORAGE HOLD', 24, 58);
  const used = holdUsed(S.cg); g.fillStyle = used >= cap ? '#ff6b6b' : '#ffffff'; g.font = '800 100px Barlow, Arial, sans-serif'; g.fillText(`${used}/${cap}`, 24, 168);
  g.fillStyle = '#9fc6d6'; g.font = '600 26px Barlow, Arial, sans-serif'; g.fillText('spaces used', 26, 202);
  g.fillStyle = 'rgba(77,255,143,.18)'; g.fillRect(24, 226, 464, 34); g.fillStyle = used >= cap ? '#ff6b6b' : '#4dff8f'; g.fillRect(24, 226, 464 * Math.min(1, used / cap), 34);
  let v = 0; for (const c of S.cg) v += c[1]; g.textAlign = 'right'; g.fillStyle = '#9fffcf'; g.font = '800 44px Barlow, Arial, sans-serif'; g.fillText(fmt$(v), 488, 130); g.fillStyle = '#9fc6d6'; g.font = '600 24px Barlow, Arial, sans-serif'; g.fillText(`${S.cg.length} item${S.cg.length === 1 ? '' : 's'} aboard`, 488, 168); g.textAlign = 'start';
  SUB.holdTex.needsUpdate = true;
}
// ---------------- holo table + claw screen ----------------
function updateHolo() {
  const H = SUB.holo, N = H.N, p = H.pos, R = 140; const c = Math.cos(RS.yaw), s = Math.sin(RS.yaw);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const lx = (i / (N - 1) - .5) * 2 * R, lz = (j / (N - 1) - .5) * 2 * R; const wx = RS.x + lx * c + lz * s, wz = RS.z - lx * s + lz * c;
    const h = terrainH(wx, wz); const k = (j * N + i) * 3; p[k] = lx / R * .4; p[k + 2] = lz / R * .4; p[k + 1] = clamp((h - RS.y) / 260 + .2, -.1, .45);
  }
  H.pts.geometry.attributes.position.needsUpdate = true; H.icon.position.set(0, 1.05 + .2, 0);
}
const ccx = SUB.clawCanvas.getContext('2d');
function drawClawScreen(t) {
  const g = ccx, w = 256, h = 192; g.fillStyle = '#05140f'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,194,26,.5)'; g.lineWidth = 2; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#ffc21a'; g.font = 'bold 20px sans-serif'; g.fillText('CLAW ARM', 16, 32);
  const cable = UPG.claw.vals[S.up[6]] || 22, out = Math.max(0, CLAW.rest[1] - (S.cl ? S.cl[1] : CLAW.rest[1]));
  g.fillStyle = 'rgba(77,255,143,.2)'; g.fillRect(16, 48, 28, 128); g.fillStyle = '#4dff8f'; g.fillRect(16, 48, 28, 128 * out / cable);
  g.font = 'bold 16px sans-serif'; g.fillStyle = '#9fffcf'; g.fillText(`CABLE ${out.toFixed(0)} m`, 56, 62);
  g.fillStyle = '#e8f6fb'; g.font = 'bold 14px sans-serif'; g.fillText(`HOLD ${holdUsed(S.cg)}/${UPG.cargo.vals[S.up[5]]}`, 150, 175); g.font = 'bold 16px sans-serif';
  const hd = S.cl && S.cl[4] >= 0; g.fillStyle = hd ? '#ffc21a' : '#5fe3ff'; g.fillText(hd ? 'HOLDING' : S.cl && S.cl[3] ? 'CLOSED' : 'OPEN', 56, 86);
  if (hd) { g.fillStyle = '#e8f6fb'; g.font = '14px sans-serif'; g.fillText(TTYPE[heldType(S, S.cl[4])].name, 56, 106); }
  g.fillStyle = `rgba(77,255,143,${.5 + .5 * Math.sin(t * 4)})`; g.beginPath(); g.arc(230, 30, 6, 0, 7); g.fill();
  SUB.clawTex.needsUpdate = true;
}
// ---------------- nav map ----------------
// the chart: an overview strip of the whole ocean on top, a zoomed window that follows the sub below
const MAP = { w: 1400, h: 700, strip: 64, x0: WORLD.x0, x1: WORLD.x1, z0: -ZH - 200, z1: ZH + 200, span: 16000, cx: null };
const MPX = 35; const mapBg = document.createElement('canvas');
function buildMapBg() {
  const lw = Math.ceil((MAP.x1 - MAP.x0) / MPX), lh = Math.ceil((MAP.z1 - MAP.z0) / MPX); mapBg.width = lw; mapBg.height = lh;
  const g = mapBg.getContext('2d'); const img = g.createImageData(lw, lh); const L = Math.log(11500);
  for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) {
    const x = MAP.x0 + i * MPX, z = MAP.z0 + j * MPX; const d = -terrainH(x, z); const k = Math.log(1 + d) / L;
    const band = Math.abs((d / 100) % 1) < .025 ? .35 : 0; const lum = 1 - k; const o = (j * lw + i) * 4;
    img.data[o] = 3 + 14 * lum + band * 40; img.data[o + 1] = 10 + 70 * lum + band * 130; img.data[o + 2] = 16 + 60 * lum + band * 90; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
function mapView() { const half = MAP.span / 2; const c = MAP.cx ?? RS.x; return clamp(c, MAP.x0 + half, MAP.x1 - half) - half; }
function mapXY(x, z) { const v0 = mapView(); return [(x - v0) / MAP.span * MAP.w, MAP.strip + (z - MAP.z0) / (MAP.z1 - MAP.z0) * (MAP.h - MAP.strip)]; }
function mapWorld(px, py) { const v0 = mapView(); return [v0 + px / MAP.w * MAP.span, MAP.z0 + (py - MAP.strip) / (MAP.h - MAP.strip) * (MAP.z1 - MAP.z0)]; }
const stripX = x => (x - MAP.x0) / (MAP.x1 - MAP.x0) * MAP.w;
const mapc = $('mapc'), mg = mapc.getContext('2d');
function drawMap(t) {
  mg.fillStyle = '#020a10'; mg.fillRect(0, 0, MAP.w, MAP.h); mg.imageSmoothingEnabled = true;
  const v0 = mapView(); mg.drawImage(mapBg, (v0 - MAP.x0) / MPX, 0, MAP.span / MPX, mapBg.height, 0, MAP.strip, MAP.w, MAP.h - MAP.strip);
  // overview strip
  mg.drawImage(mapBg, 0, 0, mapBg.width, mapBg.height, 0, 0, MAP.w, MAP.strip - 4);
  mg.strokeStyle = '#ffc21a'; mg.lineWidth = 2; mg.strokeRect(stripX(v0), 1, MAP.span / (MAP.x1 - MAP.x0) * MAP.w, MAP.strip - 6);
  mg.fillStyle = '#ffc21a'; mg.fillRect(stripX(RS.x) - 2, 0, 4, MAP.strip - 4);
  for (const o of OUTPOSTS) { mg.fillStyle = '#5fe3ff'; mg.fillRect(stripX(o.x) - 2, MAP.strip / 2 - 2, 4, 4); }
  // level boundaries + names in the window
  mg.font = '700 15px Barlow, sans-serif'; mg.textAlign = 'center';
  LEVELS.forEach((L, i) => { const [ax] = mapXY(L.x0, 0), [bx] = mapXY(L.x1, 0); if (bx < 0 || ax > MAP.w) return;
    if (i) { mg.strokeStyle = 'rgba(255,255,255,.25)'; mg.setLineDash([8, 8]); mg.beginPath(); mg.moveTo(ax, MAP.strip); mg.lineTo(ax, MAP.h); mg.stroke(); mg.setLineDash([]); }
    const cx = clamp((Math.max(ax, 0) + Math.min(bx, MAP.w)) / 2, 80, MAP.w - 80); mg.fillStyle = 'rgba(207,233,243,.85)'; mg.fillText(`LEVEL ${i + 1} · ${L.name.toUpperCase()} · ${fmtD(L.d)}`, cx, MAP.strip + 22); });
  mg.textAlign = 'start';
  const dot = (x, z, col, r) => { const [px, py] = mapXY(x, z); mg.fillStyle = col; mg.shadowColor = col; mg.shadowBlur = 10; mg.beginPath(); mg.arc(px, py, r, 0, 7); mg.fill(); mg.shadowBlur = 0; };
  for (const id of revealed) { if (S.got.includes(id)) continue; const tr = TREASURES[id]; dot(tr.x, tr.z, tr.type === 'heart' ? '#ff3d6e' : '#ffc21a', tr.type === 'heart' ? 9 : 5); }
  if (tNow - blipT < 12) for (const cr of S.cr) if (cr[6] !== 4) dot(cr[2], cr[4], '#ff4b4b', 7);
  for (const o of OUTPOSTS) { dot(o.x, o.z, '#5fe3ff', 8); const [px, py] = mapXY(o.x, o.z); mg.fillStyle = '#5fe3ff'; mg.font = '700 14px Barlow'; mg.fillText(o.name, px + 12, py + 5); }
  for (const q of (S.dyn || [])) dot(q[2], q[3], '#ff3a3a', 8);
  for (const id of seenMega) { const m = MEGA[id]; mg.fillStyle = 'rgba(207,233,243,.45)'; for (const p of m.parts) { if (p.glow) continue; const [px, py] = mapXY(p.x, p.z); const sc = (MAP.h - MAP.strip) / (MAP.z1 - MAP.z0); mg.save(); mg.translate(px, py); mg.rotate(-p.ry); mg.fillRect(-p.w * sc / 2, -p.d * sc / 2, Math.max(1.5, p.w * sc), Math.max(1.5, p.d * sc)); mg.restore(); } }
  for (const id of seenSites) { const q = SITES[id]; const [px, py] = mapXY(q.x, q.z); mg.strokeStyle = 'rgba(207,233,243,.7)'; mg.lineWidth = 1.5; mg.strokeRect(px - 3, py - 3, 6, 6); }
  mg.font = '700 15px Barlow, sans-serif';
  for (const L of LANDMARKS) { const known = S.disc && S.disc.includes(L.id); if (!known && !discovered.has(L.id)) continue; const [px, py] = mapXY(L.x, L.z); mg.strokeStyle = known ? '#ffffff' : 'rgba(255,255,255,.5)'; mg.lineWidth = 2; mg.beginPath(); mg.moveTo(px, py - 8); mg.lineTo(px + 8, py); mg.lineTo(px, py + 8); mg.lineTo(px - 8, py); mg.closePath(); mg.stroke(); mg.fillStyle = known ? '#e8f6fb' : 'rgba(232,246,251,.6)'; mg.fillText(known ? L.name : '?', px + 11, py + 5); }
  const hz = TREASURES[TREASURES.length - 1]; if (!revealed.has(hz.id)) { const [px, py] = mapXY(hz.x, hz.z); mg.strokeStyle = 'rgba(255,61,110,.5)'; mg.setLineDash([6, 6]); mg.beginPath(); mg.arc(px, py, 26, 0, 7); mg.stroke(); mg.setLineDash([]); mg.fillStyle = 'rgba(255,61,110,.8)'; mg.font = '700 18px Barlow'; mg.fillText('?', px - 4, py + 6); }
  if (S.wp) { const [px, py] = mapXY(S.wp[0], S.wp[1]); mg.strokeStyle = '#fff'; mg.lineWidth = 3; mg.beginPath(); mg.moveTo(px - 10, py); mg.lineTo(px + 10, py); mg.moveTo(px, py - 10); mg.lineTo(px, py + 10); mg.stroke(); mg.beginPath(); mg.arc(px, py, 14, 0, 7); mg.stroke(); }
  if (pingAnim >= 0) { const [px, py] = mapXY(pingPos[0], pingPos[1]); mg.strokeStyle = `rgba(77,255,143,${1 - pingAnim})`; mg.lineWidth = 3; mg.beginPath(); mg.arc(px, py, pingAnim * pingR / (MAP.x1 - MAP.x0) * MAP.w, 0, 7); mg.stroke(); }
  // sub
  const [sx, sy] = mapXY(RS.x, RS.z); mg.save(); mg.translate(sx, sy); const fx = -Math.sin(RS.yaw), fz = -Math.cos(RS.yaw); mg.rotate(Math.atan2(fz, fx)); mg.fillStyle = '#ffc21a'; mg.beginPath(); mg.moveTo(16, 0); mg.lineTo(-10, 9); mg.lineTo(-6, 0); mg.lineTo(-10, -9); mg.fill(); mg.restore();
  mg.fillStyle = '#e8f6fb'; mg.font = '700 20px Barlow'; mg.fillText(fmtD(-RS.y), sx + 18, sy - 12);
  mg.fillStyle = 'rgba(207,233,243,.6)'; mg.font = '600 13px Barlow'; mg.fillText('← shallower      tap the strip to look around · tap the chart to set a waypoint      deeper →', 12, MAP.h - 10);
}
mapc.addEventListener('pointerdown', e => {
  const r = mapc.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width * MAP.w, py = (e.clientY - r.top) / r.height * MAP.h;
  if (py < MAP.strip) { MAP.cx = MAP.x0 + px / MAP.w * (MAP.x1 - MAP.x0); SFX.ui(); return; }
  const [x, z] = mapWorld(px, py); P.wp = [Math.round(x), Math.round(z)]; SFX.ui();
});
$('pingBtn').onclick = () => { P.ping++; SFX.ui(); };
function syncPingBtn() { const sl = sonarLv(S); $('pingBtn').disabled = sl < 1; $('pingBtn').textContent = sl < 1 ? 'NO SONAR' : 'PING'; $('pingBtn').style.opacity = sl < 1 ? .45 : ''; }
$('wpClear').onclick = () => { P.wp = 0; SFX.ui(); };
$('mapClose').onclick = () => { standUp(); };
function openMap() { MAP.cx = null; $('mapov').hidden = false; syncPingBtn(); releaseLock(); }
function releaseLock() { quietUnlock = performance.now() + 400; try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { } }

// ---------------- shop ----------------
function renderShop() {
  $('shopMoney').textContent = fmt$(S.m);
  if (P.shopMode === 'bait') {
    const tier = S.up[0]; const maxed = tier >= LEVELS.length - 1; const B = BOSSES[tier]; const cost = bloodCost(tier);
    $('shopTitle').textContent = 'Bait counter';
    $('shopList').innerHTML = maxed ? `<div class="up"><div><h3>No bosses left</h3><p>Your hull already reaches the Challenger Deep.</p></div></div>` :
      `<div class="up"><div><h3>Boss blood — ${B.name}</h3><p>Release it from the sub (pilot presses <b>B</b>) somewhere you can fight. It calls the guardian of level ${tier + 2}. Beat it, claw up its trophy and bring it to the Shipwright.</p><div class="nv">You carry <b>${S.blood || 0}</b> vial${(S.blood || 0) === 1 ? '' : 's'}</div></div>
      <button data-bb="1" ${S.m < cost ? 'disabled' : ''}>${fmt$(cost)}</button></div>`;
    return;
  }
  $('shopTitle').textContent = 'Shipwright';
  $('shopList').innerHTML = SHOP_ORDER.map(k => {
    const i = UPK.indexOf(k); const u = UPG[k]; const lv = S.up[i] || 0, top = u.vals.length - 1, max = lv >= top; const cost = max ? 0 : u.cost[lv];
    const needs = u.trophy && !max ? S.cg.some(q => TKEYS[q[0]] === 'trophy' && (q[3] | 0) === lv) : true;
    const pips = u.trophy ? `<div class="nv">Level <b>${lv + 1}</b> of ${top + 1} · ${LEVELS[lv].name}</div>` : `<div class="pips">${u.vals.map((_, j) => `<i class="${j <= lv ? 'on' : ''}"></i>`).join('')}</div>`;
    const req = u.trophy && !max ? `<div class="nv" style="color:${needs ? '#4dff8f' : '#ff8a8a'}">${needs ? '✓' : '✗'} Needs ${BOSSES[lv].name}’s trophy in the hold</div>` : '';
    return `<div class="up"><div><h3>${u.name}</h3><p>${u.desc}</p>${pips}<div class="nv">${u.fmt(u.vals[lv])}${max ? '' : ` → <b>${u.fmt(u.vals[lv + 1])}</b>`}</div>${req}</div>
      <button data-k="${i}" ${max || S.m < cost || !needs ? 'disabled' : ''}>${max ? 'MAXED' : fmt$(cost)}</button></div>`;
  }).join('');
}
$('shopList').addEventListener('click', e => { const bb = e.target.closest('button[data-bb]'); if (bb && !bb.disabled) { P.bb++; SFX.ui(); return; } const b = e.target.closest('button[data-k]'); if (!b || b.disabled) return; P.buy = [P.buy[0] + 1, +b.dataset.k]; SFX.ui(); });
$('shopX').onclick = () => closeShop();
function openShop(mode = 'ship') { P.shopMode = mode; P.shop = true; $('shop').hidden = false; renderShop(); releaseLock(); }
function closeShop() { P.shop = false; $('shop').hidden = true; lockMouse(); }
function closeOverlays() { if (paused) { togglePause(false); return true; } if (P.shop) { closeShop(); return true; } if (P.mode === 'nav') { standUp(); return true; } if (!$('winov').hidden) { $('winov').hidden = true; return true; } return false; }
// ---------------- pause menu + settings ----------------
let paused = false;
const PREF = Object.assign({ sens: 1, inv: false, vol: 1 }, (() => { try { return JSON.parse(localStorage.getItem('pressure-controls') || '{}'); } catch (e) { return {}; } })());
function savePref() { try { localStorage.setItem('pressure-controls', JSON.stringify(PREF)); } catch (e) { } }
function togglePause(on = !paused) {
  if (!playing) return; paused = on; $('pauseov').hidden = !on;
  if (on) { for (const k in K) K[k] = false; mouseHeld = false; P.tf = false; $('pSens').value = PREF.sens; $('pSensV').textContent = PREF.sens.toFixed(1) + '×'; $('pInv').checked = PREF.inv; $('pVol').value = PREF.vol ?? 1; $('pVolV').textContent = Math.round((PREF.vol ?? 1) * 100) + '%'; $('pCrew').textContent = NET.status === 'online' ? `Crew “${NET.code}” · ${crewList().length} aboard` : 'Solo'; $('pNote').textContent = crewList().length > 1 ? 'Your crew can still play while you’re paused.' : 'Game paused.'; quietUnlock = performance.now() + 400; releaseLock(); }
  else lockMouse();
}
$('pResume').onclick = () => togglePause(false);
$('pVol').oninput = () => { PREF.vol = +$('pVol').value; $('pVolV').textContent = Math.round(PREF.vol * 100) + '%'; setVolume(PREF.vol); savePref(); };
setVolume(PREF.vol ?? 1);
$('pSens').oninput = () => { PREF.sens = +$('pSens').value; $('pSensV').textContent = PREF.sens.toFixed(1) + '×'; savePref(); };
$('pInv').onchange = () => { PREF.inv = $('pInv').checked; savePref(); };
$('pInvite').onclick = () => shareInvite(NET.code || crewCode(), m => $('pNote').textContent = m);
$('pQuit').onclick = async () => { if (playing) { saveState(S); await cloudSaveNow(); } location.href = location.pathname; };
$('menuBtn').onclick = () => togglePause(true);
$('winX').onclick = () => { $('winov').hidden = true; };

// ---------------- HUD helpers ----------------
function toast(text, cls = '') { const d = document.createElement('div'); d.className = 'toast ts ' + cls; d.textContent = text; $('toasts').appendChild(d); setTimeout(() => d.remove(), 2500); while ($('toasts').children.length > 4) $('toasts').firstChild.remove(); }
function banner(small, big) { $('bsm').textContent = small; $('bbig').textContent = big; $('banner').classList.add('on'); lastBanner = tNow; }
const ccv = $('ccv'), cg = ccv.getContext('2d');
function drawCompass(heading) {
  cg.clearRect(0, 0, 720, 60); const pxPerRad = 720 / (Math.PI * .9);
  cg.fillStyle = 'rgba(6,16,24,.5)'; cg.fillRect(0, 14, 720, 32);
  const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = 0; d < 360; d += 15) {
    const a = d * Math.PI / 180; let off = angDiff(heading, a); const x = 360 + off * pxPerRad; if (x < 0 || x > 720) continue;
    cg.fillStyle = '#e8f6fb'; const L = labels[d]; cg.globalAlpha = 1 - Math.abs(off) / 1.5;
    if (L) { cg.font = '700 22px Barlow'; cg.textAlign = 'center'; cg.fillText(L, x, 38); } else cg.fillRect(x - 1, 22, 2, 12);
  }
  cg.globalAlpha = 1; cg.fillStyle = '#ffc21a'; cg.beginPath(); cg.moveTo(352, 0); cg.lineTo(368, 0); cg.lineTo(360, 12); cg.fill();
}
const markerPool = []; let holoT = 0; function marker(i) { if (!markerPool[i]) { const d = document.createElement('div'); d.className = 'mk ts'; $('markers').appendChild(d); markerPool[i] = d; } return markerPool[i]; }
const diamond = c => `<svg width="18" height="18" viewBox="0 0 20 20" style="color:${c}"><path d="M10 2l8 8-8 8-8-8z" fill="none" stroke="${c}" stroke-width="2.5"/><path d="M10 7l3 3-3 3-3-3z" fill="${c}"/></svg>`;

// ---------------- events from the host ----------------
function handleEvents() {
  for (const [seq, k, a] of S.ev) {
    if (seq <= lastEv) continue; lastEv = seq;
    switch (k) {
      case 'leak': SFX.creak(); break;
      case 'hit': SFX.hit(); shake = 1.2; hurt = 1; flicker = .8; break;
      case 'crush': SFX.creak(); shake = Math.max(shake, .4); toast('Hull groaning — ascend!', 'bad'); break;
      case 'fix': SFX.fix(); break;
      case 'ping': SFX.ping(); pingAnim = 0; pingPos = [S.pg[1], S.pg[2]]; pingR = S.pg[3] || 500; blipT = tNow; for (const t of TREASURES) if (Math.hypot(t.x - S.pg[1], t.z - S.pg[2]) < pingR) revealed.add(t.id); for (const q of SITES) if (Math.hypot(q.x - S.pg[1], q.z - S.pg[2]) < 650) seenSites.add(q.id); for (const m of MEGA) if (Math.hypot(m.x - S.pg[1], m.z - S.pg[2]) < 650 + m.rad) seenMega.add(m.id); for (const L of LANDMARKS) if (Math.hypot(L.x - S.pg[1], L.z - S.pg[2]) < 600) discovered.add(L.id); break;
      case 'roar': SFX.roar(CTYPES[a] === 'levi'); chargeT = tNow; break;
      case 'fire': SFX.fire(); break;
      case 'zap': SFX.zap(); spark(a[0], a[1], a[2]); break;
      case 'kill': SFX.kill(); toast(`${CTYPE[CTYPES[a[0]]].name} killed — claw up the carcass (${fmt$(a[1])})`, 'good'); break;
      case 'grab': SFX.grab(); toast(`Grabbed: ${TTYPE[heldType(S, a)].name} — reel it in`, 'info'); break;
      case 'clack': SFX.clack(); if (a) toast('Nothing in the claw’s reach', 'bad'); break;
      case 'drop': SFX.clack(); toast('Treasure dropped!', 'bad'); break;
      case 'disc': { cloudDirty = 2; SFX.disc(); const L = LANDMARKS[a]; banner('DISCOVERED  ·  +' + fmt$(L.bonus), L.name.toUpperCase()); discovered.add(a); break; }
      case 'loot': { SFX.loot(); toast(`Stowed: ${a[2] ? CTYPE[CTYPES[a[2] - 1]].name + ' carcass' : TTYPE[TKEYS[a[0]]].name}${TKEYS[a[0]] === 'trophy' ? '' : '  ·  ' + fmt$(a[1])}`, 'good'); break; }
      case 'full': toast('No room in the storage hold — sell at the outpost or upgrade the hold', 'bad'); break;
      case 'dock': SFX.dock(); banner('DOCKED · walk aft through the airlock', (OUTPOSTS[a] || OUTPOSTS[0]).name.toUpperCase()); break;
      case 'undock': SFX.seat(); break;
      case 'sold': cloudDirty = 2; SFX.cash(); toast(`Sold ${TTYPE[TKEYS[a[0]]].name}  +${fmt$(a[1])}`, 'good'); P.take = 0; break;
      case 'notrade': SFX.deny(); toast('The trader won’t touch a boss trophy — take it to the Shipwright', 'bad'); break;
      case 'needtrophy': SFX.deny(); toast(`Hull upgrade needs ${BOSSES[a].name}’s trophy in the hold`, 'bad'); break;
      case 'bought': cloudDirty = 2; SFX.buy(); toast(`Boss blood bought — release it at sea (pilot: ${isTouch ? 'BLOOD' : 'B'})`, 'good'); if (P.shop) renderShop(); break;
      case 'blood': SFX.creak(); banner('BLOOD IN THE WATER', 'SOMETHING IS COMING'); break;
      case 'noblood': SFX.deny(); toast(['No boss blood — buy some at an outpost bait counter', 'Undock before releasing blood', 'A boss is already hunting you', 'Only the pilot can release blood'][a] || 'Can’t release blood', 'bad'); break;
      case 'boss': SFX.roar(true); shake = 1; banner('BOSS · MAN THE GUNS', BOSSES[a].name.toUpperCase()); break;
      case 'bossdown': cloudDirty = 2; SFX.win(); banner(`+${fmt$(a[1])} · claw up the trophy`, BOSSES[a[0]].name.toUpperCase() + ' SLAIN'); break;
      case 'bossgone': toast(a === 'dock' ? 'The boss lost your scent' : 'The boss slipped away', 'info'); break;
      case 'nibble': SFX.clack(); break;
      case 'tfire': SFX.fire(); { const tt = R_TUR()[a]; if (tt) tt.flash.material.opacity = 1; } break;
      case 'buy': cloudDirty = 2; SFX.buy(); toast(a === 0 ? `Hull rated to ${fmtD(UPG.hull.vals[S.up[0]])} — level ${S.up[0] + 1} open` : `${UPG[UPK[a]].name} upgraded`, 'good'); if (P.shop) renderShop(); break;
      case 'nofunds': SFX.deny(); if (a !== undefined) toast('Not enough money', 'bad'); break;
      case 'implode': startImplosion(); break;
      case 'noping': SFX.deny(); toast(sonarLv(S) < 1 ? 'No sonar fitted — buy it from the Shipwright at an outpost' : 'The pilot\'s ping needs the next Sonar upgrade', 'bad'); break;
      case 'pumpfull': SFX.deny(); toast('Bilge pump tank is full — dock at an outpost to empty it', 'bad'); break;
      case 'mine': { SFX.hit(); SFX.kill(); spark(a[0], a[1], a[2], 0xffb070, 60); bubbles.emit(a[0], a[1], a[2], 80); const dd = Math.hypot(a[0] - RS.x, a[1] - RS.y, a[2] - RS.z); shake = Math.max(shake, clamp(2.4 - dd / 30, .2, 2.4)); if (a[3]) { hurt = 1; flicker = 1; toast('Hit a sea mine!', 'bad'); } break; }
      case 'sting': flicker = 1.2; SFX.zap(); if (tNow - (window.__stingT || -99) > 8) { window.__stingT = tNow; toast('Jellyfish bloom — the stings are shorting the hull!', 'bad'); } break;
      case 'gate': SFX.creak(); shake = Math.max(shake, .5); toast(`The hull can’t take ${LEVELS[a].name} (${fmtD(LEVELS[a].d)}) — beat the boss and upgrade the hull to go on`, 'bad'); break;
      case 'lost': if (CINE.on) endImplosion(); else { SFX.lost(); $('fadeT').textContent = 'THE SEA TOOK HER'; $('fadeS').textContent = 'The sub flooded. Cargo lost — the crew was pulled back to the outpost.'; } { const f = $('fade'); f.style.opacity = 1; setTimeout(() => f.style.opacity = 0, 2600); } if (P.mode !== 'walk') P.want = null; P.x = .4; P.z = 1.6; P.take = 0; break;
      case 'win': SFX.win(); $('winov').hidden = false; releaseLock(); break;
      case 'obj': cloudDirty = 2; SFX.obj(); toast('Objective complete', 'good'); break;
      case 'restock': toast('The currents have shifted — new treasure lies on the seabed', 'info'); break;
    }
  }
}

// ---------------- player ----------------
function standUp() {
  const was = P.mode; P.want = null; $('mapov').hidden = true;
  const st = was === 'nav' ? SEAT.nav : was === 'claw' ? SEAT.claw : was === 'gun' ? SEAT[P.gunSeat] : SEAT.pilot;
  if (was === 'gun') { P.x = Math.sign(st.x) * (SUBI.hw - .6); P.z = st.z; P.yaw = st.x < 0 ? -Math.PI / 2 : Math.PI / 2; }
  else { P.x = st.x + (was === 'nav' ? -.2 : was === 'claw' ? -.7 : .2); P.z = st.z + (was === 'claw' ? 0 : 1.0); P.yaw = was === 'claw' ? -Math.PI / 2 : 0; }
  P.cm = false; P.pitch = 0; P.view = 'inside'; P.tf = false; SFX.seat();
}
function sit(which) { P.want = which; P.wantT = tNow; SFX.seat(); P.seatLook = 0; P.seatPitch = 0; if (which === 'nav') openMap(); }

let interact = null, patchSnd = 0;
function updatePlayer(dt) {
  const id = myId();
  const prevMode = P.mode;
  P.mode = S.pi === id ? 'pilot' : S.nv === id ? 'nav' : S.cw === id ? 'claw' : S.tl === id ? 'gun' : S.tr === id ? 'gun' : 'walk';
  if (P.mode === 'gun') { P.gunSeat = S.tl === id ? 'tl' : 'tr'; P.gun = P.gunSeat === 'tl' ? 0 : 1; }
  if (P.mode !== 'pilot' || (P.cm && crewList().length > 1)) P.cm = false;
  if (P.take && tNow - (P.takeT || 0) > 1.5 && (!S.ca || S.ca[id] !== P.take)) P.take = 0;
  if (!S.dk && P.take) P.take = 0;
  if (!S.dk && P.mode === 'walk' && P.z > 9.6) { P.x = 1.5; P.z = 6; }
  if (P.want && P.mode === 'walk' && tNow - P.wantT > 1.2) { const holder = S[SEATKEY[P.want]]; if (holder && holder !== id) { toast('That seat is taken', 'bad'); P.want = null; if (!$('mapov').hidden) $('mapov').hidden = true; } }
  if (prevMode === 'nav' && P.mode !== 'nav') $('mapov').hidden = true;
  if (P.mode === 'nav' && prevMode !== 'nav') openMap();
  if (P.mode === 'claw' && prevMode !== 'claw') { P.orbit = Math.PI / 2; P.seatPitch = .15; }
  if (P.mode === 'pilot' && prevMode !== 'pilot') { P.orbit = 0; P.seatPitch = 0; }
  if (P.mode !== 'walk') P.viewing = false;
  const act = ePressed || touch.actEdge; const held = K.KeyE || touch.act; ePressed = false; touch.actEdge = false;
  let mx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + touch.mx;
  let my = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) - touch.my;
  mx = clamp(mx, -1, 1); my = clamp(my, -1, 1);
  P.patch = -1; P.walk = 0; interact = null; P.vac = 0;
  if (CINE.on) { P.inp = [0, 0, 0]; P.ci = [0, 0, 0]; P.tf = false; clickFire = false; ePressed = false; interact = null; return; }
  if (P.ko > 0) { P.ko -= dt; P.inp = [0, 0, 0]; P.ci = [0, 0, 0]; P.tf = false; clickFire = false; ePressed = false; if (P.ko <= 0) { P.breath = .55; $('fade').style.opacity = 0; } return; }
  if (P.shop) { if (act) closeShop(); P.inp = [0, 0, 0]; clickFire = false; return; }
  const vIn = (K.Space || touch.up ? 1 : 0) - (K.ShiftLeft || K.ShiftRight || K.KeyC || K.ControlLeft || touch.dn ? 1 : 0);
  P.ci = [0, 0, 0]; P.tf = false;
  if (P.mode === 'gun') {
    P.inp = [0, 0, 0]; P.x = SEAT[P.gunSeat].x; P.z = SEAT[P.gunSeat].z;
    if (isTouch) { P.ta[0] = clamp(P.ta[0] - mx * dt * 1.4, -TURRET_YAW, TURRET_YAW); P.ta[1] = clamp(P.ta[1] + my * dt * 1.1, TURRET_PITCH[0], TURRET_PITCH[1]); }
    P.tf = !!(mouseHeld || K.KeyF || K.Space || touch.fire);
    if (act) standUp();
    interact = { key: isTouch ? 'FIRE' : 'Hold click', text: S.dk ? 'Guns locked while docked · E to leave' : `Fire ${SEAT_NAME[P.gunSeat].toLowerCase()} · E to leave` };
  } else if (P.mode === 'claw' || (P.mode === 'pilot' && P.cm)) {
    // claw controls are relative to the camera's orbit around the claw
    const o = P.orbit, cx = mx * Math.cos(o) - my * Math.sin(o), cz = my * Math.cos(o) + mx * Math.sin(o);
    P.ci = [+cx.toFixed(2), +cz.toFixed(2), vIn]; P.inp = [0, 0, 0];
    if (clickFire) P.grab++;
    if (act) { if (P.mode === 'claw') standUp(); else toggleClaw(); }
    interact = { key: isTouch ? 'GRAB' : 'Click', text: S.cl[4] >= 0 ? 'Release · reel up (Space) to stow' : 'Grab' };
    if (P.mode === 'pilot') { P.x = SEAT.pilot.x; P.z = SEAT.pilot.z; } else { P.x = SEAT.claw.x; P.z = SEAT.claw.z; }
  } else if (P.mode === 'pilot') {
    P.inp = [+my.toFixed(2), +mx.toFixed(2), vIn];
    if (clickFire) { P.fire++; }
    if (act) standUp();
    interact = { key: 'E', text: S.dk ? 'Leave the helm · Throttle to depart' : (S.blood > 0 && !S.boss ? `Leave the helm · ${isTouch ? 'BLOOD' : 'B'} release boss blood` : crewList().length > 1 ? 'Leave the helm' : 'Leave the helm · G claw') };
    P.x = SEAT.pilot.x; P.z = SEAT.pilot.z;
  } else if (P.mode === 'nav') {
    P.inp = [0, 0, 0]; if (act) standUp(); P.x = SEAT.nav.x; P.z = SEAT.nav.z;
  } else if (P.viewing) {
    P.inp = [0, 0, 0]; if (act) { P.viewing = false; SFX.ui(); }
    interact = { key: 'E', text: 'Viewscreen · drag/mouse to look around · E to step away' };
  } else {
    P.inp = [0, 0, 0];
    // jumping
    if ((K.Space || touch.up) && P.jy <= 0 && !P.jumpHeld) { P.jv = 4.4; P.jumpHeld = true; } if (!K.Space && !touch.up) P.jumpHeld = false;
    if (P.jy > 0 || P.jv > 0) { P.jy += P.jv * dt; P.jv -= 13 * dt; if (P.jy <= 0) { P.jy = 0; P.jv = 0; SFX.step(); } }
    const sp = 3.3 * (1 - RS.fl * .5) * (K.ShiftLeft ? 1.35 : 1);
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    const l = Math.hypot(mx, my); const nx = l > 1 ? mx / l : mx, ny = l > 1 ? my / l : my;
    const p = collide({ x: P.x + (fx * ny + rx * nx) * sp * dt, z: P.z + (fz * ny + rz * nx) * sp * dt }, .3, !!S.dk);
    const moved = Math.hypot(p.x - P.x, p.z - P.z); P.x = p.x; P.z = p.z; P.walk = moved / dt / 3.3;
    if (P.walk > .2) { P.bob += dt * 10 * Math.min(1.3, P.walk); P.stepT -= dt * P.walk; if (P.stepT <= 0) { SFX.step(); P.stepT = .42; } }
    // find interactables
    const eye = new THREE.Vector3(P.x, 1.62, P.z); const look = new THREE.Vector3(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch));
    let best = null, bd = 9;
    for (const l of S.lk) {
      const s = LEAK_SLOTS[l[1]]; const v = new THREE.Vector3(s[0], s[1], s[2]).sub(eye); const d = v.length(); const dot = v.normalize().dot(look);
      if (d < 2.3 && dot > .35 && d - dot < bd) { bd = d - dot; best = { type: 'leak', id: l[0], prog: l[2] }; }
    }
    if (!best) {
      const near = (x, z, r) => Math.hypot(P.x - x, P.z - z) < r;
      const ST = STATION; const carrying = S.dk && S.ca && S.ca[id];
      // seats: whichever cockpit seat you're closest to, from any side
      const dP = Math.hypot(P.x - SEAT.pilot.x, P.z - SEAT.pilot.z), dN = Math.hypot(P.x - SEAT.nav.x, P.z - SEAT.nav.z);
      if (Math.min(dP, dN) < 1.5) best = { type: dP <= dN ? 'pilot' : 'nav' };
      else if (near(HOLO.x, HOLO.z, 1.25) && Math.hypot(P.x - HOLO.x, P.z - HOLO.z) < Math.hypot(P.x - SEAT.claw.x + .4, P.z - SEAT.claw.z)) best = { type: 'view' };
      else if (near(SEAT.claw.x - .4, SEAT.claw.z, 1.2)) best = { type: 'claw' };
      else if (near(-SUBI.hw + .45, TURRETS[0].pos[2], 1.0)) best = { type: 'gun', seat: 'tl' };
      else if (near(SUBI.hw - .45, TURRETS[1].pos[2], 1.0)) best = { type: 'gun', seat: 'tr' };
      else if (near(-SUBI.hw + .55, 8.75, 1.2) && !P.hose) best = { type: 'hose' };
      else if (S.dk && carrying && near(ST.sell.x, ST.sell.z, ST.sell.r + 1.2)) best = { type: 'sell' };
      else if (S.dk && near(ST.ship.x, ST.ship.z, 1.8)) best = { type: 'ship' };
      else if (S.dk && near(ST.bait.x, ST.bait.z, 1.8)) best = { type: 'bait' };
      else if (S.dk && !carrying) {
        let bd2 = 1.6; for (const [uid, pos] of holdPos) { const v = new THREE.Vector3(pos.x, pos.y, pos.z).sub(eye); const d = v.length(); const dt2 = v.normalize().dot(look); if (d < 2.2 && dt2 > .3 && d - dt2 < bd2) { bd2 = d - dt2; best = { type: 'take', uid }; } }
      } else if (carrying) best = { type: 'drop' };
    }
    if (P.hose && P.mode !== 'walk') P.hose = false;
    const pcap = UPG.pump.vals[S.up[UPK.indexOf('pump')] || 0], pleft = S.dk ? pcap : (S.pc ?? pcap); // seconds
    if (P.hose && (!best || best.type === 'drop')) { P.vac = (held || mouseHeld) && S.fl > 0 && pleft > 0; interact = { key: isTouch ? 'USE' : 'Hold E', text: !S.dk && pleft <= 0 ? 'Pump tank is full — dock at an outpost to empty it' : S.fl > .005 ? (P.vac ? `Hoovering… ${Math.round(S.fl * 100)}%` : `Hoover the water · ${Math.round(S.fl * 100)}%`) : 'All dry — put the hose back at the reel', prog: 1 - S.fl }; best = null; if (Math.hypot(P.x + SUBI.hw - .55, P.z - 8.75) < 1.4 && act && !(held && S.fl > .005 && pleft > 0)) { P.hose = false; SFX.clack(); } }
    if (best) {
      if (best.type === 'leak') { interact = { key: 'E', text: held ? 'Patching…' : 'Hold to patch the leak', prog: best.prog }; if (held) { P.patch = best.id; patchSnd -= dt; if (patchSnd <= 0) { SFX.weld(); patchSnd = .09; } } }
      else if (best.type === 'pilot') { const h = S.pi; interact = { key: 'E', text: h ? `${crewName(h)} is piloting` : 'Take the helm' }; if (act && !h) sit('pilot'); }
      else if (best.type === 'nav') { const h = S.nv; interact = { key: 'E', text: h ? `${crewName(h)} is navigating` : 'Navigator station' }; if (act && !h) sit('nav'); }
      else if (best.type === 'gun') { const h = S[best.seat]; interact = { key: 'E', text: h ? `${crewName(h)} is on the ${SEAT_NAME[best.seat].toLowerCase()}` : `${SEAT_NAME[best.seat]} turret · lvl ${S.up[8] + 1}` }; if (act && !h) { sit(best.seat); P.ta = [0, -.15]; } }
      else if (best.type === 'take') { const it = S.cg.find(q => q[2] === best.uid); const ty = it ? TKEYS[it[0]] : 'crate'; interact = { key: 'E', text: `Pick up ${TTYPE[ty].name}${ty === 'trophy' ? '' : ' · ' + fmt$(it ? it[1] : 0)}` }; if (act) { P.take = best.uid; P.takeT = tNow; SFX.grab(); } }
      else if (best.type === 'drop') { const it = S.cg.find(q => q[2] === S.ca[id]); const ty = it ? TKEYS[it[0]] : 'crate'; interact = { key: 'E', text: ty === 'trophy' ? 'Carrying a trophy — the Shipwright uses it from the hold · E put back' : `Carrying ${TTYPE[ty].name} — take it to the TRADE pad · E put back` }; if (act) { P.take = 0; SFX.clack(); } }
      else if (best.type === 'sell') { const it = S.cg.find(q => q[2] === S.ca[id]); const ty = it ? TKEYS[it[0]] : 'crate'; interact = { key: 'E', text: ty === 'trophy' ? 'Trophies can’t be sold — Shipwright uses them for the hull' : `Sell ${TTYPE[ty].name} for ${fmt$(it ? it[1] : 0)}` }; if (act) P.sell++; }
      else if (best.type === 'view') { interact = { key: 'E', text: 'Viewscreen · watch outside, like the pilot' }; if (act) { P.viewing = true; P.orbit = 0; P.seatPitch = 0; SFX.ui(); } }
      else if (best.type === 'hose') { interact = { key: 'E', text: S.fl > .01 ? `Grab the bilge hose — water ${Math.round(S.fl * 100)}% · pump tank ${Math.round(pleft / pcap * 100)}%` : 'Bilge hose · the sub is dry' }; if (act) { P.hose = true; SFX.grab(); toast('Hold E or click to hoover up the water', 'info'); } }
      else if (best.type === 'ship') { interact = { key: 'E', text: 'Shipwright · upgrade the sub' }; if (act) openShop('ship'); }
      else if (best.type === 'bait') { interact = { key: 'E', text: `Bait counter · boss blood (${S.blood || 0} aboard)` }; if (act) openShop('bait'); }
      else if (best.type === 'claw') { const h = S.cw; interact = { key: 'E', text: h ? `${crewName(h)} is on the claw` : 'Claw arm station' }; if (act && !h) sit('claw'); }
    }
  }
  clickFire = false;
}
function crewName(id) { if (id === myId()) return 'You'; const o = others().find(o => o.peer === id); return o ? String(o.presence.p.n || 'Crew').slice(0, 12) : 'Crew'; }

// ---------------- carried items + trophies ----------------
const R_TUR = () => SUB.turrets || [];
function miniTreasure(type, target = .55) {
  const m = makeTreasure({ type, rot: 0, x: 0, y: 0, z: 0 }); m.userData.glow.scale.multiplyScalar(.15); m.userData.glow.material.opacity = .3; m.userData.col.visible = false;
  const sz = new THREE.Box3().setFromObject(m.userData.inner).getSize(new THREE.Vector3()); m.scale.setScalar(target / Math.max(sz.x, sz.y, sz.z, .01));
  m.traverse(o => { if (o.material) o.material.fog = false; }); return m;
}
const carryMe = new THREE.Group(); carryMe.position.set(0, -.42, -.75); camera.add(carryMe); let carryMeKey = '';
const carryOthers = new Map();
function carriedType(pid) { const uid = S.ca && S.ca[pid]; if (!uid) return null; const it = S.cg.find(q => q[2] === uid); return it ? TKEYS[it[0]] : null; }
const dynModels = new Map();
let stationKey = '', lastHz = null;
function drawStationSign(k) {
  const c = SUB.stationSign, g = c.getContext('2d'); g.fillStyle = '#0c1418'; g.fillRect(0, 0, 512, 96); g.strokeStyle = '#ffc21a'; g.lineWidth = 4; g.strokeRect(4, 4, 504, 88);
  g.fillStyle = '#ffc21a'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText(OUTPOSTS[k].name.toUpperCase(), 256, 62); g.textAlign = 'start'; SUB.stationSignTex.needsUpdate = true;
}
// ---------------- implosion cinematic (everyone watches from outside) ----------------
const CINE = { on: false, t0: 0, blown: false, debris: [] };
{
  const dm = [new THREE.MeshStandardMaterial({ color: 0xf0b30a, roughness: .45, metalness: .3 }), new THREE.MeshStandardMaterial({ color: 0x24292e, roughness: .45, metalness: .7 }), new THREE.MeshStandardMaterial({ color: 0x8a949c, roughness: .5, metalness: .7 })];
  for (let i = 0; i < 34; i++) { const s2 = .3 + Math.random() * 1.4; const m = new THREE.Mesh(i % 3 ? new THREE.BoxGeometry(s2, s2 * .15, s2 * (.6 + Math.random())) : new THREE.CylinderGeometry(s2 * .3, s2 * .3, s2 * 1.5, 8), dm[i % 3]); m.visible = false; scene.add(m); CINE.debris.push({ m, v: new THREE.Vector3(), w: new THREE.Vector3() }); }
  CINE.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: new THREE.Color(3, 2.6, 2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); CINE.flash.visible = false; scene.add(CINE.flash);
  CINE.ring = new THREE.Mesh(new THREE.TorusGeometry(1, .08, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.2, 2.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); CINE.ring.visible = false; scene.add(CINE.ring);
}
function startImplosion() {
  if (CINE.on) return; CINE.on = true; CINE.t0 = tNow; CINE.blown = false; CINE.creak = 0; mouseHeld = false; P.tf = false; P.vac = 0;
  $('hud').style.opacity = 0; if (!$('mapov').hidden) $('mapov').hidden = true; if (P.shop) closeShop();
  $('fadeT').textContent = 'CRUSHED BY THE DEEP'; $('fadeS').textContent = 'The hull gave way. Cargo lost — the crew wakes up back at the outpost.';
  SFX.creak(); shake = 1;
}
function endImplosion() {
  CINE.on = false; SUB.group.visible = true; CLAWM.group.visible = true; SUB.group.scale.set(1, 1, 1); for (const d of CINE.debris) d.m.visible = false; CINE.flash.visible = CINE.ring.visible = false; $('hud').style.opacity = '';
}
function updateCine(dt) {
  if (!CINE.on) return; const e = tNow - CINE.t0; const g = SUB.group;
  if (e < 3) { // straining: groans, dents, bubbles bursting from seams
    CINE.creak -= dt; if (CINE.creak <= 0) { SFX.creak(); CINE.creak = .5 + Math.random() * .4; shake = Math.max(shake, .8); }
    const k = e / 3; g.scale.set(1 - k * .05 + (Math.random() - .5) * .015 * k, 1 - k * .09 + (Math.random() - .5) * .02 * k, 1 + (Math.random() - .5) * .01 * k);
    if (Math.random() < .5) { tmpV.set((Math.random() - .5) * 6, 1 + Math.random() * 3, (Math.random() - .5) * 20).applyMatrix4(g.matrixWorld); bubbles.emit(tmpV.x, tmpV.y, tmpV.z, 3); }
    SUB.lights.alarm.intensity = 18;
  } else if (e < 3.18) { const k = (e - 3) / .18; g.scale.set(1 - .5 * k, 1 - .8 * k, 1 - .25 * k); }
  else if (!CINE.blown) {
    CINE.blown = true; g.visible = false; CLAWM.group.visible = false; SFX.hit(); SFX.lost(); shake = 2.5;
    const c = new THREE.Vector3(0, 1.5, 0).applyMatrix4(g.matrixWorld);
    CINE.flash.visible = true; CINE.flash.position.copy(c); CINE.flash.material.opacity = 1; CINE.ring.visible = true; CINE.ring.position.copy(c); CINE.ring.lookAt(camera.position); CINE.ring.material.opacity = 1;
    for (const d of CINE.debris) { d.m.visible = true; d.m.position.copy(c).add(tmpV.set((Math.random() - .5) * 4, (Math.random() - .5) * 3, (Math.random() - .5) * 14)); d.v.set(Math.random() - .5, Math.random() - .3, Math.random() - .5).normalize().multiplyScalar(8 + Math.random() * 18); d.w.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); }
    for (let i = 0; i < 8; i++) bubbles.emit(c.x + (Math.random() - .5) * 8, c.y + (Math.random() - .5) * 4, c.z + (Math.random() - .5) * 16, 30);
  }
  if (CINE.blown) {
    const be = e - 3.18; CINE.flash.material.opacity = Math.max(0, 1 - be * 1.6); CINE.flash.scale.setScalar(20 + be * 90);
    CINE.ring.scale.setScalar(2 + be * 38); CINE.ring.material.opacity = Math.max(0, 1 - be * .7);
    for (const d of CINE.debris) { d.v.multiplyScalar(Math.exp(-1.1 * dt)); d.v.y -= 2.2 * dt; d.m.position.addScaledVector(d.v, dt); d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt; if (Math.random() < .08) bubbles.emit(d.m.position.x, d.m.position.y, d.m.position.z, 1); }
  }
  if (e > 6.2) $('fade').style.opacity = 1;
}
// ---------------- breath: water over your head drowns you ----------------
function updateBreath(dt) {
  if (!playing || CINE.on) return;
  const eye = P.mode === 'walk' ? 1.62 : P.mode === 'gun' ? 1.7 : 1.3; const under = RS.fl * 2.7 > eye && P.ko <= 0;
  P.breath = clamp(P.breath + (under ? -dt / 22 : dt / 3), 0, 1);
  const bb = $('breath'); bb.hidden = P.breath > .995 && !under; $('breathF').style.width = (P.breath * 100) + '%'; $('breathF').style.background = P.breath < .3 ? '#ff4b4b' : '#cfefff';
  if (under && P.breath <= 0) {
    P.ko = 4; if (P.mode !== 'walk') standUp(); P.x = 0; P.z = -3.4; P.yaw = 0; P.hose = false; P.take = 0;
    $('fadeT').textContent = 'YOU BLACKED OUT'; $('fadeS').textContent = 'Fix the leaks — the water only goes when you hoover it out at an outpost.'; $('fade').style.opacity = 1; SFX.lost();
  }
}
// ---------------- render sync ----------------
const W_T = new Map(); let t2 = 0, shownGen = 0; const tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3();
const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ'), up = new THREE.Vector3(0, 1, 0);
function syncRender(dt, t) {
  t2 = t;
  // sub
  const [sx, sy, sz, syaw, spd, yr, vy] = S.sub;
  const k = NET.host ? 1 : 1 - Math.exp(-8 * dt);
  RS.x += (sx - RS.x) * k; RS.y += (sy - RS.y) * k; RS.z += (sz - RS.z) * k; RS.yaw += angDiff(RS.yaw, syaw) * k; RS.fl = damp(RS.fl, S.fl, 4, dt);
  shake = Math.max(0, shake - dt * 1.4);
  const roll = -yr * .35 + Math.sin(t * .5) * .012 + (Math.random() - .5) * shake * .03;
  const pitch = -vy * .015 + Math.sin(t * .37) * .009 + (Math.random() - .5) * shake * .02;
  SUB.group.position.set(RS.x, RS.y, RS.z); SUB.group.rotation.set(pitch, RS.yaw, roll, 'YXZ');
  SUB.group.updateMatrixWorld(true);
  const fx = -Math.sin(RS.yaw), fz = -Math.cos(RS.yaw);
  // props, thruster glow, bubbles
  for (const p of SUB.props) p.rotation.z += dt * (2 + Math.abs(spd) * 3);
  if (Math.abs(spd) > .5 && Math.random() < Math.abs(spd) * .1) for (const s of [-1, 1]) { tmpV.set(s * 3.9, .6, 9).applyMatrix4(SUB.group.matrixWorld); bubbles.emit(tmpV.x, tmpV.y, tmpV.z, 2); }
  if (Math.abs(vy) > 1 && Math.random() < .3) { tmpV.set((Math.random() - .5) * 4, 4.5, (Math.random() - .5) * 10).applyMatrix4(SUB.group.matrixWorld); bubbles.emit(tmpV.x, tmpV.y, tmpV.z, 3); }
  bubbles.update(dt);
  for (const n of SUB.navLights) { if (n.blink) n.m.visible = Math.sin(t * 5) > .3; else if (n.strip) n.m.material.color.setRGB(.4, 2.4 * (.7 + .3 * Math.sin(t * 2)), 3.2 * (.7 + .3 * Math.sin(t * 2))); else if (!n.thruster) n.m.visible = Math.sin(t * 3 + n.m.position.x) > -.3; }
  SUB.dish.rotation.y += dt * 1.5;
  SUB.yoke.rotation.z = damp(SUB.yoke.rotation.z, -(P.mode === 'pilot' ? P.inp[1] : 0) * .8, 6, dt);
  SUB.throttle.rotation.x = damp(SUB.throttle.rotation.x, -spd / 20, 4, dt);
  SUB.core.scale.x = SUB.core.scale.z = 1 + Math.sin(t * 6) * .08;
  // lights
  const lv = UPG.lights.vals[S.up[2]];
  for (const sp of SUB.spots) { sp.distance = lv; sp.intensity = 380 + S.up[2] * 180; }
  const alarm = S.lk.length > 0 || -RS.y > UPG.hull.vals[S.up[0]];
  alarmT += dt; flicker = Math.max(0, flicker - dt);
  const fl = flicker > 0 ? (Math.random() < .5 ? .15 : 1) : 1;
  const al = alarm ? (.5 + .5 * Math.sin(alarmT * 6)) : 0;
  SUB.lights.cock.intensity = 9 * fl * (alarm ? .55 : 1); SUB.lights.corr.intensity = 8 * fl * (alarm ? .4 : 1); SUB.lights.eng.intensity = 10 * fl;
  SUB.lights.alarm.intensity = al * 18;
  for (const b of SUB.beacons) { b.material.emissiveIntensity = alarm ? 2 + al * 4 : 0; b.parent.rotation.y += dt * 6; }
  // water
  SUB.water.visible = RS.fl > .003; SUB.water.position.y = RS.fl * 2.7; SUB.water.material.uniforms.uT.value = t; SUB.water.material.uniforms.uA.value = 1;
  // cargo
  updateHold();
  if (S.hz !== lastHz) { lastHz = S.hz; W.hzDead = new Set(S.hz || []); }
  // outpost interior when docked
  { const dk = !!S.dk; SUB.station.visible = dk; for (const t of SUB.tailParts) t.visible = !dk; SUB.stationLight.intensity = dk ? 16 : 0;
    SUB.rearDoor.position.x = damp(SUB.rearDoor.position.x, dk ? -1.4 : 0, 3, dt);
    const sk = dk ? String(S.home) : ''; if (sk !== stationKey) { stationKey = sk; if (dk) drawStationSign(S.home | 0); }
    if (dk) SUB.sellPad.material.opacity = .55 + .35 * Math.sin(t * 4); }
  // turrets
  R_TUR().forEach((T, i) => { const aim = P.mode === 'gun' && P.gun === i ? P.ta : (S.tu && S.tu[i]) || [0, 0]; T.yawG.rotation.y = turretBaseYaw(T.side) + aim[0]; T.pitchG.rotation.x = aim[1]; T.flash.material.opacity = Math.max(0, T.flash.material.opacity - dt * 8); const mine = P.mode === 'gun' && P.gun === i; T.innerS.visible = T.glass.visible = !mine; });
  // what I'm carrying
  { const ty = carriedType(myId()); const key = ty || ''; if (key !== carryMeKey) { carryMeKey = key; carryMe.clear(); if (ty) carryMe.add(miniTreasure(ty, .5)); } carryMe.visible = P.mode === 'walk' && !!ty; carryMe.rotation.y += dt * .3; }
  // leaks
  const live = new Set();
  for (const l of S.lk) {
    live.add(l[0]); let m = lmodels.get(l[0]); if (!m) { m = makeLeak(l[1]); I.add(m.group); lmodels.set(l[0], m); }
    const patching = P.patch === l[0] || others().some(o => o.presence.p.patch === l[0]);
    m.update(dt, RS.fl * 2.7, patching);
  }
  for (const [id, m] of lmodels) if (!live.has(id)) { I.remove(m.group); lmodels.delete(id); const pt = makePatch(m.slot); I.add(pt); patches.push(pt); if (patches.length > 16) I.remove(patches.shift()); }
  for (const pt of patches) { const w = pt.userData.weld; if (w.material.emissiveIntensity > 0) w.material.emissiveIntensity = Math.max(0, w.material.emissiveIntensity - dt * .5); }
  // avatars: other humans + bots
  const seen = new Set();
  const crew = crewList();
  crew.forEach((c, i) => {
    if (c.me) { P.color = CREW_COLORS[i]; hands.userData.sleeve.color.set(P.color); return; }
    const p = c.p; const a = avatar(c.id, String(p.n || 'Crew').slice(0, 12), CREW_COLORS[i]); seen.add(c.id);
    const seated = SEATS.find(k => S[SEATKEY[k]] === c.id) || null;
    const gi = seated === 'tl' ? 0 : seated === 'tr' ? 1 : -1;
    const tx = seated ? SEAT[seated].x : +p.x || 0, tz = seated ? SEAT[seated].z : +p.z || 0, ty = seated ? (SEAT[seated].yaw || 0) + (gi >= 0 && S.tu ? S.tu[gi][0] : 0) : +p.yaw || 0;
    { const cty = carriedType(c.id) || ''; let co = carryOthers.get(c.id); if (!co || co.key !== cty) { if (co) a.m.remove(co.m); const m = new THREE.Group(); if (cty) { const mt = miniTreasure(cty, .5); m.add(mt); } m.position.set(0, 1.15, -.45); a.m.add(m); carryOthers.set(c.id, { key: cty, m }); } }
    if (!a.init) { a.x = tx; a.z = tz; a.yaw = ty; a.init = true; }
    a.x = damp(a.x, tx, 12, dt); a.z = damp(a.z, tz, 12, dt); a.yaw += angDiff(a.yaw, ty) * Math.min(1, dt * 12);
    a.m.position.set(a.x, gi >= 0 ? .55 : seated ? .05 : (+p.jy || 0), a.z); a.m.rotation.y = a.yaw; poseDiver(a.m, { walk: seated ? 0 : +p.walk || 0, seated: !!seated, patch: p.patch >= 0, dt, t });
  });
  for (const [id, a] of avatars) if (!seen.has(id)) { I.remove(a.m); avatars.delete(id); carryOthers.delete(id); }
  // creatures
  const cl = new Set();
  for (const c of S.cr) {
    cl.add(c[0]); const type = CTYPES[c[1]]; let m = cmodels.get(c[0]);
    if (!m) { const g = makeCreature(type); scene.add(g); const sc = c[9] || 1; if (sc !== 1) { if (g.userData.segs) { for (const sg of g.userData.segs) sg.m.scale.multiplyScalar(sc); g.userData.sp *= sc; } else g.scale.setScalar((g.userData.base || 1) * sc); } if (c[8]) g.traverse(o => { if (o.isSprite && o.material) o.material.color && o.material.color.set(0xff5050); }); m = { g, x: c[2], y: c[3], z: c[4], yaw: c[5], hp: c[7], dead: 0 }; cmodels.set(c[0], m); if (m.g.userData.segs) for (const s of m.g.userData.segs) s.p.set(c[2] - Math.sin(c[5]) * -1, c[3], c[4]); }
    const kk = NET.host ? 1 : 1 - Math.exp(-6 * dt);
    m.x += (c[2] - m.x) * kk; m.y += (c[3] - m.y) * kk; m.z += (c[4] - m.z) * kk; m.yaw += angDiff(m.yaw, c[5]) * kk;
    const u = m.g.userData; const charging = c[6] === 2; const dead = c[6] === 4;
    if (c[7] < m.hp - .001) { u.flash.material.opacity = 1; } m.hp = c[7];
    u.flash.material.opacity = Math.max(0, u.flash.material.opacity - dt * 3);
    if (dead) m.dead = Math.min(1, m.dead + dt * .4);
    for (const e of u.eyes) e.visible = !dead;
    if (u.segs) {
      const hx = m.x + Math.cos(m.yaw) * Math.sin(t * (charging ? 9 : 5)) * (type === 'levi' ? 1.6 : .5), hz = m.z - Math.sin(m.yaw) * Math.sin(t * (charging ? 9 : 5)) * (type === 'levi' ? 1.6 : .5);
      u.segs[0].p.set(hx, m.y, hz);
      for (let i = 1; i < u.segs.length; i++) { const a = u.segs[i - 1].p, b = u.segs[i].p; tmpV.subVectors(b, a); const l = tmpV.length() || 1; b.copy(a).addScaledVector(tmpV, u.sp / l); if (dead) b.y -= dt * .5 * i * .1; }
      for (let i = 0; i < u.segs.length; i++) { const s = u.segs[i]; s.m.position.copy(s.p); const nb = u.segs[Math.min(i + 1, u.segs.length - 1)].p; if (i < u.segs.length - 1) s.m.lookAt(nb); else s.m.lookAt(tmpV.copy(s.p).multiplyScalar(2).sub(u.segs[i - 1].p)); s.m.rotateY(Math.PI); if (dead) s.m.rotateZ(m.dead * 2.5); }
      u.flash.position.copy(u.segs[0].p);
    } else {
      m.g.position.set(m.x, m.y, m.z); m.g.rotation.set(0, m.yaw, dead ? m.dead * 2.8 : Math.sin(t * 2) * .05, 'YXZ');
      if (u.tail) u.tail.rotation.y = Math.sin(t * (charging ? 14 : 6)) * (charging ? .5 : .3);
      if (u.lure) u.lure.material.opacity = .6 + Math.sin(t * 3) * .3;
      u.flash.position.set(0, 0, 0);
    }
  }
  for (const [id, m] of cmodels) if (!cl.has(id)) { scene.remove(m.g); cmodels.delete(id); }
  // shots (local extrapolation)
  const sl = new Set();
  for (const s of S.sh) { sl.add(s[0]); let o = shots.get(s[0]); if (!o) { const mesh = new THREE.Mesh(shotGeo, shotMat); const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0x7ff0ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); gl.scale.setScalar(6); mesh.add(gl); scene.add(mesh); o = { mesh, p: new THREE.Vector3(s[1], s[2], s[3]), d: new THREE.Vector3(s[4], s[5], s[6]) }; shots.set(s[0], o); } o.p.addScaledVector(o.d, 80 * dt); o.mesh.position.copy(o.p); if (Math.random() < .5) bubbles.emit(o.p.x, o.p.y, o.p.z, 1); }
  for (const [id, o] of shots) if (!sl.has(id)) { scene.remove(o.mesh); shots.delete(id); }
  for (const s of sparks) { s.t -= dt; s.s.material.opacity = Math.max(0, s.t * 2); s.s.scale.setScalar((s.size || 10) * (1.5 - s.t)); }
  // claw
  const held = S.cl ? S.cl[4] : -1;
  {
    const cl = S.cl || [...CLAW.rest, 0, -1];
    if (!RS.cl) RS.cl = cl.slice(0, 3);
    const kc = NET.host ? 1 : 1 - Math.exp(-10 * dt); for (let i = 0; i < 3; i++) RS.cl[i] += (cl[i] - RS.cl[i]) * kc;
    const hw = tmpV.set(RS.cl[0], RS.cl[1], RS.cl[2]).applyMatrix4(SUB.group.matrixWorld); CLAWM.head.position.copy(hw);
    CLAWM.head.rotation.set(0, RS.yaw, 0);
    const mount = tmpV2.set(0, -1.6, CLAW.rest[2]).applyMatrix4(SUB.group.matrixWorld);
    const len = mount.distanceTo(hw) - .4; CLAWM.cable.visible = CLAWM.cable2.visible = len > .2;
    if (len > .2) { for (const c of [CLAWM.cable, CLAWM.cable2]) { c.position.copy(mount).add(hw).multiplyScalar(.5); c.scale.set(1, len, 1); c.quaternion.setFromUnitVectors(up, tmpV3.copy(mount).sub(hw).normalize()); } CLAWM.cable2.position.x += .12; }
    RS.open = damp(RS.open ?? 1, cl[3] ? 0 : 1, 10, dt); setClaw(CLAWM, RS.open);
    CLAWM.ring.material.color.setRGB(held >= 0 ? 3 : .6, held >= 0 ? 2.4 : 3, held >= 0 ? .4 : 2.4);
    const dark = smooth(30, 160, -RS.y); CLAWM.spot.intensity = 220 * dark; CLAWM.spot.visible = dark > .02;
    RS.clawW = hw.clone();
  }
  // treasures (created when near)
  {
    if ((S.gen || 0) !== shownGen) { shownGen = S.gen || 0; if (!NET.host) genTreasures(shownGen); for (const m of W_T.values()) scene.remove(m); W_T.clear(); revealed.clear(); }
    const got = new Set(S.got); const cp = camera.position;
    for (const t of TREASURES) {
      const near = Math.abs(t.x - cp.x) < 260 && Math.abs(t.z - cp.z) < 260 && (!got.has(t.id) || t.id === held);
      let m = W_T.get(t.id);
      if (near && !m) { m = makeTreasure(t); scene.add(m); W_T.set(t.id, m); }
      else if (!near && m) { scene.remove(m); W_T.delete(t.id); continue; }
      if (!m) continue;
      const u = m.userData; u.inner.rotation.y += dt * .25; u.col.visible = revealed.has(t.id) && t.id !== held;
      u.glow.material.opacity = .45 + Math.sin(t2 * 2 + t.id) * .15;
      if (u.spin) u.spin.rotation.z += dt * 1.5;
      if (u.core) { u.core.rotation.y += dt; u.core.rotation.x += dt * .6; u.core.scale.setScalar(1 + Math.sin(t2 * 3) * .08); u.r0.rotation.y += dt * .7; u.r1.rotation.x += dt * .5; u.r2.rotation.z += dt * .9; }
      if (t.id === held) { m.position.set(CLAWM.head.position.x, CLAWM.head.position.y - 1.9, CLAWM.head.position.z); u.inner.position.y = Math.sin(t2 * 2) * .1; }
      else { const p = tpos(S, t.id); m.position.set(p[0], p[1], p[2]); u.inner.position.y = 0; }
    }
  }
  {
    const live = new Set();
    for (const q of (S.dyn || [])) {
      live.add(q[0]); let m = dynModels.get(q[0]); if (!m) { const carc = !!q[4]; m = makeTreasure({ type: carc ? 'carcass' : 'trophy', rot: Math.random() * 6, x: 0, y: 0, z: 0, id: q[0] }); if (carc) { const C = CTYPE[CTYPES[q[4] - 1]]; m.scale.setScalar(Math.max(.45, C.r / 1.6)); m.userData.glow.scale.multiplyScalar(.4); } m.userData.col.visible = true; scene.add(m); dynModels.set(q[0], m); }
      const u = m.userData; u.inner.rotation.y += dt * .6; if (u.spin) u.spin.rotation.z += dt * 2; u.glow.material.opacity = .6 + Math.sin(t2 * 3) * .2;
      if (q[0] === held) { m.position.set(CLAWM.head.position.x, CLAWM.head.position.y - 1.9, CLAWM.head.position.z); u.col.visible = false; }
      else { const p = tpos(S, q[0]); m.position.set(p[0], p[1], p[2]); u.col.visible = true; }
    }
    for (const [id, m] of dynModels) if (!live.has(id)) { scene.remove(m); dynModels.delete(id); }
  }
  pingAnim = pingAnim >= 0 ? (pingAnim + dt * .5 > 1 ? -1 : pingAnim + dt * .5) : -1;
}

// ---------------- camera ----------------
const camLocal = new THREE.Vector3(.4, 1.62, 1.6); let camYaw = 0, camPitch = 0;
const chasePos = new THREE.Vector3();
function updateCamera(dt, t) {
  if (CINE.on) {
    const e = tNow - CINE.t0, a = RS.yaw + .9 + e * .14, dist = 30 - Math.min(e, 3) * 2.2 + Math.max(0, e - 3.2) * 4;
    const tx = RS.x + Math.sin(a) * dist, tz = RS.z + Math.cos(a) * dist; const ty = Math.max(RS.y + 7 - e * .4, terrainH(tx, tz) + 4);
    camera.position.set(tx, ty, tz).add(tmpV.set((Math.random() - .5) * shake * .5, (Math.random() - .5) * shake * .5, 0)); camera.lookAt(RS.x, RS.y + 1, RS.z);
    camera.fov = 60; camera.updateProjectionMatrix(); hands.visible = false; carryMe.visible = false; return;
  }
  if (window.__camOv) { camera.position.copy(window.__camOv.p); camera.lookAt(window.__camOv.l); camera.fov = 70; camera.updateProjectionMatrix(); return; }
  const m = SUB.group.matrixWorld;
  hands.visible = playing && P.mode === 'walk' && !P.shop && !P.viewing; hands.userData.wr.visible = !P.hose; hoseHand.visible = !!P.hose; if (P.hose) hoseHand.rotation.z = P.vac ? Math.sin(t * 30) * .03 : 0;
  if (!playing) {
    const cx = RS.x + Math.sin(t * .07) * 34, cz = RS.z + Math.cos(t * .07) * 34 + 6, cy = RS.y + 5 + Math.sin(t * .11) * 3;
    camera.position.set(cx, cy, cz); camera.lookAt(RS.x, RS.y + 1.5, RS.z); camera.fov = 60; camera.updateProjectionMatrix(); return;
  }
  if (P.mode === 'claw' || (P.mode === 'pilot' && P.cm)) {
    const hw = CLAWM.head.position; const yaw = RS.yaw + P.orbit; const dist = 15 - P.seatPitch * 5, h = 2.5 + P.seatPitch * 8;
    let tx = hw.x + Math.sin(yaw) * dist, tz = hw.z + Math.cos(yaw) * dist, ty = hw.y + h;
    { // keep the camera outside the hull
      const dx = tx - RS.x, dz = tz - RS.z, c = Math.cos(RS.yaw), s = Math.sin(RS.yaw); let lx = dx * c - dz * s; const lz = dx * s + dz * c, ly = ty - RS.y - 1.5;
      if (Math.abs(lx) < 5 && Math.abs(ly) < 4.5 && lz > -12 && lz < 13) { lx = (lx < 0 ? -1 : 1) * 5; tx = RS.x + lx * c + lz * s; tz = RS.z - lx * s + lz * c; }
    }
    ty = Math.min(Math.max(ty, terrainH(tx, tz) + 1.5), -1.5);
    if (!cam.init || chasePos.distanceTo(tmpV.set(tx, ty, tz)) > 60) chasePos.set(tx, ty, tz);
    chasePos.x = damp(chasePos.x, tx, 6, dt); chasePos.y = damp(chasePos.y, ty, 6, dt); chasePos.z = damp(chasePos.z, tz, 6, dt);
    camera.position.copy(chasePos).add(tmpV.set((Math.random() - .5) * shake * .3, (Math.random() - .5) * shake * .3, 0)); camera.lookAt(hw.x, hw.y - 1.4, hw.z);
    camera.fov = damp(camera.fov, 68, 4, dt); camera.updateProjectionMatrix(); cam.init = true; return;
  }
  if (P.mode === 'gun') {
    const T = TURRETS[P.gun]; const base = tmpV2.set(T.pos[0], T.pos[1] + .2, T.pos[2]).applyMatrix4(m);
    const d = turretDir(S, P.gun, P.ta);
    const dir = tmpV3.set(d[0], d[1], d[2]);
    camera.position.copy(base).addScaledVector(dir, .62).add(tmpV.set((Math.random() - .5) * shake * .3, (Math.random() - .5) * shake * .3, 0));
    camera.lookAt(tmpV.copy(base).addScaledVector(dir, 40));
    camera.fov = damp(camera.fov, 70, 4, dt); camera.updateProjectionMatrix(); cam.init = false; return;
  }
  if (P.mode === 'pilot' || P.viewing) {
    const yaw = RS.yaw + P.orbit + (S.dk ? 2.5 : 0); const dist = 26, h = 7 + P.seatPitch * -12;
    let tx = RS.x + Math.sin(yaw) * dist, tz = RS.z + Math.cos(yaw) * dist; let ty = RS.y + h;
    ty = Math.max(ty, terrainH(tx, tz) + 4, terrainH(tx + 5, tz) + 4, terrainH(tx - 5, tz) + 4, terrainH(tx, tz + 5) + 4, terrainH(tx, tz - 5) + 4);
    for (const o of OUTPOSTS) { if (Math.abs(o.dock.y - RS.y) > 120) continue; const ox = tx - o.x, oz = tz - o.z, od = Math.hypot(ox, oz); if (od < 26) { tx = o.x + ox / od * 26; tz = o.z + oz / od * 26; } }
    if (!cam.init || chasePos.distanceTo(tmpV.set(tx, ty, tz)) > 60) chasePos.set(tx, ty, tz); chasePos.x = damp(chasePos.x, tx, 4, dt); chasePos.y = damp(chasePos.y, ty, 4, dt); chasePos.z = damp(chasePos.z, tz, 4, dt);
    camera.position.copy(chasePos).add(tmpV.set((Math.random() - .5) * shake * .4, (Math.random() - .5) * shake * .4, 0));
    camera.lookAt(RS.x - Math.sin(RS.yaw) * 8, RS.y + 2, RS.z - Math.cos(RS.yaw) * 8);
    P.orbit = damp(P.orbit, 0, K.KeyQ ? 0 : .3, dt);
    camera.fov = damp(camera.fov, 66 + Math.abs(S.sub[4]) * .6, 3, dt); camera.updateProjectionMatrix(); cam.init = true; return;
  }
  let tx, ty, tz, tyaw, tpitch;
  if (P.mode === 'pilot') { tx = SEAT.pilot.x; ty = 1.3; tz = SEAT.pilot.z - .05; tyaw = P.seatLook; tpitch = P.seatPitch; P.seatLook = damp(P.seatLook, 0, (mouseLocked || touch.lookId !== null) ? 0 : .4, dt); }
  else if (P.mode === 'nav') { tx = SEAT.nav.x; ty = 1.3; tz = SEAT.nav.z - .05; tyaw = -.3; tpitch = -.25; }
  else if (P.mode === 'claw') { tx = SEAT.claw.x; ty = 1.3; tz = SEAT.claw.z; tyaw = -Math.PI / 2; tpitch = -.2; }
  else { tx = P.x; ty = 1.62 + (P.jy || 0) + Math.sin(P.bob) * .035 * Math.min(1, P.walk) * (P.jy > 0 ? 0 : 1); tz = P.z; tyaw = P.yaw; tpitch = P.pitch; }
  const kk = 1 - Math.exp(-12 * dt);
  camLocal.x += (tx - camLocal.x) * kk; camLocal.y += (ty - camLocal.y) * kk; camLocal.z += (tz - camLocal.z) * kk;
  camYaw += angDiff(camYaw, tyaw) * Math.min(1, P.mode === 'walk' ? 1 : kk); camPitch += (tpitch - camPitch) * (P.mode === 'walk' ? 1 : kk);
  camera.position.copy(camLocal).applyMatrix4(m);
  tmpE.set(camPitch + (Math.random() - .5) * shake * .02, camYaw + Math.sin(P.bob * .5) * .004, (Math.random() - .5) * shake * .015, 'YXZ');
  tmpQ.setFromEuler(tmpE); camera.quaternion.copy(SUB.group.quaternion).multiply(tmpQ);
  camera.fov = damp(camera.fov, 74, 4, dt); camera.updateProjectionMatrix();
  // hands
  const wr = hands.userData.wr; hands.position.set(.2 + Math.cos(P.bob * .5) * .01, -.2 + Math.abs(Math.sin(P.bob * .5)) * .012, -.34);
  wr.rotation.z = P.patch >= 0 ? Math.sin(t * 22) * .5 : damp(wr.rotation.z, 0, 8, dt);
  hands.rotation.x = P.patch >= 0 ? .4 : damp(hands.rotation.x, 0, 8, dt);
  cam.init = false;
}

// ---------------- environment by depth ----------------
const FOG = [[0, 0x2b9cbc], [50, 0x1878a0], [160, 0x13605e], [480, 0x0d4058], [1150, 0x0a2c46], [2600, 0x0e1c34], [5200, 0x0c1028], [9500, 0x08081c], [11000, 0x06060f]].map(([d, c]) => [d, new THREE.Color(c)]);
const fogC = new THREE.Color(), topC = new THREE.Color(), botC = new THREE.Color();
function updateEnv(dt, t) {
  const d = clamp(-camera.position.y, 0, 12000);
  let i = 0; while (i < FOG.length - 2 && d > FOG[i + 1][0]) i++;
  fogC.copy(FOG[i][1]).lerp(FOG[i + 1][1], clamp((d - FOG[i][0]) / (FOG[i + 1][0] - FOG[i][0]), 0, 1));
  scene.fog.color.copy(fogC); scene.fog.density = lerp(.0058, .0105, smooth(0, 2500, d));
  U.fogC.value.copy(fogC); U.fogD.value = scene.fog.density;
  const sh = 1 - smooth(0, 460, d);
  const dark = smooth(300, 2800, d); hemi.intensity = .75 * sh + .16 * (1 - dark) + .01; sun.intensity = 1.0 * (1 - smooth(0, 180, d));
  scene.environmentIntensity = lerp(.02, .35, sh) * (1 - dark * .6);
  U.caus.value = 1 - smooth(20, 130, d); U.ray.value = 1 - smooth(8, 130, d); U.surf.value = 1 - smooth(40, 200, d);
  topC.copy(fogC).lerp(new THREE.Color(0x9fe8ff), .55 * sh); botC.copy(fogC).multiplyScalar(.35);
  W.sky.material.uniforms.uTop.value.copy(topC); W.sky.material.uniforms.uBot.value.copy(botC); W.sky.material.uniforms.uSun.value = sh;
  bloom.strength = lerp(.6, 1.0, smooth(100, 2000, d));
  U.sub.value.set(RS.x, RS.y, RS.z); U.subI.value = smooth(50, 600, -RS.y) * (.25 + (S.up[2] || 0) * .16);
  { const dk = smooth(60, 700, d); SUB.belly.intensity = 1300 * dk * (.8 + S.up[2] * .15); SUB.belly.visible = dk > .01; }
  const camIn = playing && !P.viewing && (P.mode === 'walk' || P.mode === 'nav'); SUB.coneMat.uniforms.uI.value = (.03 + smooth(25, 220, d) * 1.1) * (.8 + S.up[2] * .12) * (camIn ? .1 : 1);
  W.update(t, dt, camera, d); W.updateChunks(camera.position, 1);
  grade.uniforms.uT.value = t;
  hurt = Math.max(0, hurt - dt * 1.2); grade.uniforms.uHurt.value = hurt + (S.lk.length ? .15 + .1 * Math.sin(t * 6) : 0) * (playing ? 1 : 0);
  const camLY = playing && P.mode !== 'chase' ? camLocal.y : 99; const under = playing && !CINE.on && P.mode !== 'gun' && !(P.mode === 'pilot' || P.viewing) && camLY < RS.fl * 2.7 ? 1 : 0;
  grade.uniforms.uUnder.value = damp(grade.uniforms.uUnder.value, under, 6, dt); $('water').style.opacity = grade.uniforms.uUnder.value;
}

// ---------------- HUD ----------------
let hudT = 0, sonarT = 0;
function updateHUD(dt, t) {
  if (!playing) return;
  const depth = Math.max(0, -RS.y); const rating = UPG.hull.vals[S.up[0]];
  // compass
  camera.getWorldDirection(tmpV); drawCompass(Math.atan2(tmpV.x, -tmpV.z));
  // zone banner
  const z = zoneOf(depth); if (z !== zoneShown) { if (zoneShown >= 0 && z > zoneShown) banner(`LEVEL ${z + 1} · ${fmtD(ZONES[z].d)}`, ZONES[z].name.toUpperCase()); zoneShown = z; }
  if (tNow - lastBanner > 3.2) $('banner').classList.remove('on');
  // depth gauge
  const LG = Math.log(1 + 11500), lg = v => Math.log(1 + v) / LG * 100; $('drate').style.top = clamp(lg(rating), 0, 100) + '%'; $('dme').style.top = clamp(lg(depth), 0, 100) + '%';
  $('dval').textContent = fmtD(depth); $('dval').style.color = depth > rating ? '#ff6b6b' : '';
  // markers (pilot only)
  let mi = 0;
  const clawing = P.mode === 'claw' || (P.mode === 'pilot' && P.cm);
  const showMk = (P.mode === 'pilot' || P.mode === 'gun') && !clawing;
  const mk = (x, y, z, color, label, sub) => {
    tmpV.set(x, y, z); const dist = tmpV.distanceTo(camera.position); tmpV.project(camera);
    let sx = tmpV.x, sy = tmpV.y; const behind = tmpV.z > 1; if (behind) { sx = -sx; sy = -sy; }
    const edge = behind || Math.abs(sx) > .92 || Math.abs(sy) > .85; if (edge) { const s = Math.max(Math.abs(sx) / .92, Math.abs(sy) / .85); sx /= s; sy /= s; }
    const e = marker(mi++); e.style.display = ''; e.style.left = ((sx + 1) / 2 * innerWidth) + 'px'; e.style.top = ((1 - sy) / 2 * innerHeight) + 'px'; e.style.color = color;
    const html = `${diamond(color)}${label ? `<span>${label}</span>` : ''}<span style="color:#cfe9f3;font-weight:600">${Math.round(dist)} m${sub ? ' · ' + sub : ''}</span>`; if (e._h !== html) { e.innerHTML = html; e._h = html; }
  };
  if (showMk) {
    if (!S.dk) { let bo = null, bd = 1e9; for (const o of OUTPOSTS) { const d = Math.hypot(RS.x - o.dock.x, RS.y - o.dock.y, RS.z - o.dock.z); if (d < bd) { bd = d; bo = o; } } if (bo) mk(bo.dock.x, bo.dock.y + 4, bo.dock.z, '#5fe3ff', bo.name.toUpperCase(), S.cg.length ? 'sell' : ''); }
    for (const q of (S.dyn || [])) if (S.cl[4] !== q[0]) { if (q[4]) { if (Math.hypot(q[2] - RS.x, q[3] - RS.z) < 160) mk(q[2], terrainH(q[2], q[3]) + 2, q[3], '#ff8a6a', 'CARCASS', fmt$(q[5])); } else mk(q[2], terrainH(q[2], q[3]) + 2, q[3], '#ff3a3a', 'BOSS TROPHY', ''); }
    if (S.boss && !S.boss.wait) for (const c of S.cr) if (c[8] && c[6] !== 4) { mk(c[2], c[3], c[4], '#ff3a3a', '', ''); }
    if (S.wp) mk(S.wp[0], terrainH(S.wp[0], S.wp[1]) + 6, S.wp[1], '#ffffff', 'WAYPOINT');
    const list = []; const got = new Set(S.got);
    for (const id of revealed) { if (got.has(id)) continue; const tr = TREASURES[id]; const d = Math.hypot(tr.x - RS.x, tr.z - RS.z); if (d < 900) list.push([d, tr]); }
    list.sort((a, b) => a[0] - b[0]); list.slice(0, 5).forEach(([, tr], i) => mk(tr.x, tr.y + 1, tr.z, tr.type === 'heart' ? '#ff3d6e' : '#ffc21a', i === 0 || tr.type === 'heart' ? TTYPE[tr.type].name : '', ''));
    for (const c of S.cr) if (c[6] === 2) mk(c[2], c[3], c[4], '#ff4b4b', 'INCOMING', '');
  }
  if (clawing && RS.clawW) {
    const hw = RS.clawW, got = new Set(S.got), list = [];
    for (const t of TREASURES) { if (got.has(t.id)) continue; if (Math.abs(t.x - hw.x) > 45 || Math.abs(t.z - hw.z) > 45) continue; const p = tpos(S, t.id); const d = Math.hypot(p[0] - hw.x, p[1] + .7 - hw.y, p[2] - hw.z); if (d < 45) list.push([d, t, p]); }
    for (const q of (S.dyn || [])) { if (S.cl[4] === q[0]) continue; const p = tpos(S, q[0]); const d = Math.hypot(p[0] - hw.x, p[1] + .7 - hw.y, p[2] - hw.z); if (d < 45) list.push([d, { type: q[4] ? 'carcass' : 'trophy', value: q[5] || 0 }, p]); }
    list.sort((a, b) => a[0] - b[0]);
    list.slice(0, 4).forEach(([d, t, p], i) => { const inR = d < 3.8; tmpV.set(p[0], p[1] + 1.2, p[2]); const e = marker(mi++); tmpV.project(camera); if (tmpV.z > 1) { e.style.display = 'none'; return; } e.style.display = ''; e.style.left = ((tmpV.x + 1) / 2 * innerWidth) + 'px'; e.style.top = ((1 - tmpV.y) / 2 * innerHeight) + 'px'; const c = inR ? '#4dff8f' : '#ffc21a'; e.style.color = c; const html = `${diamond(c)}<span>${inR ? 'IN REACH — GRAB' : TTYPE[t.type].name}</span><span style="color:#cfe9f3">${d.toFixed(1)} m · ${fmt$(t.value)} · ${TSIZE[t.type] || 1} sp</span>`; if (e._h !== html) { e.innerHTML = html; e._h = html; } });
  }
  for (let i = mi; i < markerPool.length; i++) markerPool[i].style.display = 'none';
  $('cross').className = P.mode === 'gun' ? 'gun' : ''; $('cross').style.display = P.mode === 'nav' || P.mode === 'pilot' || P.viewing || clawing ? 'none' : '';
  // prompt
  const pr = $('prompt');
  if (interact && !P.shop) { pr.hidden = false; $('pk').textContent = isTouch ? 'USE' : interact.key; $('pt').textContent = interact.text; $('pfill').style.width = interact.prog !== undefined ? (interact.prog * 100) + '%' : '0'; } else pr.hidden = true;
  hudT -= dt; if (hudT > 0) return; hudT = .12;
  const o = OBJ[S.ob]; $('objT').textContent = o.t + (o.c ? ` (${Math.min(S.st[o.c], o.n)} / ${o.n})` : ''); $('objH').textContent = o.h;
  $('money').textContent = fmt$(S.m); $('cargo').textContent = `${holdUsed(S.cg)}/${UPG.cargo.vals[S.up[5]]}`;
  $('dzone').textContent = `L${zoneOf(depth) + 1} ${ZONES[zoneOf(depth)].name} · hull L${S.up[0] + 1} · ` + Math.round(atm(depth)).toLocaleString('en-GB') + ' atm';
  { const bb = $('bossbar'); if (S.boss) { bb.hidden = false; $('bossName').textContent = S.boss.wait ? `${S.boss.n} · approaching…` : S.boss.n; $('bossFill').style.width = (S.boss.wait ? 100 : S.boss.hp * 100) + '%'; } else bb.hidden = true; } $('dchipT').textContent = fmtD(depth); $('dchipT').style.color = depth > rating ? '#ff6b6b' : '';
  { const pcap = UPG.pump.vals[S.up[UPK.indexOf('pump')] || 0], pl = S.dk ? pcap : (S.pc ?? pcap), f = pl / pcap; $('pumpF').style.width = (f * 100) + '%'; $('pumpF').style.background = f < .2 ? '#ff6b6b' : '#ffc21a'; $('pumpT').textContent = Math.round(f * 100) + '%'; }
  $('flood').style.width = (S.fl * 100) + '%'; $('floodT').textContent = Math.round(S.fl * 100) + '%'; $('floodT').style.color = S.fl > .5 ? '#ff6b6b' : '';
  const al = [];
  if (S.lk.length) al.push(['Hull breach! ' + (S.lk.length > 1 ? `${S.lk.length} leaks` : 'Patch the leak'), '']);
  if (S.pr > 0 && depth > rating) al.push([`HULL FAILING ${Math.round(S.pr * 100)}% — ascend now!`, '']); else if (S.pr > .05) al.push([`Hull stress recovering · ${Math.round(S.pr * 100)}%`, 'warn']);
  if (S.cr.some(c => c[6] === 2) || tNow - chargeT < 3) al.push(['Creature detected!', '']);
  if (S.fl > .5) al.push(['Flooding ' + Math.round(S.fl * 100) + '%', '']);
  if (NET.status === 'reconnecting') al.push([NET.cap ? 'Connection lost — reconnecting your crew…' : 'Connection to the captain lost — reconnecting…', 'warn']);
  if (depth > rating * .85 && depth <= rating) al.push(['Hull stress ' + Math.round(depth / rating * 100) + '%', 'warn']);
  if (holdUsed(S.cg) >= UPG.cargo.vals[S.up[5]]) al.push(['Storage hold full — return to sell', 'warn']);
  if (S.boss && !S.boss.wait) al.push([`Boss: ${S.boss.n} — man the guns!`, '']);
  const ah = al.map(([t, c]) => `<div class="alert ${c}"><svg width="16" height="16" viewBox="0 0 20 20"><path d="M10 2l9 16H1z" fill="#fff"/><path d="M10 8v4M10 14.5v.5" stroke="#b01018" stroke-width="2.2" stroke-linecap="round"/></svg>${t}</div>`).join('');
  if ($('alerts')._h !== ah) { $('alerts').innerHTML = ah; $('alerts')._h = ah; }
  // crew
  const rows = [];
  crewList().forEach((c, i) => { const sk = SEATS.find(k => S[SEATKEY[k]] === c.id); const role = sk ? SEAT_NAME[sk] : (c.p.patch >= 0 ? 'Repairing' : carriedType(c.id) ? 'Carrying' : ''); rows.push([c.me ? (P.name + ' (you)') : String(c.p.n || 'Crew').slice(0, 12), CREW_COLORS[i], role]); });
  const esc = s => s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const ch = rows.map(([n, c, r]) => `<div class="cm"><i style="background:${c};color:${c}"></i>${esc(n)}${r ? ` <em>${r}</em>` : ''}</div>`).join('');
  if ($('crew')._h !== ch) { $('crew').innerHTML = ch; $('crew')._h = ch; }
  // pilot info
  let pi = '';
  const clawing2 = P.mode === 'claw' || (P.mode === 'pilot' && P.cm);
  if (clawing2) { const cable = UPG.claw.vals[S.up[6]], out = Math.max(0, CLAW.rest[1] - S.cl[1]); const h = S.cl[4]; pi = `Cable ${out.toFixed(0)} / ${cable} m · ${h >= 0 ? 'Holding ' + TTYPE[TREASURES[h].type].name + ' (' + (TSIZE[TREASURES[h].type] || 1) + ' space' + ((TSIZE[TREASURES[h].type] || 1) > 1 ? 's' : '') + ')' + ' — reel up to stow' : (isTouch ? '▼ lower · ▲ raise · GRAB' : 'Shift lower · Space raise · Click grab')}`; }
  else if (P.mode === 'pilot') pi = S.dk ? 'Docked · throttle to depart' : `${Math.abs(S.sub[4]).toFixed(1)} m/s · ${S.sub[6] < -.5 ? '↓' : S.sub[6] > .5 ? '↑' : ''}${Math.abs(S.sub[6]).toFixed(0)} m/s${crewList().length > 1 ? '' : ` · ${isTouch ? 'CLAW' : 'G'} claw`}${sonarLv(S) >= 2 ? ` · ${isTouch ? 'PING' : 'R'} ping` : ''}${S.blood ? ` · ${isTouch ? 'BLOOD' : 'B'} blood ×${S.blood}` : ''}`;
  else if (P.mode === 'gun') pi = `${SEAT_NAME[P.gunSeat]} · turret L${S.up[8] + 1} · ${isTouch ? 'stick aims · FIRE' : 'mouse aims · hold click / F to fire'}`;
  else if (S.dk) pi = `Docked at ${(OUTPOSTS[S.home | 0] || OUTPOSTS[0]).name} · walk aft to trade`;
  $('pilotInfo').textContent = pi;
  $('netchip').textContent = NET.status === 'reconnecting' ? 'Reconnecting…' : NET.status === 'offline' ? 'Disconnected' : NET.status === 'online' ? `Crew “${NET.code}” · ${crewList().length} aboard${NET.host ? ' · host' : ''}` : NET.status === 'connecting' ? 'Connecting…' : 'Solo';
  const seatedCtl = P.mode === 'pilot' || P.mode === 'claw';
  $('bBlood').style.visibility = P.mode === 'pilot' && S.blood > 0 && !S.dk ? 'visible' : 'hidden'; $('bPing').style.visibility = P.mode === 'pilot' && sonarLv(S) >= 2 && !S.dk ? 'visible' : 'hidden';
  $('bView').style.visibility = 'hidden'; $('bFire').style.visibility = seatedCtl || P.mode === 'gun' ? 'visible' : 'hidden'; $('bFire').textContent = clawing2 ? 'GRAB' : 'FIRE';
  $('bClaw').style.visibility = P.mode === 'pilot' && crewList().length <= 1 ? 'visible' : 'hidden'; $('bClaw').textContent = P.cm ? 'HELM' : 'CLAW';
  $('bUp').style.visibility = seatedCtl || P.mode === 'walk' ? 'visible' : 'hidden'; $('bDn').style.visibility = seatedCtl ? 'visible' : 'hidden';
  if (P.shop) $('shopMoney').textContent = fmt$(S.m);
}

// ---------------- loop ----------------
let last = performance.now(), lastW = null;
function adopt(w) {
  if (!w || w === lastW || regenBusy) return; lastW = w;
  if (w.seed && w.seed !== SEED) { const ws = w.sub.slice(); regenWorld(w.seed, () => ws).then(() => { lastW = null; S._adopted = false; }); return; }
  const first = !S._adopted; S = Object.assign({}, w); S._adopted = true;
  if (!S.ev) S.ev = []; if (!S.st) S.st = newState().st; if (!S.ca) S.ca = {}; if (!S.dyn) S.dyn = [];
  if (first) { lastEv = S.es || 0; RS.x = S.sub[0]; RS.y = S.sub[1]; RS.z = S.sub[2]; RS.yaw = S.sub[3]; }
}
let wasHost = true;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now; tNow += dt;
  if (playing) {
    elect();
    if (NET.host) {
      if (!wasHost) { hostReset(); } wasHost = true;
      if (!(paused && crewList().length <= 1) && (NET.status !== 'reconnecting' || NET.cap)) hostStep(S, dt, crewList());
    } else { wasHost = false; adopt(hostWorld()); }
    handleEvents(); if (!(paused && crewList().length <= 1)) updatePlayer(dt); updateBreath(dt);
    if (NET.room) {
      let w = null; if (NET.host) { w = pack(S); delete w._adopted; let s = JSON.stringify(w); if (s.length > 3300) { w.ev = w.ev.slice(-4); w.sh = w.sh.slice(-3); } }
      publish(myPresence(), w);
    }
  }
  syncRender(dt, tNow); updateCine(dt); updateCamera(dt, tNow); updateEnv(dt, tNow);
  sonarT -= dt; if (sonarT <= 0) { sonarT = 1 / 15; drawSonar(tNow); drawClawScreen(tNow); if (!$('mapov').hidden) drawMap(tNow); }
  holoT -= dt; if (holoT <= 0) { holoT = .5; updateHolo(); }
  updateHUD(dt, tNow); cloudTick(dt);
  audioUpdate(dt, { throttle: S.sub[4] / 10, leaks: S.lk.length, alarm: playing && (S.lk.length > 0 || -RS.y > UPG.hull.vals[S.up[0]]), depth: -RS.y });
  composer.render();
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

// ---------------- title / start ----------------
function rnd(a) { return a[(Math.random() * a.length) | 0]; }
let saved = {}; try { saved = JSON.parse(localStorage.getItem('pressure-prefs') || '{}'); } catch (e) { }
$('callsign').value = saved.n || rnd(['Marlow', 'Reef', 'Kestrel', 'Nemo', 'Coral', 'Drift', 'Fathom', 'Anchor']) + '-' + ((Math.random() * 90 + 10) | 0);
const urlCrew = (new URLSearchParams(location.search).get('crew') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16);
const inviteURL = code => location.origin + location.pathname + '?crew=' + encodeURIComponent(code);
function crewCode() { return ($('crewcode').value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || '').slice(0, 16); }
async function shareInvite(code, note) {
  const url = inviteURL(code); let ok = false;
  try { if (isTouch && navigator.share) { await navigator.share({ title: 'Pressure — join my sub', text: `Join my crew “${code}” in Pressure`, url }); ok = true; } } catch (e) { }
  if (!ok) { try { await navigator.clipboard.writeText(url); ok = true; } catch (e) { } }
  if (!ok) { try { const ta = document.createElement('textarea'); ta.value = url; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e) { } }
  note(ok ? 'Invite link copied — send it to your crew' : url);
}
$('inviteBtn').onclick = () => shareInvite(NET.code || crewCode(), m => toast(m, 'info'));

// ---------------- save slots: up to 5 expeditions, each with its own crew code ----------------
const NSLOT = 5; let slots = new Array(NSLOT).fill(null);
const slotKey = i => `pressure-save-v4-${SAVE.owner}-s${i}`;
const newCode = () => rnd(['reef', 'kelp', 'abyss', 'trench', 'coral', 'brine', 'squid', 'anchor', 'manta', 'gulper']) + '-' + Math.random().toString(36).slice(2, 6);
function readLocalSlots() {
  const out = []; for (let i = 0; i < NSLOT; i++) { let v = null; try { v = JSON.parse(localStorage.getItem(slotKey(i)) || 'null'); } catch (e) { } out.push(v && v.v === 4 ? v : null); }
  if (!out.some(Boolean)) { // bring an older single save across as slot 1
    for (const k of [SAVE.owner === 'local' ? 'pressure-save-v4' : 'pressure-save-v4-' + SAVE.owner]) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); if (v && v.v === 4) { out[0] = v; localStorage.setItem(slotKey(0), JSON.stringify(v)); } } catch (e) { } }
  }
  return out;
}
async function loadSlots() {
  slots = readLocalSlots();
  if (CLOUD.user) { try { const c = await loadCloud(); if (c) for (let i = 0; i < NSLOT; i++) { const cv = c['s' + i]; if (cv && cv.v === 4 && (!slots[i] || (cv.ts || 0) >= (slots[i].ts || 0))) slots[i] = cv; } } catch (e) { console.warn('cloud load failed', e); } }
  slots.forEach((v, i) => { if (v && !v.code) { v.code = newCode(); writeSlot(i, v); } });
  renderSlots();
}
function writeSlot(i, v) { try { localStorage.setItem(slotKey(i), JSON.stringify(v)); } catch (e) { } if (CLOUD.user) saveCloud(i, v).catch(e => console.warn('cloud save failed', e)); }
function renderSlots() {
  const esc = t => String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  $('slots').innerHTML = slots.map((v, i) => {
    if (!v) return `<div class="slot empty"><div class="si"><b>Slot ${i + 1} · empty</b><em>Start a new expedition with a fresh crew</em></div><button class="play" data-new="${i}">NEW</button></div>`;
    const lv = (v.up && v.up[0] || 0) + 1, when = v.ts ? new Date(v.ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
    const hl = urlCrew && urlCrew === v.code ? ' hl' : '';
    return `<div class="slot${hl}"><div class="si"><b>${i + 1} · ${esc(LEVELS[Math.min(lv - 1, LEVELS.length - 1)].name)}</b><em>Level ${lv}/15 · ${fmt$(v.m || 0)} · crew “${esc(v.code)}”${when ? ' · ' + when : ''}</em></div>
      <button data-inv="${i}" title="Copy invite link">INVITE</button><button class="del" data-del="${i}" title="Delete this save">✕</button><button class="play" data-play="${i}">PLAY</button></div>`;
  }).join('');
}
$('slots').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.new !== undefined) { const i = +d.new; slots[i] = { v: 4, ts: Date.now(), seed: newSeed(), code: newCode(), m: 0, up: [], ob: 0, st: {}, disc: [], gen: 0, got: [], cg: [], blood: 0, home: 0 }; writeSlot(i, slots[i]); renderSlots(); start(i); }
  else if (d.play !== undefined) start(+d.play);
  else if (d.inv !== undefined) shareInvite(slots[+d.inv].code, m => $('lobbyNote').textContent = m);
  else if (d.del !== undefined) {
    const i = +d.del; if (b.dataset.sure) { slots[i] = null; try { localStorage.removeItem(slotKey(i)); } catch (er) { } if (CLOUD.user) deleteCloud(i).catch(() => { }); renderSlots(); $('lobbyNote').textContent = `Slot ${i + 1} deleted`; }
    else { b.dataset.sure = 1; b.textContent = 'DELETE?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = '✕'; } }, 3000); }
  }
});
$('crewcode').value = urlCrew && !readLocalSlots().some(v => v && v.code === urlCrew) ? urlCrew : '';
if (urlCrew) $('lobbyNote').textContent = `You’ve been invited to crew “${urlCrew}” — press Board as crew to join them.`;
$('dive').onclick = () => { const c = crewCode(); if (!c) { $('lobbyNote').textContent = 'Enter a friend’s crew code — or press PLAY on one of your saves'; $('crewcode').focus(); return; } const mine = slots.findIndex(v => v && v.code === c); start(mine >= 0 ? mine : -1, c); };

// slot >= 0: you captain that save (and host it whenever you're aboard). slot -1: you board a friend's sub as crew.
// rebuild the ocean for a different expedition seed (behind a loading screen)
let regenBusy = false;
async function regenWorld(seed, spawnAt) {
  if (regenBusy) return; regenBusy = true; $('genov').hidden = false; $('genmsg').textContent = 'Generating your ocean…';
  await new Promise(r => setTimeout(r, 40));
  setSeed(seed); W.reset(); seenSites.clear(); seenMega.clear(); revealed.clear(); discovered.clear(); for (const m of W_T.values()) scene.remove(m); W_T.clear(); shownGen = -1;
  $('genmsg').textContent = 'Charting the seabed…'; await new Promise(r => setTimeout(r, 30)); buildMapBg();
  $('genmsg').textContent = 'Raising wrecks and ruins…'; await new Promise(r => setTimeout(r, 30));
  const at = spawnAt ? spawnAt() : [S.sub[0], S.sub[1], S.sub[2]]; const sp = new THREE.Vector3(at[0], at[1], at[2]); for (let i = 0; i < 30; i++) W.updateChunks(sp, 99); for (let i = 0; i < 12; i++) { W.updateSites(sp); W.updateHazards(sp, 0, 0); W.updateMega(sp); }
  $('genov').hidden = true; regenBusy = false;
}
async function start(slot, guestCode) {
  initAudio(); SFX.dock();
  if (!isTouch) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } }
  const wantSeed = slot >= 0 ? (slots[slot].seed || 1) : SEED;
  if (wantSeed !== SEED) { $('title').hidden = true; await regenWorld(wantSeed, () => { const d = (OUTPOSTS[slots[slot].home | 0] || OUTPOSTS[0]).dock; return [d.x, d.y, d.z]; }); }
  P.name = ($('callsign').value.trim() || 'Diver').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 12) || 'Diver';
  let code;
  if (slot >= 0) { SAVE.slot = slot; SAVE.key = slotKey(slot); S = newState(); applySave(S, slots[slot]); code = S.code = slots[slot].code; S.own = SAVE.owner; P.cap = 1; NET.cap = 1; }
  else { SAVE.slot = -1; S = newState(); S.own = 'guest'; code = guestCode; P.cap = 0; NET.cap = 0; }
  try { history.replaceState(null, '', '?crew=' + encodeURIComponent(code)); } catch (e) { }
  try { localStorage.setItem('pressure-prefs', JSON.stringify({ n: P.name })); } catch (e) { }
  $('title').hidden = true; $('hud').hidden = false; if (isTouch) $('touch').hidden = false; playing = true; P.since = Date.now(); NET.since = P.since;
  P.x = .4; P.z = 1.6; P.yaw = 0; camLocal.set(P.x, 1.62, P.z); RS.x = S.sub[0]; RS.y = S.sub[1]; RS.z = S.sub[2]; RS.yaw = S.sub[3];
  banner(slot >= 0 ? `SAVE ${slot + 1} · ${(OUTPOSTS[S.home | 0] || OUTPOSTS[0]).name.toUpperCase()}` : `BOARDING CREW “${code}”`, 'WELCOME ABOARD');
  if (slot < 0) toast('Boarding as crew — progress belongs to the captain’s save', 'info');
  connect(code, () => { });
}
// ---------------- crew connection notices ----------------
const pendingLeave = new Map(), knownCrew = new Set();
NET.onCrew = (kind, name) => {
  name = String(name).slice(0, 12);
  if (kind === 'leave') { if (pendingLeave.has(name)) return; pendingLeave.set(name, setTimeout(() => { pendingLeave.delete(name); knownCrew.delete(name); toast(`${name} left the crew`, 'bad'); SFX.deny(); }, 4000)); }
  else { if (pendingLeave.has(name)) { clearTimeout(pendingLeave.get(name)); pendingLeave.delete(name); } if (knownCrew.has(name)) return; knownCrew.add(name); toast(`${name} joined the crew`, 'good'); SFX.ui(); }
};
let wasDropped = false;
NET.onStatus = st => {
  if (!playing) return;
  if (st === 'reconnecting') { if (!wasDropped) { wasDropped = true; toast('Connection lost — reconnecting…', 'bad'); } }
  else if (st === 'online') { if (wasDropped) { wasDropped = false; toast(`Reconnected to crew “${NET.code}”`, 'good'); $('netov').hidden = true; } }
  else if (st === 'offline' || st === 'full') {
    wasDropped = false; $('netT').textContent = st === 'full' ? 'That crew is full' : 'You’ve left the crew';
    $('netS').textContent = st === 'full' ? `Crew “${NET.code}” already has the maximum number of players.` : NET.cap ? `Your connection to crew “${NET.code}” was lost. Your friends can’t see you until you reconnect.` : `Your connection to crew “${NET.code}” was lost, so you’re no longer in the captain’s sub. Progress here won’t be saved.`;
    $('netov').hidden = false; releaseLock();
  }
};
$('netRetry').onclick = async () => { $('netS').textContent = 'Reconnecting…'; const ok = await connect(NET.code, () => { }); if (ok) { $('netov').hidden = true; toast(`Back with crew “${NET.code}”`, 'good'); } else $('netS').textContent = 'Still can’t reach the crew — check your internet and try again.'; };
$('netSolo').onclick = () => { $('netov').hidden = true; };
$('netMenu').onclick = async () => { if (playing) { saveState(S); await cloudSaveNow(); } location.href = location.pathname; };
// ---------------- Google sign-in + cloud saves ----------------
let cloudT = 30, cloudDirty = -1, prefsName = !!saved.n;
function setNote() { $('saveNote').textContent = CLOUD.user ? 'Your saves sync to your Google account.' : CLOUD.enabled ? 'Not signed in — saves only live on this device.' : ''; }
async function cloudSaveNow() { if (!CLOUD.user || !playing || !NET.host || SAVE.slot < 0 || S.own !== SAVE.owner) return; try { await saveCloud(SAVE.slot, saveData(S)); } catch (e) { console.warn('cloud save failed', e); } }
if (CLOUD.enabled) {
  $('acct').hidden = false; setNote();
  $('gbtn').onclick = async () => { try { await signIn(); } catch (e) { $('saveNote').textContent = 'Sign-in failed — ' + (e && e.code ? e.code : 'try again'); } };
  $('gout').onclick = () => signOut();
  onUser(async u => {
    if (playing) return;
    $('gbtn').hidden = !!u; $('gout').hidden = !u; $('acctT').textContent = u ? 'Signed in as ' + (u.displayName || u.email || 'diver') : '';
    SAVE.owner = u ? u.uid : 'local'; await loadSlots();
    if (u && !prefsName && u.displayName) $('callsign').value = u.displayName.split(' ')[0].slice(0, 12);
    setNote();
  });
  initCloud().then(ok => { if (!ok) { $('acct').hidden = true; setNote(); } });
}
loadSlots();
addEventListener('visibilitychange', () => { if (document.hidden && playing) { saveState(S); cloudSaveNow(); } });
addEventListener('pagehide', () => { if (playing) saveState(S); });
function cloudTick(dt) {
  if (!CLOUD.user || !playing) return;
  cloudT -= dt; if (cloudDirty >= 0) cloudDirty -= dt;
  if (cloudT <= 0 || (cloudDirty >= 0 && cloudDirty < 0.05)) { cloudT = 30; cloudDirty = -1; cloudSaveNow(); }
}
// boot
// load everything up front (map, seabed around the outpost, every shader) so play never stalls
(async () => {
  try {
    const step = async (msg, pct) => { bootMsg(msg); clearInterval(window.__bootT); $('bootfill').style.width = pct + '%'; await new Promise(r => setTimeout(r, 30)); };
    await step('Charting the ocean…', 20); buildMapBg();
    await step('Raising the seabed…', 40);
    const sp = new THREE.Vector3(RS.x, RS.y, RS.z); camera.position.set(RS.x + 30, RS.y + 6, RS.z + 30); camera.lookAt(RS.x, RS.y, RS.z);
    W.updateChunks(sp, 99); for (let i = 0; i < 30; i++) W.updateChunks(sp, 99);
    await step('Placing wrecks and reefs…', 60); for (let i = 0; i < 12; i++) { W.updateSites(sp); W.updateHazards(sp, 0, 0); W.updateMega(sp); }
    await step('Warming up shaders…', 75);
    const extras = []; for (const k of CTYPES) extras.push(makeCreature(k)); for (const k of TKEYS) extras.push(makeTreasure({ type: k, rot: 0, x: 0, y: 0, z: 0 }));
    await W.warmup(renderer, camera, extras);
    await step('Almost there…', 95); composer.render();
    $('bootfill').style.width = '100%';
    requestAnimationFrame(frame);
    setTimeout(() => { $('boot').style.opacity = 0; setTimeout(() => $('boot').remove(), 800); $('title').hidden = false; }, 150);
  } catch (e) { bootMsg('Could not start: ' + e.message); console.error(e); }
})();
// debug handle (used for automated checks)
window.__pressure = { get S() { return S; }, set S(v) { S = v; }, P, RS, NET, revealed, get playing() { return playing; }, SUB, camera };
window.__pressure.W = W; window.__pressure.scene = scene; window.__pressure.bloom = bloom; window.__pressure.THREE = THREE; window.__pressure.renderer = renderer; window.__pressure.TREASURES = TREASURES; window.__pressure.LANDMARKS = LANDMARKS; window.__pressure.openShop = openShop; window.__pressure.OUTPOSTS = OUTPOSTS; window.__pressure.SITES = SITES; window.__pressure.CTYPES = CTYPES; window.__pressure.HAZ = HAZARDS; window.__pressure.MEGA = MEGA; Object.defineProperty(window.__pressure, 'SEED', { get: () => SEED }); window.__pressure.SUBR = SUB; window.__pressure.STATION = STATION; window.__pressure.holdPos = holdPos;
