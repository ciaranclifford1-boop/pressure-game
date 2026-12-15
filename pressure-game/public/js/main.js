import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, lerp, smooth, damp, angDiff, terrainH, TKEYS, TSIZE, holdUsed, genTreasures, HEART, atm, fmtD, DOCK, OUTPOST, SEAT, TERMINAL, LEAK_SLOTS, UPG, UPK, CTYPE, CTYPES, TTYPE, TREASURES, OBJ, CREW_COLORS, ZONES, zoneOf, collide, fmt$, SUBI, WORLD, LANDMARKS, CLAW, HOLO } from './util.js';
import { makeTextures, makeMaterials, buildSub, makeLeak, makePatch, makeDiver, poseDiver, makeCreature, makeTreasure, buildClaw, setClaw, T, M } from './assets.js';
import { buildWorld, U } from './world.js';
import { newState, hostStep, pack, hostReset, wipeSave, clawWorld, tpos, saveData, applySave, readLocal, saveState, SAVE } from './sim.js';
import { initCloud, onUser, signIn, signOut, loadCloud, saveCloud, CLOUD } from './cloud.js';
import { NET, connect, publish, others, hostWorld, elect } from './net.js';
import { initAudio, SFX, audioUpdate } from './audio.js';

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
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, .05, 1000); scene.add(camera);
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

// ---------------- state ----------------
let S = newState();
let playing = false, T0 = 0, tNow = 0;
const P = { x: .4, z: 1.6, yaw: 0, pitch: 0, want: null, view: 'inside', bob: 0, stepT: 0, patch: -1, buy: [0, 0], fire: 0, ping: 0, wp: 0, name: 'Diver', color: CREW_COLORS[0], since: Date.now(), walk: 0, seatLook: 0, seatPitch: 0, orbit: 0, wantT: 0, shop: false, cm: false, grab: 0, ci: [0, 0, 0] };
const RS = { x: S.sub[0], y: S.sub[1], z: S.sub[2], yaw: S.sub[3], fl: 0 }; // render-smoothed sub
let discovered = new Set(), lastEv = 0, shake = 0, hurt = 0, flicker = 0, alarmT = 0, revealed = new Set(), pingAnim = -1, pingPos = [0, 0], blipT = -99, zoneShown = -1, chargeT = -99, lastBanner = 0;
const cam = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), init: false };

// ---------------- input ----------------
const K = {};
let mouseLocked = false, dragLook = false, lastMX = 0, lastMY = 0, clickFire = false, ePressed = false, eHeld = false;
const touch = { mx: 0, my: 0, stickId: null, lookId: null, lx: 0, ly: 0, act: false, actEdge: false, fire: false, up: false, dn: false };
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (!K[e.code]) { if (e.code === 'KeyE') ePressed = true; if (e.code === 'KeyV') toggleView(); if (e.code === 'KeyF') clickFire = true; if (e.code === 'KeyG') toggleClaw(); if (e.code === 'Escape') closeOverlays(); if (e.code === 'KeyM' && P.mode === 'nav') openMap(); }
  K[e.code] = true; if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { K[e.code] = false; });
addEventListener('blur', () => { for (const k in K) K[k] = false; });
canvas.addEventListener('mousedown', e => {
  if (!playing || isTouch) return;
  if (!mouseLocked) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (err) { } dragLook = true; lastMX = e.clientX; lastMY = e.clientY; }
  if (e.button === 0 && (P.mode === 'pilot' || P.mode === 'claw')) clickFire = true;
});
addEventListener('mouseup', () => { dragLook = false; });
document.addEventListener('pointerlockchange', () => { mouseLocked = document.pointerLockElement === canvas; });
addEventListener('mousemove', e => {
  if (!playing) return;
  let dx = 0, dy = 0;
  if (mouseLocked) { dx = e.movementX; dy = e.movementY; } else if (dragLook) { dx = e.clientX - lastMX; dy = e.clientY - lastMY; lastMX = e.clientX; lastMY = e.clientY; }
  look(dx * .0022, dy * .0022);
});
function look(dx, dy) {
  if (P.mode === 'claw' || (P.mode === 'pilot' && P.cm)) { P.orbit -= dx; P.seatPitch = clamp(P.seatPitch - dy, -.7, .9); return; }
  if (P.mode === 'pilot') { if (P.view === 'chase') { P.orbit -= dx; P.seatPitch = clamp(P.seatPitch - dy, -.6, .5); } else { P.seatLook = clamp(P.seatLook - dx, -1.9, 1.9); P.seatPitch = clamp(P.seatPitch - dy, -.9, .7); } }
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
  $('bView').addEventListener('touchstart', e => { e.preventDefault(); toggleView(); }, { passive: false });
  $('bClaw').addEventListener('touchstart', e => { e.preventDefault(); toggleClaw(); }, { passive: false });
}
function toggleView() { if (P.mode === 'pilot' && !P.cm) { P.view = P.view === 'inside' ? 'chase' : 'inside'; P.orbit = 0; SFX.ui(); } }
function toggleClaw() { if (P.mode === 'pilot') { P.cm = !P.cm; P.orbit = 0; P.seatPitch = .2; SFX.ui(); if (P.cm) toast('Claw control — move, lower, grab. G to return', 'info'); } }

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
  return { n: P.name, since: P.since, x: +P.x.toFixed(2), z: +P.z.toFixed(2), yaw: +P.yaw.toFixed(2), want: P.want, in: inp, fire: P.fire, ping: P.ping, wp: P.wp, buy: P.buy, patch: P.patch, walk: +P.walk.toFixed(2), cm: P.mode === 'pilot' && P.cm ? 1 : 0, ci: P.ci, grab: P.grab };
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
  dot(OUTPOST.x, OUTPOST.z, '#5fe3ff', 6); if (S.wp) dot(S.wp[0], S.wp[1], '#ffffff', 5);
  g.fillStyle = '#4dff8f'; g.beginPath(); g.moveTo(c, c - 8); g.lineTo(c + 6, c + 6); g.lineTo(c - 6, c + 6); g.fill();
  if (pingAnim >= 0) { g.strokeStyle = `rgba(77,255,143,${1 - pingAnim})`; g.lineWidth = 3; g.beginPath(); g.arc(c, c, pingAnim * R * 1.4, 0, 7); g.stroke(); }
  SUB.sonarTex.needsUpdate = true;
}

// ---------------- storage hold: what you've reeled in sits on the racks ----------------
let holdKey = '', holdModels = [];
const hctx = SUB.holdCanvas.getContext('2d');
function updateHold() {
  const cap = UPG.cargo.vals[S.up[5]] || 6; const key = JSON.stringify(S.cg) + '|' + cap; if (key === holdKey) return; holdKey = key;
  for (const m of holdModels) I.remove(m); holdModels = [];
  // fill bottom shelf first, back row then front; an item takes `size` consecutive spaces
  let cell = 0;
  for (const [ti] of S.cg) {
    const type = TKEYS[ti], size = TSIZE[type] || 1; if (cell + size > SUB.hold.length) break;
    const a = SUB.hold[cell].p, b = SUB.hold[cell + size - 1].p; const m = makeTreasure({ type, rot: Math.random() * 6, x: 0, y: 0, z: 0 });
    m.userData.glow.scale.multiplyScalar(.2); m.userData.glow.material.opacity = .35; m.userData.col.visible = false;
    const box3 = new THREE.Box3().setFromObject(m.userData.inner); const sz = box3.getSize(new THREE.Vector3()); const fit = Math.min(.42 * Math.max(1, size / 2) / Math.max(sz.x, sz.z, .01), (size >= 4 ? 1.2 : .6) / Math.max(sz.y, .01));
    m.scale.setScalar(fit); m.position.set((a.x + b.x) / 2, a.y - .32 + (size >= 4 ? 0 : 0), (a.z + b.z) / 2); m.traverse(o => { if (o.material) o.material.fog = false; });
    I.add(m); holdModels.push(m); cell += size;
  }
  SUB.hold.forEach((c, i) => { c.outline.visible = i < cap && i >= cell; });
  const g = hctx; g.fillStyle = '#071218'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#ffc21a'; g.font = 'bold 22px sans-serif'; g.fillText('HOLD', 14, 30);
  const used = holdUsed(S.cg); g.fillStyle = '#e8f6fb'; g.font = 'bold 40px sans-serif'; g.fillText(`${used}/${cap}`, 14, 78);
  g.fillStyle = 'rgba(77,255,143,.2)'; g.fillRect(14, 96, 228, 14); g.fillStyle = used >= cap ? '#ff6b6b' : '#4dff8f'; g.fillRect(14, 96, 228 * Math.min(1, used / cap), 14);
  let v = 0; for (const c of S.cg) v += c[1]; g.fillStyle = '#9fffcf'; g.font = '18px sans-serif'; g.fillText(fmt$(v), 140, 30);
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
  if (hd) { g.fillStyle = '#e8f6fb'; g.font = '14px sans-serif'; g.fillText(TTYPE[TREASURES[S.cl[4]].type].name, 56, 106); }
  g.fillStyle = `rgba(77,255,143,${.5 + .5 * Math.sin(t * 4)})`; g.beginPath(); g.arc(230, 30, 6, 0, 7); g.fill();
  SUB.clawTex.needsUpdate = true;
}
// ---------------- nav map ----------------
const MAP = { w: 1000, h: 1000, x0: -2600, x1: 2600, z0: -2600, z1: 2600 };
const mapBg = document.createElement('canvas'); mapBg.width = MAP.w; mapBg.height = MAP.h;
function buildMapBg() {
  const lw = 240, lh = 240, c = document.createElement('canvas'); c.width = lw; c.height = lh; const g = c.getContext('2d'); const img = g.createImageData(lw, lh);
  const L = Math.log(11500);
  for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) {
    const [x, z] = mapWorld(i / lw * MAP.w, j / lh * MAP.h); const d = -terrainH(x, z); const k = Math.log(1 + d) / L;
    const band = Math.abs((Math.log(1 + d) * 6) % 1) < .08 ? .5 : 0; const lum = 1 - k; const o = (j * lw + i) * 4;
    img.data[o] = 3 + 14 * lum + band * 50; img.data[o + 1] = 10 + 70 * lum + band * 170; img.data[o + 2] = 16 + 60 * lum + band * 110; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); const mg = mapBg.getContext('2d'); mg.imageSmoothingEnabled = true; mg.drawImage(c, 0, 0, MAP.w, MAP.h);
  mg.font = '600 17px Barlow, sans-serif'; mg.textAlign = 'center';
  [[2240, 'SHALLOWS'], [1775, 'KELP SHELF'], [1430, 'WRECK SHELF'], [1070, 'SUNKEN RUINS'], [705, 'ABYSSAL PLAIN'], [360, 'HADAL LEDGE'], [0, 'CHALLENGER DEEP']].forEach(([r, n], i) => { const [px, py] = mapXY(Math.cos(-.72) * r, Math.sin(-.72) * r); mg.fillStyle = 'rgba(159,211,230,.75)'; mg.fillText(n, px, py + (r ? 0 : 26)); });
  mg.textAlign = 'start';
}
function mapXY(x, z) { return [(x - MAP.x0) / (MAP.x1 - MAP.x0) * MAP.w, (z - MAP.z0) / (MAP.z1 - MAP.z0) * MAP.h]; }
function mapWorld(px, py) { return [MAP.x0 + px / MAP.w * (MAP.x1 - MAP.x0), MAP.z0 + py / MAP.h * (MAP.z1 - MAP.z0)]; }
const mapc = $('mapc'), mg = mapc.getContext('2d');
function drawMap(t) {
  mg.drawImage(mapBg, 0, 0);
  const dot = (x, z, col, r) => { const [px, py] = mapXY(x, z); mg.fillStyle = col; mg.shadowColor = col; mg.shadowBlur = 10; mg.beginPath(); mg.arc(px, py, r, 0, 7); mg.fill(); mg.shadowBlur = 0; };
  for (const id of revealed) { if (S.got.includes(id)) continue; const tr = TREASURES[id]; dot(tr.x, tr.z, tr.type === 'heart' ? '#ff3d6e' : '#ffc21a', tr.type === 'heart' ? 9 : 5); }
  if (tNow - blipT < 12) for (const cr of S.cr) if (cr[6] !== 4) dot(cr[2], cr[4], '#ff4b4b', 7);
  dot(OUTPOST.x, OUTPOST.z, '#5fe3ff', 9);
  mg.font = '700 15px Barlow, sans-serif';
  for (const L of LANDMARKS) { const known = S.disc && S.disc.includes(L.id); if (!known && !discovered.has(L.id)) continue; const [px, py] = mapXY(L.x, L.z); mg.strokeStyle = known ? '#ffffff' : 'rgba(255,255,255,.5)'; mg.lineWidth = 2; mg.beginPath(); mg.moveTo(px, py - 8); mg.lineTo(px + 8, py); mg.lineTo(px, py + 8); mg.lineTo(px - 8, py); mg.closePath(); mg.stroke(); mg.fillStyle = known ? '#e8f6fb' : 'rgba(232,246,251,.6)'; mg.fillText(known ? L.name : '?', px + 11, py + 5); }
  const hz = TREASURES[TREASURES.length - 1]; if (!revealed.has(hz.id)) { const [px, py] = mapXY(hz.x, hz.z); mg.strokeStyle = 'rgba(255,61,110,.5)'; mg.setLineDash([6, 6]); mg.beginPath(); mg.arc(px, py, 26, 0, 7); mg.stroke(); mg.setLineDash([]); mg.fillStyle = 'rgba(255,61,110,.8)'; mg.font = '700 18px Barlow'; mg.fillText('?', px - 4, py + 6); }
  if (S.wp) { const [px, py] = mapXY(S.wp[0], S.wp[1]); mg.strokeStyle = '#fff'; mg.lineWidth = 3; mg.beginPath(); mg.moveTo(px - 10, py); mg.lineTo(px + 10, py); mg.moveTo(px, py - 10); mg.lineTo(px, py + 10); mg.stroke(); mg.beginPath(); mg.arc(px, py, 14, 0, 7); mg.stroke(); }
  if (pingAnim >= 0) { const [px, py] = mapXY(pingPos[0], pingPos[1]); mg.strokeStyle = `rgba(77,255,143,${1 - pingAnim})`; mg.lineWidth = 3; mg.beginPath(); mg.arc(px, py, pingAnim * 400 / (MAP.x1 - MAP.x0) * MAP.w, 0, 7); mg.stroke(); }
  // sub
  const [sx, sy] = mapXY(RS.x, RS.z); mg.save(); mg.translate(sx, sy); const fx = -Math.sin(RS.yaw), fz = -Math.cos(RS.yaw); mg.rotate(Math.atan2(fz, fx)); mg.fillStyle = '#ffc21a'; mg.beginPath(); mg.moveTo(16, 0); mg.lineTo(-10, 9); mg.lineTo(-6, 0); mg.lineTo(-10, -9); mg.fill(); mg.restore();
  mg.fillStyle = '#e8f6fb'; mg.font = '700 20px Barlow'; mg.fillText(fmtD(-RS.y), sx + 18, sy - 12);
}
mapc.addEventListener('pointerdown', e => {
  const r = mapc.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width * MAP.w, py = (e.clientY - r.top) / r.height * MAP.h;
  const [x, z] = mapWorld(px, py); P.wp = [Math.round(x), Math.round(z)]; SFX.ui();
});
$('pingBtn').onclick = () => { P.ping++; SFX.ui(); };
$('wpClear').onclick = () => { P.wp = 0; SFX.ui(); };
$('mapClose').onclick = () => { standUp(); };
function openMap() { $('mapov').hidden = false; releaseLock(); }
function releaseLock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { } }

// ---------------- shop ----------------
function renderShop() {
  $('shopMoney').textContent = fmt$(S.m);
  $('shopList').innerHTML = [0, 7, 1, 2, 3, 4, 5, 6].map(i => {
    const k = UPK[i]; const lv = S.up[i] || 0, max = lv >= 4; const cost = max ? 0 : u.cost[lv];
    return `<div class="up"><div><h3>${u.name}</h3><p>${u.desc}</p><div class="pips">${[0, 1, 2, 3, 4].map(j => `<i class="${j <= lv ? 'on' : ''}"></i>`).join('')}</div><div class="nv">${u.fmt(u.vals[lv])}${max ? '' : ` → <b>${u.fmt(u.vals[lv + 1])}</b>`}</div></div>
      <button data-k="${i}" ${max || S.m < cost ? 'disabled' : ''}>${max ? 'MAXED' : fmt$(cost)}</button></div>`;
  }).join('');
}
$('shopList').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (!b || b.disabled) return; P.buy = [P.buy[0] + 1, +b.dataset.k]; SFX.ui(); });
$('shopX').onclick = () => closeShop();
function openShop() { P.shop = true; $('shop').hidden = false; renderShop(); releaseLock(); }
function closeShop() { P.shop = false; $('shop').hidden = true; }
function closeOverlays() { if (P.shop) closeShop(); else if (P.mode === 'nav') standUp(); else if (!$('winov').hidden) $('winov').hidden = true; }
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
      case 'ping': SFX.ping(); pingAnim = 0; pingPos = [S.pg[1], S.pg[2]]; blipT = tNow; for (const t of TREASURES) if (Math.hypot(t.x - S.pg[1], t.z - S.pg[2]) < 400) revealed.add(t.id); for (const L of LANDMARKS) if (Math.hypot(L.x - S.pg[1], L.z - S.pg[2]) < 600) discovered.add(L.id); break;
      case 'roar': SFX.roar(CTYPES[a] === 'levi'); chargeT = tNow; break;
      case 'fire': SFX.fire(); break;
      case 'zap': SFX.zap(); spark(a[0], a[1], a[2]); break;
      case 'kill': SFX.kill(); toast(`${CTYPE[CTYPES[a[0]]].name} destroyed  +${fmt$(a[1])}`, 'good'); break;
      case 'grab': SFX.grab(); toast(`Grabbed: ${TTYPE[TREASURES[a].type].name} — reel it in`, 'info'); break;
      case 'clack': SFX.clack(); if (a) toast('Nothing in the claw’s reach', 'bad'); break;
      case 'drop': SFX.clack(); toast('Treasure dropped!', 'bad'); break;
      case 'disc': { cloudDirty = 2; SFX.disc(); const L = LANDMARKS[a]; banner('DISCOVERED  ·  +' + fmt$(L.bonus), L.name.toUpperCase()); discovered.add(a); break; }
      case 'loot': { SFX.loot(); toast(`Stowed: ${TTYPE[TKEYS[a[0]]].name}  ·  ${fmt$(a[1])}`, 'good'); break; }
      case 'full': toast('No room in the storage hold — sell at the outpost or upgrade the hold', 'bad'); break;
      case 'dock': SFX.dock(); banner('OUTPOST 7', 'DOCKED'); break;
      case 'undock': SFX.seat(); break;
      case 'sell': cloudDirty = 2; SFX.cash(); toast(`Sold ${a[0]} item${a[0] > 1 ? 's' : ''}  +${fmt$(a[1])}`, 'good'); break;
      case 'buy': cloudDirty = 2; SFX.buy(); toast(`${UPG[UPK[a]].name} upgraded`, 'good'); if (P.shop) renderShop(); break;
      case 'nofunds': SFX.deny(); break;
      case 'lost': SFX.lost(); { const f = $('fade'); f.style.opacity = 1; setTimeout(() => f.style.opacity = 0, 2600); } if (P.mode !== 'walk') P.want = null; P.x = .4; P.z = 1.6; break;
      case 'win': SFX.win(); $('winov').hidden = false; releaseLock(); break;
      case 'obj': cloudDirty = 2; SFX.obj(); toast('Objective complete', 'good'); break;
      case 'restock': toast('The currents have shifted — new treasure lies on the seabed', 'info'); break;
    }
  }
}

// ---------------- player ----------------
function standUp() {
  const was = P.mode; P.want = null; $('mapov').hidden = true;
  const st = was === 'nav' ? SEAT.nav : was === 'claw' ? SEAT.claw : SEAT.pilot; P.x = st.x + (was === 'nav' ? -.2 : was === 'claw' ? -.7 : .2); P.z = st.z + (was === 'claw' ? 0 : 1.0); P.yaw = was === 'claw' ? -Math.PI / 2 : 0; P.cm = false; P.pitch = 0; P.view = 'inside'; SFX.seat();
}
function sit(which) { P.want = which; P.wantT = tNow; SFX.seat(); P.seatLook = 0; P.seatPitch = 0; if (which === 'nav') openMap(); }

let interact = null, patchSnd = 0;
function updatePlayer(dt) {
  const id = myId();
  const prevMode = P.mode;
  P.mode = S.pi === id ? 'pilot' : S.nv === id ? 'nav' : S.cw === id ? 'claw' : 'walk';
  if (P.mode !== 'pilot') P.cm = false;
  if (P.want && P.mode === 'walk' && tNow - P.wantT > 1.2) { const holder = P.want === 'pilot' ? S.pi : P.want === 'claw' ? S.cw : S.nv; if (holder && holder !== id) { toast('That seat is taken', 'bad'); P.want = null; if (!$('mapov').hidden) $('mapov').hidden = true; } }
  if (prevMode === 'nav' && P.mode !== 'nav') $('mapov').hidden = true;
  if (P.mode === 'nav' && prevMode !== 'nav') openMap();
  const act = ePressed || touch.actEdge; const held = K.KeyE || touch.act; ePressed = false; touch.actEdge = false;
  let mx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + touch.mx;
  let my = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) - touch.my;
  mx = clamp(mx, -1, 1); my = clamp(my, -1, 1);
  P.patch = -1; P.walk = 0; interact = null;
  if (P.shop) { if (act) closeShop(); P.inp = [0, 0, 0]; clickFire = false; return; }
  const vIn = (K.Space || touch.up ? 1 : 0) - (K.ShiftLeft || K.ShiftRight || K.KeyC || K.ControlLeft || touch.dn ? 1 : 0);
  P.ci = [0, 0, 0];
  if (P.mode === 'claw' || (P.mode === 'pilot' && P.cm)) {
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
    interact = { key: 'E', text: S.dk ? 'Leave the helm · Throttle to depart' : 'Leave the helm · G claw' };
    P.x = SEAT.pilot.x; P.z = SEAT.pilot.z;
  } else if (P.mode === 'nav') {
    P.inp = [0, 0, 0]; if (act) standUp(); P.x = SEAT.nav.x; P.z = SEAT.nav.z;
  } else {
    P.inp = [0, 0, 0];
    const sp = 3.3 * (1 - RS.fl * .5) * (K.ShiftLeft ? 1.35 : 1);
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    const l = Math.hypot(mx, my); const nx = l > 1 ? mx / l : mx, ny = l > 1 ? my / l : my;
    const p = collide({ x: P.x + (fx * ny + rx * nx) * sp * dt, z: P.z + (fz * ny + rz * nx) * sp * dt }, .3);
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
      if (near(SEAT.pilot.x, SEAT.pilot.z + .5, 1.3)) best = { type: 'pilot' };
      else if (near(SEAT.nav.x, SEAT.nav.z + .5, 1.3)) best = { type: 'nav' };
      else if (near(TERMINAL.x, TERMINAL.z, 1.6)) best = { type: 'term' };
      else if (near(SEAT.claw.x - .4, SEAT.claw.z, 1.2)) best = { type: 'claw' };
    }
    if (best) {
      if (best.type === 'leak') { interact = { key: 'E', text: held ? 'Patching…' : 'Hold to patch the leak', prog: best.prog }; if (held) { P.patch = best.id; patchSnd -= dt; if (patchSnd <= 0) { SFX.weld(); patchSnd = .09; } } }
      else if (best.type === 'pilot') { const h = S.pi; interact = { key: 'E', text: h ? `${crewName(h)} is piloting` : 'Take the helm' }; if (act && !h) sit('pilot'); }
      else if (best.type === 'nav') { const h = S.nv; const bot = h && h.startsWith('bot'); interact = { key: 'E', text: h && !bot ? `${crewName(h)} is navigating` : bot ? 'Take over navigation from Dan' : 'Navigator station' }; if (act && (!h || bot)) sit('nav'); }
      else if (best.type === 'term') { interact = { key: 'E', text: 'Upgrade terminal' }; if (act) openShop(); }
      else if (best.type === 'claw') { const h = S.cw; interact = { key: 'E', text: h ? `${crewName(h)} is on the claw` : 'Claw arm station' }; if (act && !h) sit('claw'); }
    }
  }
  clickFire = false;
}
function crewName(id) { if (id === myId()) return 'You'; if (id.startsWith('bot:')) return id.slice(4); const o = others().find(o => o.peer === id); return o ? String(o.presence.p.n || 'Crew').slice(0, 12) : 'Crew'; }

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
  // leaks
  const live = new Set();
  for (const l of S.lk) {
    live.add(l[0]); let m = lmodels.get(l[0]); if (!m) { m = makeLeak(l[1]); I.add(m.group); lmodels.set(l[0], m); }
    const patching = P.patch === l[0] || S.bt.some(b => b[6] && Math.hypot(b[1] - LEAK_SLOTS[l[1]][0], b[2] - LEAK_SLOTS[l[1]][2]) < 1.6) || others().some(o => o.presence.p.patch === l[0]);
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
    const seated = S.pi === c.id ? 'pilot' : S.nv === c.id ? 'nav' : S.cw === c.id ? 'claw' : null;
    const tx = seated ? SEAT[seated].x : +p.x || 0, tz = seated ? SEAT[seated].z : +p.z || 0, ty = seated ? (seated === 'claw' ? -Math.PI / 2 : 0) : +p.yaw || 0;
    if (!a.init) { a.x = tx; a.z = tz; a.yaw = ty; a.init = true; }
    a.x = damp(a.x, tx, 12, dt); a.z = damp(a.z, tz, 12, dt); a.yaw += angDiff(a.yaw, ty) * Math.min(1, dt * 12);
    a.m.position.set(a.x + (seated === 'claw' ? -.12 : 0), seated ? .05 : 0, a.z + (seated && seated !== 'claw' ? .12 : 0)); a.m.rotation.y = a.yaw; poseDiver(a.m, { walk: seated ? 0 : +p.walk || 0, seated: !!seated, patch: p.patch >= 0, dt, t });
  });
  for (const b of S.bt) {
    const id = 'bot:' + b[0]; const col = b[0] === 'Helena' ? '#c77dff' : '#3ddcd0'; const a = avatar(id, b[0], col); seen.add(id);
    if (!a.init) { a.x = b[1]; a.z = b[2]; a.yaw = b[3]; a.init = true; }
    a.x = damp(a.x, b[1], 10, dt); a.z = damp(a.z, b[2], 10, dt); a.yaw += angDiff(a.yaw, b[3]) * Math.min(1, dt * 10);
    a.m.position.set(a.x, b[5] ? .05 : 0, a.z + (b[5] ? .12 : 0)); a.m.rotation.y = a.yaw; poseDiver(a.m, { walk: b[4], seated: !!b[5], patch: !!b[6], dt, t });
  }
  for (const [id, a] of avatars) if (!seen.has(id)) { I.remove(a.m); avatars.delete(id); }
  // creatures
  const cl = new Set();
  for (const c of S.cr) {
    cl.add(c[0]); const type = CTYPES[c[1]]; let m = cmodels.get(c[0]);
    if (!m) { const g = makeCreature(type); scene.add(g); m = { g, x: c[2], y: c[3], z: c[4], yaw: c[5], hp: c[7], dead: 0 }; cmodels.set(c[0], m); if (m.g.userData.segs) for (const s of m.g.userData.segs) s.p.set(c[2] - Math.sin(c[5]) * -1, c[3], c[4]); }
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
  pingAnim = pingAnim >= 0 ? (pingAnim + dt * .5 > 1 ? -1 : pingAnim + dt * .5) : -1;
}

// ---------------- camera ----------------
const camLocal = new THREE.Vector3(.4, 1.62, 1.6); let camYaw = 0, camPitch = 0;
const chasePos = new THREE.Vector3();
function updateCamera(dt, t) {
  const m = SUB.group.matrixWorld;
  hands.visible = playing && P.mode === 'walk' && !P.shop;
  if (!playing) {
    const cx = RS.x + Math.sin(t * .07) * 34, cz = RS.z + Math.cos(t * .07) * 34 + 6, cy = RS.y + 5 + Math.sin(t * .11) * 3;
    camera.position.set(cx, cy, cz); camera.lookAt(RS.x, RS.y + 1.5, RS.z); camera.fov = 60; camera.updateProjectionMatrix(); return;
  }
  if (P.mode === 'claw' || (P.mode === 'pilot' && P.cm)) {
    const hw = CLAWM.head.position; const yaw = RS.yaw + P.orbit; const dist = 10 - P.seatPitch * 4, h = 3.5 + P.seatPitch * 7;
    let tx = hw.x + Math.sin(yaw) * dist, tz = hw.z + Math.cos(yaw) * dist, ty = hw.y + h; ty = Math.min(Math.max(ty, terrainH(tx, tz) + 1.5), -1.5);
    if (!cam.init || chasePos.distanceTo(tmpV.set(tx, ty, tz)) > 60) chasePos.set(tx, ty, tz);
    chasePos.x = damp(chasePos.x, tx, 6, dt); chasePos.y = damp(chasePos.y, ty, 6, dt); chasePos.z = damp(chasePos.z, tz, 6, dt);
    camera.position.copy(chasePos).add(tmpV.set((Math.random() - .5) * shake * .3, (Math.random() - .5) * shake * .3, 0)); camera.lookAt(hw.x, hw.y - 1.4, hw.z);
    camera.fov = damp(camera.fov, 68, 4, dt); camera.updateProjectionMatrix(); cam.init = true; return;
  }
  if (P.mode === 'pilot' && P.view === 'chase') {
    const yaw = RS.yaw + P.orbit + (S.dk ? 2.5 : 0); const dist = 26, h = 7 + P.seatPitch * -12;
    let tx = RS.x + Math.sin(yaw) * dist, tz = RS.z + Math.cos(yaw) * dist; let ty = RS.y + h;
    ty = Math.max(ty, terrainH(tx, tz) + 4, terrainH(tx + 5, tz) + 4, terrainH(tx - 5, tz) + 4, terrainH(tx, tz + 5) + 4, terrainH(tx, tz - 5) + 4);
    { const ox = tx - OUTPOST.x, oz = tz - OUTPOST.z, od = Math.hypot(ox, oz); if (od < 26) { tx = OUTPOST.x + ox / od * 26; tz = OUTPOST.z + oz / od * 26; } }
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
  else { tx = P.x; ty = 1.62 + Math.sin(P.bob) * .035 * Math.min(1, P.walk); tz = P.z; tyaw = P.yaw; tpitch = P.pitch; }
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
  scene.fog.color.copy(fogC); scene.fog.density = lerp(.0085, .0115, smooth(0, 1500, d));
  U.fogC.value.copy(fogC); U.fogD.value = scene.fog.density;
  const sh = 1 - smooth(0, 280, d);
  hemi.intensity = .2 + .6 * sh; sun.intensity = 1.0 * (1 - smooth(0, 180, d));
  scene.environmentIntensity = lerp(.05, .35, sh);
  U.caus.value = 1 - smooth(20, 130, d); U.ray.value = 1 - smooth(8, 130, d); U.surf.value = 1 - smooth(40, 200, d);
  topC.copy(fogC).lerp(new THREE.Color(0x9fe8ff), .55 * sh); botC.copy(fogC).multiplyScalar(.35);
  W.sky.material.uniforms.uTop.value.copy(topC); W.sky.material.uniforms.uBot.value.copy(botC); W.sky.material.uniforms.uSun.value = sh;
  bloom.strength = lerp(.6, 1.0, smooth(100, 2000, d));
  U.sub.value.set(RS.x, RS.y, RS.z); U.subI.value = smooth(50, 600, -RS.y) * (.7 + (S.up[2] || 0) * .12);
  { const dk = smooth(60, 700, d); SUB.belly.intensity = 1300 * dk * (.8 + S.up[2] * .15); SUB.belly.visible = dk > .01; }
  SUB.coneMat.uniforms.uI.value = (.03 + smooth(25, 220, d) * 1.1) * (.8 + S.up[2] * .12);
  W.update(t, dt, camera, d); W.updateChunks(camera.position, 1);
  grade.uniforms.uT.value = t;
  hurt = Math.max(0, hurt - dt * 1.2); grade.uniforms.uHurt.value = hurt + (S.lk.length ? .15 + .1 * Math.sin(t * 6) : 0) * (playing ? 1 : 0);
  const camLY = playing && P.mode !== 'chase' ? camLocal.y : 99; const under = playing && !(P.mode === 'pilot' && P.view === 'chase') && camLY < RS.fl * 2.7 ? 1 : 0;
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
  const z = zoneOf(depth); if (z !== zoneShown) { if (zoneShown >= 0 && z > zoneShown) banner(`ENTERING · ${ZONES[z].d} m`, ZONES[z].name.toUpperCase()); zoneShown = z; }
  if (tNow - lastBanner > 3.2) $('banner').classList.remove('on');
  // depth gauge
  const LG = Math.log(1 + 11500), lg = v => Math.log(1 + v) / LG * 100; $('drate').style.top = clamp(lg(rating), 0, 100) + '%'; $('dme').style.top = clamp(lg(depth), 0, 100) + '%';
  $('dval').textContent = fmtD(depth); $('dval').style.color = depth > rating ? '#ff6b6b' : '';
  // markers (pilot only)
  let mi = 0;
  const clawing = P.mode === 'claw' || (P.mode === 'pilot' && P.cm);
  const showMk = P.mode === 'pilot' && !clawing;
  const mk = (x, y, z, color, label, sub) => {
    tmpV.set(x, y, z); const dist = tmpV.distanceTo(camera.position); tmpV.project(camera);
    let sx = tmpV.x, sy = tmpV.y; const behind = tmpV.z > 1; if (behind) { sx = -sx; sy = -sy; }
    const edge = behind || Math.abs(sx) > .92 || Math.abs(sy) > .85; if (edge) { const s = Math.max(Math.abs(sx) / .92, Math.abs(sy) / .85); sx /= s; sy /= s; }
    const e = marker(mi++); e.style.display = ''; e.style.left = ((sx + 1) / 2 * innerWidth) + 'px'; e.style.top = ((1 - sy) / 2 * innerHeight) + 'px'; e.style.color = color;
    const html = `${diamond(color)}${label ? `<span>${label}</span>` : ''}<span style="color:#cfe9f3;font-weight:600">${Math.round(dist)} m${sub ? ' · ' + sub : ''}</span>`; if (e._h !== html) { e.innerHTML = html; e._h = html; }
  };
  if (showMk) {
    if (Math.hypot(RS.x - DOCK.x, RS.z - DOCK.z) > 40) mk(DOCK.x, DOCK.y + 4, DOCK.z, '#5fe3ff', 'OUTPOST', S.cg.length ? 'sell' : '');
    if (S.wp) mk(S.wp[0], terrainH(S.wp[0], S.wp[1]) + 6, S.wp[1], '#ffffff', 'WAYPOINT');
    const list = []; const got = new Set(S.got);
    for (const id of revealed) { if (got.has(id)) continue; const tr = TREASURES[id]; const d = Math.hypot(tr.x - RS.x, tr.z - RS.z); if (d < 900) list.push([d, tr]); }
    list.sort((a, b) => a[0] - b[0]); list.slice(0, 5).forEach(([, tr], i) => mk(tr.x, tr.y + 1, tr.z, tr.type === 'heart' ? '#ff3d6e' : '#ffc21a', i === 0 || tr.type === 'heart' ? TTYPE[tr.type].name : '', ''));
    for (const c of S.cr) if (c[6] === 2) mk(c[2], c[3], c[4], '#ff4b4b', 'INCOMING', '');
  }
  if (clawing && RS.clawW) {
    const hw = RS.clawW, got = new Set(S.got), list = [];
    for (const t of TREASURES) { if (got.has(t.id)) continue; if (Math.abs(t.x - hw.x) > 45 || Math.abs(t.z - hw.z) > 45) continue; const p = tpos(S, t.id); const d = Math.hypot(p[0] - hw.x, p[1] + .7 - hw.y, p[2] - hw.z); if (d < 45) list.push([d, t, p]); }
    list.sort((a, b) => a[0] - b[0]);
    list.slice(0, 4).forEach(([d, t, p], i) => { const inR = d < 3.8; tmpV.set(p[0], p[1] + 1.2, p[2]); const e = marker(mi++); tmpV.project(camera); if (tmpV.z > 1) { e.style.display = 'none'; return; } e.style.display = ''; e.style.left = ((tmpV.x + 1) / 2 * innerWidth) + 'px'; e.style.top = ((1 - tmpV.y) / 2 * innerHeight) + 'px'; const c = inR ? '#4dff8f' : '#ffc21a'; e.style.color = c; const html = `${diamond(c)}<span>${inR ? 'IN REACH — GRAB' : TTYPE[t.type].name}</span><span style="color:#cfe9f3">${d.toFixed(1)} m · ${fmt$(t.value)} · ${TSIZE[t.type] || 1} sp</span>`; if (e._h !== html) { e.innerHTML = html; e._h = html; } });
  }
  for (let i = mi; i < markerPool.length; i++) markerPool[i].style.display = 'none';
  $('cross').className = P.mode === 'pilot' && P.view === 'inside' && !clawing ? 'aim' : ''; $('cross').style.display = P.mode === 'nav' ? 'none' : '';
  // prompt
  const pr = $('prompt');
  if (interact && !P.shop) { pr.hidden = false; $('pk').textContent = isTouch ? 'USE' : interact.key; $('pt').textContent = interact.text; $('pfill').style.width = interact.prog !== undefined ? (interact.prog * 100) + '%' : '0'; } else pr.hidden = true;
  hudT -= dt; if (hudT > 0) return; hudT = .12;
  const o = OBJ[S.ob]; $('objT').textContent = o.t + (o.c ? ` (${Math.min(S.st[o.c], o.n)} / ${o.n})` : ''); $('objH').textContent = o.h;
  $('money').textContent = fmt$(S.m); $('cargo').textContent = `${holdUsed(S.cg)}/${UPG.cargo.vals[S.up[5]]}`;
  $('dzone').textContent = ZONES[zoneOf(depth)].name + ' · ' + Math.round(atm(depth)).toLocaleString('en-GB') + ' atm'; $('dchipT').textContent = fmtD(depth); $('dchipT').style.color = depth > rating ? '#ff6b6b' : '';
  $('flood').style.width = (S.fl * 100) + '%'; $('floodT').textContent = Math.round(S.fl * 100) + '%'; $('floodT').style.color = S.fl > .5 ? '#ff6b6b' : '';
  const al = [];
  if (S.lk.length) al.push(['Hull breach! ' + (S.lk.length > 1 ? `${S.lk.length} leaks` : 'Patch the leak'), '']);
  if (depth > rating) al.push(['Pressure critical — ascend', '']);
  if (S.cr.some(c => c[6] === 2) || tNow - chargeT < 3) al.push(['Creature detected!', '']);
  if (S.fl > .5) al.push(['Flooding ' + Math.round(S.fl * 100) + '%', '']);
  if (depth > rating * .85 && depth <= rating) al.push(['Hull stress ' + Math.round(depth / rating * 100) + '%', 'warn']);
  if (holdUsed(S.cg) >= UPG.cargo.vals[S.up[5]]) al.push(['Storage hold full — return to sell', 'warn']);
  const ah = al.map(([t, c]) => `<div class="alert ${c}"><svg width="16" height="16" viewBox="0 0 20 20"><path d="M10 2l9 16H1z" fill="#fff"/><path d="M10 8v4M10 14.5v.5" stroke="#b01018" stroke-width="2.2" stroke-linecap="round"/></svg>${t}</div>`).join('');
  if ($('alerts')._h !== ah) { $('alerts').innerHTML = ah; $('alerts')._h = ah; }
  // crew
  const rows = [];
  crewList().forEach((c, i) => { const role = S.pi === c.id ? 'Pilot' : S.nv === c.id ? 'Navigator' : (c.p.patch >= 0 ? 'Repairing' : ''); rows.push([c.me ? (P.name + ' (you)') : String(c.p.n || 'Crew').slice(0, 12), CREW_COLORS[i], role]); });
  for (const b of S.bt) rows.push([b[0] + ' · AI', b[0] === 'Helena' ? '#c77dff' : '#3ddcd0', b[5] ? 'Navigator' : b[6] ? 'Repairing' : '']);
  const esc = s => s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const ch = rows.map(([n, c, r]) => `<div class="cm"><i style="background:${c};color:${c}"></i>${esc(n)}${r ? ` <em>${r}</em>` : ''}</div>`).join('');
  if ($('crew')._h !== ch) { $('crew').innerHTML = ch; $('crew')._h = ch; }
  // pilot info
  let pi = '';
  const clawing2 = P.mode === 'claw' || (P.mode === 'pilot' && P.cm);
  if (clawing2) { const cable = UPG.claw.vals[S.up[6]], out = Math.max(0, CLAW.rest[1] - S.cl[1]); const h = S.cl[4]; pi = `Cable ${out.toFixed(0)} / ${cable} m · ${h >= 0 ? 'Holding ' + TTYPE[TREASURES[h].type].name + ' (' + (TSIZE[TREASURES[h].type] || 1) + ' space' + ((TSIZE[TREASURES[h].type] || 1) > 1 ? 's' : '') + ')' + ' — reel up to stow' : (isTouch ? '▼ lower · ▲ raise · GRAB' : 'Shift lower · Space raise · Click grab')}`; }
  else if (P.mode === 'pilot') pi = S.dk ? 'Docked · throttle to depart' : `${Math.abs(S.sub[4]).toFixed(1)} m/s · ${S.sub[6] < -.5 ? '↓' : S.sub[6] > .5 ? '↑' : ''}${Math.abs(S.sub[6]).toFixed(0)} m/s · ${isTouch ? 'VIEW' : 'V'} outside · ${isTouch ? 'CLAW' : 'G'} claw`;
  else if (S.dk) pi = 'Docked at Outpost 7';
  $('pilotInfo').textContent = pi;
  $('netchip').textContent = NET.status === 'online' ? `Crew “${NET.code}” · ${crewList().length} aboard${NET.host ? ' · host' : ''}` : NET.status === 'connecting' ? 'Connecting…' : 'Solo';
  const seatedCtl = P.mode === 'pilot' || P.mode === 'claw';
  $('bView').style.visibility = P.mode === 'pilot' && !clawing2 ? 'visible' : 'hidden'; $('bFire').style.visibility = seatedCtl ? 'visible' : 'hidden'; $('bFire').textContent = clawing2 ? 'GRAB' : 'FIRE';
  $('bClaw').style.visibility = P.mode === 'pilot' ? 'visible' : 'hidden'; $('bClaw').textContent = P.cm ? 'HELM' : 'CLAW';
  $('bUp').style.visibility = $('bDn').style.visibility = seatedCtl ? 'visible' : 'hidden';
  if (P.shop) $('shopMoney').textContent = fmt$(S.m);
}

// ---------------- loop ----------------
let last = performance.now(), lastW = null;
function adopt(w) {
  if (!w || w === lastW) return; lastW = w;
  const first = !S._adopted; S = Object.assign({}, w); S._adopted = true;
  if (!S.ev) S.ev = []; if (!S.bt) S.bt = []; if (!S.st) S.st = newState().st;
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
      hostStep(S, dt, crewList());
    } else { wasHost = false; adopt(hostWorld()); }
    handleEvents(); updatePlayer(dt);
    if (NET.room) {
      let w = null; if (NET.host) { w = pack(S); delete w._adopted; let s = JSON.stringify(w); if (s.length > 3300) { w.ev = w.ev.slice(-4); w.sh = w.sh.slice(-3); } }
      publish(myPresence(), w);
    }
  }
  syncRender(dt, tNow); updateCamera(dt, tNow); updateEnv(dt, tNow);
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
$('crewcode').value = saved.c || 'main';
$('reset').onclick = () => { if ($('reset').dataset.sure) { wipeSave(); S = newState(); S = applySave(S, { v: 3, m: 0, up: [], ob: 0, st: {}, disc: [], gen: 0, got: [] }); if (CLOUD.user) saveCloud(saveData(S)).catch(() => { }); $('reset').textContent = 'Progress reset'; } else { $('reset').dataset.sure = 1; $('reset').textContent = 'Tap again to confirm reset'; } };
$('dive').onclick = () => {
  initAudio(); SFX.dock();
  P.name = ($('callsign').value.trim() || 'Diver').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 12) || 'Diver';
  const code = ($('crewcode').value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'main').slice(0, 16);
  try { localStorage.setItem('pressure-prefs', JSON.stringify({ n: P.name, c: code })); } catch (e) { }
  $('title').hidden = true; $('hud').hidden = false; if (isTouch) $('touch').hidden = false; playing = true; P.since = Date.now(); NET.since = P.since;
  P.x = .4; P.z = 1.6; P.yaw = 0; camLocal.set(P.x, 1.62, P.z);
  banner('DSV KESTREL · OUTPOST 7', 'WELCOME ABOARD');
  if (!isTouch) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } }
  connect(code, () => { });
};
// ---------------- Google sign-in + cloud saves ----------------
let cloudT = 30, cloudDirty = -1, prefsName = !!saved.n;
function setNote() { $('saveNote').textContent = CLOUD.user ? 'Progress saves to your Google account.' : CLOUD.enabled ? 'Not signed in — progress only saves on this device.' : ''; }
async function cloudSaveNow() { if (!CLOUD.user || !playing || !NET.host || S.own !== SAVE.owner) return; try { await saveCloud(saveData(S)); } catch (e) { console.warn('cloud save failed', e); } }
if (CLOUD.enabled) {
  $('acct').hidden = false; setNote();
  $('gbtn').onclick = async () => { try { await signIn(); } catch (e) { $('saveNote').textContent = 'Sign-in failed — ' + (e && e.code ? e.code : 'try again'); } };
  $('gout').onclick = () => signOut();
  onUser(async u => {
    if (playing) return;
    $('gbtn').hidden = !!u; $('gout').hidden = !u; $('acctT').textContent = u ? 'Signed in as ' + (u.displayName || u.email || 'diver') : '';
    SAVE.key = u ? 'pressure-save-v3-' + u.uid : 'pressure-save-v3'; SAVE.owner = u ? u.uid : 'local';
    let best = readLocal();
    if (u) { try { const c = await loadCloud(); if (c && (!best || (c.ts || 0) >= (best.ts || 0))) best = c; } catch (e) { console.warn('cloud load failed', e); } }
    S = newState(); if (best) applySave(S, best); S.own = SAVE.owner;
    if (u && !prefsName && u.displayName) $('callsign').value = u.displayName.split(' ')[0].slice(0, 12);
    setNote();
  });
  $('dive').disabled = true; $('dive').style.opacity = .5; const enable = () => { $('dive').disabled = false; $('dive').style.opacity = ''; };
  onUser(() => enable()); setTimeout(enable, 6000);
  initCloud().then(ok => { if (!ok) { enable(); $('acct').hidden = true; setNote(); } });
}
addEventListener('visibilitychange', () => { if (document.hidden && playing) { saveState(S); cloudSaveNow(); } });
addEventListener('pagehide', () => { if (playing) saveState(S); });
function cloudTick(dt) {
  if (!CLOUD.user || !playing) return;
  cloudT -= dt; if (cloudDirty >= 0) cloudDirty -= dt;
  if (cloudT <= 0 || (cloudDirty >= 0 && cloudDirty < 0.05)) { cloudT = 30; cloudDirty = -1; cloudSaveNow(); }
}
// boot
try {
  buildMapBg();
  clearInterval(window.__bootT); $('bootfill').style.width = '100%';
  requestAnimationFrame(frame);
  setTimeout(() => { $('boot').style.opacity = 0; setTimeout(() => $('boot').remove(), 800); $('title').hidden = false; }, 250);
} catch (e) { bootMsg('Could not start: ' + e.message); throw e; }
// debug handle (used for automated checks)
window.__pressure = { get S() { return S; }, set S(v) { S = v; }, P, RS, NET, revealed, get playing() { return playing; }, SUB, camera };
window.__pressure.W = W; window.__pressure.scene = scene; window.__pressure.bloom = bloom; window.__pressure.THREE = THREE; window.__pressure.renderer = renderer; window.__pressure.TREASURES = TREASURES; window.__pressure.LANDMARKS = LANDMARKS; window.__pressure.openShop = openShop;
