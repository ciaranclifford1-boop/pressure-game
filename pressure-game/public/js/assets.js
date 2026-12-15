// Procedural textures and models: submarine, divers, creatures, treasures
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SUBI, SEAT, LEAK_SLOTS, HOLO, CLAW, TTYPE, STATION, TURRETS, turretBaseYaw, COLL } from './util.js';

// ---------- textures ----------
function cv(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
function tex(c, { srgb = true, rep = null } = {}) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t;
}
function speckle(g, w, h, n, base, spread, a) {
  for (let i = 0; i < n; i++) { const v = base + Math.random() * spread | 0; g.fillStyle = `rgba(${v},${v + 4},${v + 8},${a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
}
function grime(g, w, h, n, a) { for (let i = 0; i < n; i++) { const r = Math.random() * w * 0.07 + 4; const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, `rgba(10,12,10,${Math.random() * a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(Math.random() * w, Math.random() * h); g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); } }
function rivet(g, x, y) { g.fillStyle = 'rgba(15,18,22,.8)'; g.beginPath(); g.arc(x + 1, y + 1, 3.2, 0, 7); g.fill(); g.fillStyle = 'rgba(200,210,220,.55)'; g.beginPath(); g.arc(x - .5, y - .5, 2.2, 0, 7); g.fill(); }

export const T = {};
export function makeTextures() {
  const panelC = cv(512, 512, (g, w, h) => {
    g.fillStyle = '#76818b'; g.fillRect(0, 0, w, h); speckle(g, w, h, 6000, 90, 70, .12); grime(g, w, h, 70, .22);
    const plates = [[0, 0, 256, 256], [256, 0, 256, 170], [256, 170, 256, 342], [0, 256, 256, 256]];
    for (const [x, y, pw, ph] of plates) {
      g.strokeStyle = 'rgba(16,20,24,.9)'; g.lineWidth = 5; g.strokeRect(x + 2, y + 2, pw - 4, ph - 4);
      g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 2; g.strokeRect(x + 7, y + 7, pw - 14, ph - 14);
      for (let i = 16; i < pw - 8; i += 26) { rivet(g, x + i, y + 13); rivet(g, x + i, y + ph - 13); }
      for (let j = 40; j < ph - 30; j += 26) { rivet(g, x + 13, y + j); rivet(g, x + pw - 13, y + j); }
    }
    g.fillStyle = 'rgba(255,190,40,.85)'; g.font = 'bold 20px sans-serif'; g.fillText('P-07', 290, 220);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(30, 300, 120, 6);
  });
  T.panel = tex(panelC, { rep: [0.5, 0.5] });
  T.panelBox = tex(panelC, { rep: [1, 1] });
  T.floor = tex(cv(256, 256, (g, w, h) => {
    g.fillStyle = '#30353a'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) {
      g.save(); g.translate(x + 8 + ((y / 16) % 2) * 8, y + 8); g.rotate(((x + y) / 16) % 2 ? .8 : -.8);
      g.fillStyle = 'rgba(150,160,170,.55)'; g.fillRect(-6, -1.6, 12, 3.2); g.restore();
    }
    grime(g, w, h, 40, .35); g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
  }), { rep: [0.6, 0.6] });
  T.hazard = tex(cv(256, 64, (g, w, h) => {
    g.fillStyle = '#f2b705'; g.fillRect(0, 0, w, h); g.fillStyle = '#16181a';
    for (let x = -64; x < w + 64; x += 48) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 24, h); g.lineTo(x + 24 + h, 0); g.lineTo(x + h, 0); g.fill(); }
    grime(g, w, h, 20, .3);
  }), { rep: [1, 1] });
  T.hull = tex(cv(1024, 1024, (g, w, h) => {
    g.fillStyle = '#f0b30a'; g.fillRect(0, 0, w, h); speckle(g, w, h, 9000, 160, 60, .06); grime(g, w, h, 140, .18);
    // bottom (u .38-.62) dark band
    g.fillStyle = '#2b2f33'; g.fillRect(w * .4, 0, w * .2, h);
    g.fillStyle = '#9b2a20'; g.fillRect(w * .38, 0, w * .02, h); g.fillRect(w * .6, 0, w * .02, h);
    // panel seams
    g.strokeStyle = 'rgba(60,40,0,.55)'; g.lineWidth = 3;
    for (let x = 0; x < w; x += w / 8) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 60; y < h; y += 120) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let y = 60; y < h; y += 120) for (let x = 10; x < w; x += 22) { g.fillStyle = 'rgba(80,50,0,.6)'; g.beginPath(); g.arc(x, y + 8, 2, 0, 7); g.fill(); }
    // hazard band near tail (bottom of canvas = tail)
    for (const y0 of [h - 150]) {
      g.save(); g.beginPath(); g.rect(0, y0, w, 46); g.clip(); g.fillStyle = '#16181a';
      for (let x = -60; x < w + 60; x += 40) { g.beginPath(); g.moveTo(x, y0 + 46); g.lineTo(x + 20, y0 + 46); g.lineTo(x + 66, y0); g.lineTo(x + 46, y0); g.fill(); }
      g.restore();
    }
    // names on both sides
    for (const u of [.25, .75]) {
      g.save(); g.translate(w * u, h * .55); g.rotate(u < .5 ? Math.PI / 2 : -Math.PI / 2);
      g.fillStyle = '#16181a'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.fillText('DSV KESTREL', 0, 0);
      g.font = 'bold 120px sans-serif'; g.fillText('07', 0, 170); g.restore();
    }
  }));
  T.stone = tex(cv(256, 256, (g, w, h) => {
    g.fillStyle = '#5d6a66'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, 60, 80, .25); grime(g, w, h, 50, .4);
    g.strokeStyle = 'rgba(20,30,28,.7)'; g.lineWidth = 3;
    for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (y / 64 % 2) * 64; x < w; x += 128) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 64); g.stroke(); } }
    g.fillStyle = 'rgba(70,140,90,.35)'; for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * 14, 0, 7); g.fill(); }
  }), { rep: [1, 1] });
  T.crate = tex(cv(256, 256, (g, w, h) => {
    g.fillStyle = '#2a2f33'; g.fillRect(0, 0, w, h); speckle(g, w, h, 3000, 40, 40, .3);
    g.strokeStyle = '#ffcf3d'; g.lineWidth = 14; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#ffcf3d'; g.save(); g.translate(w / 2, h / 2);
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillRect(-9, -52, 18, 22); }
    g.beginPath(); g.arc(0, 0, 36, 0, 7); g.fill(); g.fillStyle = '#2a2f33'; g.beginPath(); g.arc(0, 0, 16, 0, 7); g.fill(); g.restore();
  }));
  T.glow = tex(cv(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }));
  T.sys = tex(cv(512, 256, (g, w, h) => {
    g.fillStyle = '#04141c'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(80,220,255,.35)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = '#5fe3ff'; g.lineWidth = 3; g.beginPath();
    for (let x = 0; x < w; x += 4) g.lineTo(x, 150 + Math.sin(x * .05) * 30 + Math.sin(x * .13) * 12); g.stroke();
    g.fillStyle = '#5fe3ff'; g.font = 'bold 22px monospace'; g.fillText('BALLAST  72%', 16, 32); g.fillText('O2  98.4', 300, 32);
    g.fillStyle = '#ffc21a'; for (let i = 0; i < 8; i++) g.fillRect(20 + i * 58, 220 - i * 6 - Math.random() * 30, 40, 30 + i * 6);
  }));
  T.term = tex(cv(512, 384, (g, w, h) => {
    g.fillStyle = '#0b1310'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffc21a'; g.font = 'bold 40px sans-serif'; g.fillText('UPGRADE BAY', 28, 60);
    g.fillStyle = 'rgba(255,194,26,.25)'; g.fillRect(28, 76, w - 56, 3);
    const items = ['HULL', 'ENGINES', 'LIGHTS', 'CANNON', 'PUMPS', 'CARGO'];
    g.font = 'bold 26px sans-serif';
    items.forEach((t, i) => { g.fillStyle = '#9fffcf'; g.fillText(t, 28, 126 + i * 42); for (let k = 0; k < 4; k++) { g.fillStyle = k < (i % 3) + 1 ? '#3ddc84' : 'rgba(61,220,132,.2)'; g.fillRect(260 + k * 52, 104 + i * 42, 40, 24); } });
    g.fillStyle = '#ffc21a'; g.font = 'bold 22px sans-serif'; g.fillText('PRESS [E] TO ACCESS', 28, 370);
  }));
  T.depthGauge = tex(cv(256, 256, (g, w, h) => {
    g.fillStyle = '#050d12'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffb02e'; g.lineWidth = 6; g.beginPath(); g.arc(128, 140, 92, Math.PI * .8, Math.PI * 2.2); g.stroke();
    for (let i = 0; i <= 10; i++) { const a = Math.PI * .8 + i * Math.PI * .14; g.beginPath(); g.moveTo(128 + Math.cos(a) * 80, 140 + Math.sin(a) * 80); g.lineTo(128 + Math.cos(a) * 92, 140 + Math.sin(a) * 92); g.stroke(); }
    g.fillStyle = '#ffb02e'; g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.fillText('PRESSURE', 128, 230);
  }));
  return T;
}

// ---------- materials ----------
export const M = {};
function std(o) { return new THREE.MeshStandardMaterial(o); }
export function makeMaterials() {
  M.wall = std({ map: T.panel, color: 0xb4c0cc, roughness: .55, metalness: .55, fog: false });
  M.wallBox = std({ map: T.panelBox, color: 0xa9b4c0, roughness: .55, metalness: .55, fog: false });
  M.floor = std({ map: T.floor, color: 0xffffff, roughness: .7, metalness: .6, fog: false });
  M.dark = std({ color: 0x23292f, roughness: .5, metalness: .7, fog: false });
  M.darker = std({ color: 0x14181c, roughness: .6, metalness: .5, fog: false });
  M.yellow = std({ color: 0xf2b705, roughness: .45, metalness: .25, fog: false });
  M.red = std({ color: 0xa8231b, roughness: .45, metalness: .3, fog: false });
  M.pipeRed = std({ color: 0x8e2a20, roughness: .4, metalness: .6, fog: false });
  M.pipe = std({ color: 0x6c757d, roughness: .35, metalness: .85, fog: false });
  M.copper = std({ color: 0xb06a3b, roughness: .35, metalness: .9, fog: false });
  M.leather = std({ color: 0x3b2a22, roughness: .8, metalness: 0, fog: false });
  M.hazard = std({ map: T.hazard, roughness: .5, metalness: .2, fog: false });
  M.glass = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: .1, roughness: .02, metalness: 1, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide });
  M.lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.5, 1.7), fog: false });
  M.lampCool = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.4, 3.2), fog: false });
  M.lampRed = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, .3, .2), fog: false });
  M.hullPaint = std({ map: T.hull, roughness: .42, metalness: .3, envMapIntensity: 1.2 });
  M.hullDark = std({ color: 0x24292e, roughness: .45, metalness: .7, envMapIntensity: 1 });
  M.hullYellow = std({ color: 0xf0b30a, roughness: .42, metalness: .3, envMapIntensity: 1.2 });
  M.stone = std({ map: T.stone, color: 0x9fb2ac, roughness: .95, metalness: 0 });
  return M;
}
const screenMat = (t, k = 1.5) => new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(k, k, k), fog: false, toneMapped: true });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (r1, r2, h, m, seg = 16) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
function at(o, x, y, z, rx = 0, ry = 0, rz = 0) { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; }

function wallGeo(xa, xb, h, holes) {
  const s = new THREE.Shape(); s.moveTo(xa, 0); s.lineTo(xb, 0); s.lineTo(xb, h); s.lineTo(xa, h); s.closePath();
  for (const o of holes) {
    const p = new THREE.Path();
    if (o.r) p.absarc(o.x, o.y, o.r, 0, Math.PI * 2, true);
    else { const r = o.rad ?? .18, x = o.x - o.w / 2, y = o.y - o.h / 2, w = o.w, hh = o.h; p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r); p.lineTo(x + w, y + hh - r); p.quadraticCurveTo(x + w, y + hh, x + w - r, y + hh); p.lineTo(x + r, y + hh); p.quadraticCurveTo(x, y + hh, x, y + hh - r); p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y); }
    s.holes.push(p);
  }
  return new THREE.ShapeGeometry(s, 24);
}

// ---------- submarine ----------
export function buildSub() {
  const sub = new THREE.Group(); sub.name = 'sub';
  const I = new THREE.Group(); sub.add(I);
  const R = { group: sub, interior: I, crates: [], props: [], spots: [], navLights: [], beacons: [], screens: {} };
  const { hw, h, z0, z1 } = SUBI;
  // ================= interior =================
  // every solid prop registers a collision box here, so what you see is exactly what you bump into
  COLL.length = 0; const col = (x0, x1, z0, z1) => COLL.push([x0, x1, z0, z1]);
  const pad = std({ map: T.panelBox, color: 0x5a6672, roughness: .75, metalness: .35, fog: false });
  const trim = std({ color: 0x2c333a, roughness: .45, metalness: .8, fog: false });
  const ledC = new THREE.MeshBasicMaterial({ color: new THREE.Color(.08, .55, .75), fog: false });
  const ledW = new THREE.MeshBasicMaterial({ color: new THREE.Color(.95, .7, .4), fog: false });
  const signTex = (txt, w, h, bg, fg, font) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = Math.max(4, h * .06); g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const sign = (txt, w, h, x, y, z, ry, bg = '#141414', fg = '#ffc21a') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTex(txt, 1024, Math.round(1024 * h / w), bg, fg, `800 ${Math.round(1024 * h / w * .58)}px Barlow, Arial, sans-serif`), color: new THREE.Color(1.35, 1.35, 1.35), fog: false })); at(m, x, y, z, 0, ry); I.add(m); return m; };
  // floor: dark deck plates with a bright centre walkway grating and LED edge strips
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, z1 - z0), M.floor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, (z0 + z1) / 2);
  fl.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 ? v * (z1 - z0) : v * hw * 2; }); I.add(fl);
  for (const s of [-1, 1]) { I.add(at(box(.04, .015, z1 - z0 - 1, ledC), s * .68, .01, (z0 + z1) / 2 + .5)); I.add(at(box(.3, .12, z1 - z0, trim), s * (hw - .15), .06, (z0 + z1) / 2)); }
  // ceiling: padded panels between curved ribs
  const ce = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, z1 - z0), pad); ce.rotation.x = Math.PI / 2; ce.position.set(0, h, (z0 + z1) / 2);
  ce.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 ? v * (z1 - z0) : v * hw * 2; }); I.add(ce);
  for (const s of [-1, 1]) { const c = box(.9, .05, z1 - z0, M.wallBox); c.position.set(s * (hw - .3), h - .3, (z0 + z1) / 2); c.rotation.z = s * Math.PI / 4; I.add(c); const c2 = box(.6, .05, z1 - z0, trim); c2.position.set(s * (hw - .2), .2, (z0 + z1) / 2); c2.rotation.z = -s * Math.PI / 4; I.add(c2); }
  // side walls: cockpit windows, turret hatches, portholes
  const HZ = TURRETS[0].pos[2], HY = 1.35, HR = .8;
  const L = new THREE.Mesh(wallGeo(-z1, -z0, h, [{ x: 4.9, y: 1.75, w: 2.5, h: 1.2, rad: .35 }, { r: HR, x: -HZ, y: HY }, { r: .36, x: -3.1, y: 1.65 }, { r: .36, x: -8.9, y: 1.75 }]), M.wall); L.rotation.y = Math.PI / 2; L.position.x = -hw; I.add(L);
  const Rw = new THREE.Mesh(wallGeo(z0, z1, h, [{ x: -4.9, y: 1.75, w: 2.5, h: 1.2, rad: .35 }, { r: HR, x: HZ, y: HY }, { r: .36, x: 3.1, y: 1.65 }, { r: .36, x: -1.5, y: 1.75 }]), M.wall); Rw.rotation.y = -Math.PI / 2; Rw.position.x = hw; I.add(Rw);
  const rimGeo = new THREE.TorusGeometry(.4, .06, 10, 28);
  for (const [x, z, y] of [[-hw, 3.1, 1.65], [-hw, 8.9, 1.75], [hw, 3.1, 1.65], [hw, -1.5, 1.75]]) { const rim = new THREE.Mesh(rimGeo, M.copper); at(rim, x * .995, y, z, 0, Math.PI / 2, 0); I.add(rim); const gl = new THREE.Mesh(new THREE.CircleGeometry(.37, 24), M.glass); at(gl, x * 1.01, y, z, 0, Math.PI / 2); I.add(gl); }
  for (const s of [-1, 1]) {
    I.add(at(box(.08, .08, 2.6, M.yellow), s * (hw - .03), 2.38, -4.9)); I.add(at(box(.08, .08, 2.6, M.yellow), s * (hw - .03), 1.12, -4.9));
    I.add(at(box(.08, 1.3, .08, M.yellow), s * (hw - .03), 1.75, -3.6)); I.add(at(box(.08, 1.3, .08, M.yellow), s * (hw - .03), 1.75, -6.2));
    // turret hatch: hazard ring, handrails and a sign
    const ring = new THREE.Mesh(new THREE.TorusGeometry(HR + .04, .07, 12, 40), M.yellow); at(ring, s * (hw - .03), HY, HZ, 0, Math.PI / 2); I.add(ring);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; I.add(at(box(.04, .07, .07, k % 2 ? M.lampRed : M.lampCool), s * (hw - .04), HY + Math.sin(a) * (HR + .2), HZ + Math.cos(a) * (HR + .2))); }
    for (const dz of [-1, 1]) { const rail = cyl(.03, .03, 1.1, M.pipe, 8); rail.position.set(s * (hw - .12), HY, HZ + dz * 1.15); I.add(rail); }
    sign(s < 0 ? 'PORT TURRET' : 'STARBOARD TURRET', 1.2, .22, s * (hw - .02), HY + HR + .42, HZ, s < 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  // front wall with big window
  const F = new THREE.Mesh(wallGeo(-hw, hw, h, [{ x: 0, y: 1.8, w: 3.9, h: 1.75, rad: .45 }]), M.wall); F.position.z = z0; I.add(F);
  I.add(at(box(4.1, .12, .14, M.yellow), 0, .9, z0 + .05)); I.add(at(box(4.1, .12, .14, M.yellow), 0, 2.7, z0 + .05));
  I.add(at(box(.1, 1.8, .12, M.dark), 0, 1.8, z0 + .04));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.8), M.glass); fg.position.set(0, 1.8, z0 - .02); I.add(fg);
  // rear wall + airlock door
  const Bk = new THREE.Mesh(wallGeo(-hw, hw, h, [{ x: 0, y: 1.17, w: 1.2, h: 2.2, rad: .3 }]), M.wall); Bk.rotation.y = Math.PI; Bk.position.z = z1; I.add(Bk);
  for (const s of [-1, 1]) I.add(at(box(.14, 2.3, .2, M.hazard), s * .67, 1.15, z1 - .05)); I.add(at(box(1.48, .14, .2, M.hazard), 0, 2.3, z1 - .05));
  sign('AIRLOCK', .9, .2, 0, 2.6, z1 - .08, Math.PI, '#0b2a33', '#5fe3ff');
  const door = new THREE.Group(); door.position.set(0, 1.15, z1 - .02);
  door.add(box(1.22, 2.22, .1, M.dark)); door.add(at(new THREE.Mesh(new THREE.TorusGeometry(.26, .035, 8, 20), M.red), 0, .1, -.08));
  door.add(at(box(.9, .5, .02, new THREE.MeshBasicMaterial({ color: new THREE.Color(.2, .6, .8), fog: false })), 0, .55, -.06));
  I.add(door); R.rearDoor = door;
  // bulkheads with open doorways
  for (const bz of SUBI.bulk) {
    I.add(at(box(1.42, h, .26, M.wallBox), -hw + .71, h / 2, bz)); I.add(at(box(1.42, h, .26, M.wallBox), hw - .71, h / 2, bz));
    I.add(at(box(1.6, .7, .26, M.wallBox), 0, h - .35, bz));
    for (const s of [-1, 1]) I.add(at(box(.12, 2.32, .34, M.hazard), s * .8, 1.16, bz));
    I.add(at(box(1.72, .12, .34, M.hazard), 0, 2.32, bz));
    I.add(at(box(1.5, .04, .36, ledW), 0, 2.4, bz));
    col(-2.3, -0.8, bz - .15, bz + .15); col(0.8, 2.3, bz - .15, bz + .15);
  }
  sign('COCKPIT', .9, .2, 0, 2.62, SUBI.bulk[0] + .14, 0); sign('COMMAND DECK', 1.1, .2, 0, 2.62, SUBI.bulk[0] - .14, Math.PI);
  sign('HOLD · ENGINES', 1.3, .22, 0, 2.62, SUBI.bulk[1] - .14, Math.PI);
  // ribs: U-frames hugging walls + ceiling
  for (const z of [-5.6, -3.2, -0.2, 2.8, 4.6, 6.4, 8.2, 9.5]) {
    if (Math.abs(z - HZ) < 1.2) continue;
    for (const s of [-1, 1]) I.add(at(box(.12, h - .3, .18, trim), s * (hw - .06), (h - .3) / 2 + .15, z));
    I.add(at(box(hw * 2 - .5, .12, .18, trim), 0, h - .06, z));
  }
  // pipes along the ceiling corners
  const pipeRuns = [[-1.75, 2.62, .08, M.pipeRed], [-1.5, 2.78, .05, M.pipe], [1.6, 2.7, .09, M.pipe], [1.85, 2.48, .05, M.copper]];
  for (const [x, y, r, m] of pipeRuns) { const p = cyl(r, r, z1 - z0 - .4, m, 10); p.rotation.x = Math.PI / 2; p.position.set(x, y, (z0 + z1) / 2 + .2); I.add(p); }
  // caged ceiling lamps
  for (const z of [-4, -0.9, 2.2, 5.2, 8.4]) { I.add(at(box(.9, .05, .2, M.lamp), 0, h - .05, z)); I.add(at(box(1.0, .06, .32, trim), 0, h - .02, z)); for (const s of [-1, 1]) I.add(at(box(.02, .1, .32, trim), s * .45, h - .1, z)); }
  const pl = (c, i, d, x, y, z) => { const l = new THREE.PointLight(c, i, d, 1.5); l.position.set(x, y, z); I.add(l); return l; };
  R.lights = { cock: pl(0xffb878, 9, 9, 0, 2.6, -3.8), corr: pl(0xffe0bc, 9, 10, 0, 2.6, .6), eng: pl(0x58e8ff, 9, 10, .5, 2.2, 7.2), alarm: pl(0xff2a1a, 0, 14, 0, 2.7, 2) };
  for (const z of [-3, 1.8, 6.4]) { const g = new THREE.Group(); g.position.set(0, h - .1, z); const b = cyl(.1, .12, .16, std({ color: 0x551010, emissive: 0xff2010, emissiveIntensity: 0, fog: false }), 12); g.add(b); R.beacons.push(b); I.add(g); }

  // ---- cockpit ----
  const desk = box(4.2, .95, 1.1, M.dark); desk.position.set(0, .47, -6.0); I.add(desk); col(-2.3, 2.3, -6.7, -5.45);
  const deskTop = box(4.2, .08, 1.0, M.darker); deskTop.position.set(0, 1.0, -5.9); deskTop.rotation.x = -.35; I.add(deskTop);
  const scr = (t, w, hh, x, y, z, rx, ry = 0, k = 1.5) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), screenMat(t, k)); at(m, x, y, z, rx, ry); I.add(m); I.add(at(box(w + .08, hh + .08, .04, M.darker), x, y, z - .03, rx, ry)); return m; };
  scr(T.sys, .9, .45, -1.7, 1.08, -5.85, -.35);
  scr(T.depthGauge, .45, .45, -.2, 1.08, -5.85, -.35);
  const sc = document.createElement('canvas'); sc.width = sc.height = 256; R.sonarCanvas = sc; R.sonarTex = new THREE.CanvasTexture(sc); R.sonarTex.colorSpace = THREE.SRGBColorSpace;
  scr(R.sonarTex, .55, .55, .45, 1.1, -5.84, -.35);
  const nav = box(1.0, 1.1, .7, M.dark); nav.position.set(1.65, .55, -5.1); I.add(nav); col(1.15, 2.3, -5.45, -4.75);
  const ns = new THREE.Mesh(new THREE.CircleGeometry(.42, 40), screenMat(R.sonarTex, 1.8)); at(ns, 1.55, 1.42, -5.2, -.25, -.35); I.add(ns);
  const nr = new THREE.Mesh(new THREE.TorusGeometry(.44, .045, 10, 40), M.yellow); at(nr, 1.55, 1.42, -5.21, -.25, -.35); I.add(nr);
  // overhead switch panel
  I.add(at(box(2.6, .12, .9, M.dark), 0, h - .12, -5.6)); for (let i = 0; i < 10; i++) I.add(at(box(.08, .04, .08, i % 3 ? M.lampCool : M.lampRed), -1.1 + i * .24, h - .2, -5.4));
  const btnM = [new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, .2, .15), fog: false }), new THREE.MeshBasicMaterial({ color: new THREE.Color(.2, 1.3, .45), fog: false }), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1, .15), fog: false })];
  for (let i = 0; i < 14; i++) { const b = box(.06, .03, .06, btnM[i % 3]); b.position.set(-1.9 + i * .28, 1.02, -5.62); b.rotation.x = -.35; I.add(b); }
  const seat = (x, z, ry = 0) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    g.add(at(cyl(.08, .12, .45, M.pipe), 0, .22, 0)); g.add(at(box(.62, .14, .6, M.leather), 0, .5, 0));
    g.add(at(box(.62, .8, .14, M.leather), 0, .95, .32, -.12)); g.add(at(box(.4, .22, .12, M.leather), 0, 1.45, .38, -.12));
    for (const s of [-1, 1]) g.add(at(box(.08, .08, .5, M.dark), s * .34, .72, 0));
    I.add(g); return g;
  };
  seat(SEAT.pilot.x, SEAT.pilot.z); seat(SEAT.nav.x, SEAT.nav.z);
  col(SEAT.pilot.x - .3, SEAT.pilot.x + .3, SEAT.pilot.z - .25, SEAT.pilot.z + .42); col(SEAT.nav.x - .3, SEAT.nav.x + .3, SEAT.nav.z - .25, SEAT.nav.z + .42);
  const yoke = new THREE.Group(); yoke.position.set(SEAT.pilot.x, 1.0, -5.25);
  yoke.add(at(cyl(.035, .035, .49, M.dark), 0, -.11, -.025, -1.95));
  const wheel = new THREE.Group(); wheel.position.set(0, -.02, .2); wheel.rotation.x = -.7; wheel.scale.setScalar(.85);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(.2, .03, 10, 30), M.darker)); wheel.add(box(.4, .04, .04, M.darker));
  yoke.add(wheel); I.add(yoke); R.yoke = wheel;
  const thr = new THREE.Group(); thr.position.set(-.25, 1.02, -5.45); thr.add(at(cyl(.025, .025, .3, M.pipe), 0, .12, 0)); thr.add(at(new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), M.red), 0, .27, 0)); I.add(thr); R.throttle = thr;
  { const pz = -3.3; I.add(at(cyl(.09, .09, 1.1, M.pipe, 10), .15, 2.45, pz)); I.add(at(box(.24, .16, .3, M.dark), .15, 1.85, pz)); }

  // ---- command deck: holo table (port), claw station (starboard) ----
  {
    const ht = new THREE.Group(); ht.position.set(HOLO.x, 0, HOLO.z);
    ht.add(at(cyl(.45, .5, .95, M.dark, 20), 0, .47, 0)); ht.add(at(new THREE.Mesh(new THREE.TorusGeometry(.47, .04, 8, 30), M.yellow), 0, .96, 0, Math.PI / 2));
    const pd = new THREE.Mesh(new THREE.CircleGeometry(.44, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color(.2, 1.4, 1.8), fog: false })); pd.rotation.x = -Math.PI / 2; pd.position.y = .97; ht.add(pd);
    const N = 26; const hp = new Float32Array(N * N * 3); const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
    const holo = new THREE.Points(hg, new THREE.PointsMaterial({ size: .028, color: new THREE.Color(.4, 2.6, 3.2), transparent: true, opacity: .85, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    holo.position.y = 1.05; holo.frustumCulled = false; ht.add(holo); R.holo = { pts: holo, N, pos: hp };
    const subIcon = new THREE.Mesh(new THREE.ConeGeometry(.03, .09, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 2.6, .3), fog: false })); subIcon.rotation.x = -Math.PI / 2; ht.add(subIcon); R.holo.icon = subIcon;
    const beamC = new THREE.Mesh(new THREE.CylinderGeometry(.44, .44, .55, 30, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(.1, .5, .6), transparent: true, opacity: .12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); beamC.position.y = 1.25; ht.add(beamC);
    I.add(ht); col(HOLO.x - .5, HOLO.x + .5, HOLO.z - .5, HOLO.z + .5);
  }
  {
    const cz = SEAT.claw.z; const cs = new THREE.Group(); cs.position.set(2.0, 0, cz);
    cs.add(at(box(.45, 1.0, 1.15, M.dark), 0, .5, 0)); cs.add(at(box(.12, .75, 1.1, M.darker), -.08, 1.45, 0, 0, 0, .25));
    const csc = document.createElement('canvas'); csc.width = 256; csc.height = 192; R.clawCanvas = csc; R.clawTex = new THREE.CanvasTexture(csc); R.clawTex.colorSpace = THREE.SRGBColorSpace;
    const scr2 = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .62), screenMat(R.clawTex, 1.6)); scr2.position.set(-.16, 1.45, 0); scr2.rotation.order = 'YXZ'; scr2.rotation.set(-.25, -Math.PI / 2, 0); cs.add(scr2);
    for (const z of [-.3, .3]) { cs.add(at(cyl(.025, .025, .22, M.pipe, 6), -.2, 1.1, z)); cs.add(at(new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), z < 0 ? M.red : M.yellow), -.2, 1.22, z)); }
    cs.add(at(box(.47, .06, 1.2, M.hazard), 0, 1.02, 0)); I.add(cs); col(1.75, 2.3, cz - .6, cz + .6);
    seat(SEAT.claw.x, cz, -Math.PI / 2); col(SEAT.claw.x - .1, SEAT.claw.x + .32, cz - .3, cz + .3);
    sign('CLAW ARM', .8, .2, hw - .02, 2.35, cz, -Math.PI / 2);
  }
  // lockers (port) and breathing-gear rack (starboard) between the hatches and the hold
  for (let k = 0; k < 3; k++) { const lk = new THREE.Group(); lk.position.set(-hw + .24, 0, 2.55 + k * .42); lk.add(at(box(.44, 2.1, .4, std({ color: [0x3d5a6e, 0x4a5e52, 0x5e4a3d][k], roughness: .5, metalness: .6, fog: false })), 0, 1.05, 0)); for (let v = 0; v < 4; v++) lk.add(at(box(.02, .02, .3, M.darker), .23, 1.6 + v * .06, 0)); lk.add(at(box(.03, .14, .03, M.pipe), .23, 1.1, .12)); I.add(lk); }
  col(-2.3, -1.72, 2.3, 3.7);
  { const rk = new THREE.Group(); rk.position.set(hw - .2, 0, 2.95); rk.add(at(box(.36, .1, 1.2, trim), 0, .9, 0)); rk.add(at(box(.36, .1, 1.2, trim), 0, 2.0, 0));
    for (let k = 0; k < 3; k++) { rk.add(at(cyl(.14, .14, .85, std({ color: 0xf2b705, roughness: .4, metalness: .4, fog: false }), 12), 0, 1.4, -.38 + k * .38)); rk.add(at(cyl(.06, .06, .12, M.pipe, 8), 0, 1.88, -.38 + k * .38)); }
    rk.add(at(cyl(.1, .1, .5, M.red, 12), 0, .35, .4)); I.add(rk); col(1.78, 2.3, 2.3, 3.6); sign('O₂ · FIRST AID', .9, .18, hw - .02, 2.3, 2.95, -Math.PI / 2, '#0d2a1a', '#4dff8f'); }

  // ---- engine room: reactor (starboard), seals bay, hose reel ----
  const core = new THREE.Group(); core.position.set(1.3, 0, 7.9);
  core.add(at(cyl(.8, .9, .35, M.dark, 24), 0, .17, 0)); core.add(at(cyl(.8, .9, .35, M.dark, 24), 0, h - .17, 0));
  const glassC = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, 2.3, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0x9fe8ff, transparent: true, opacity: .18, roughness: .05, metalness: .5, fog: false, side: THREE.DoubleSide, depthWrite: false })); glassC.position.y = 1.5; core.add(glassC);
  const coreM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3.5, 4.5), fog: false });
  const inner = cyl(.2, .2, 2.2, coreM, 16); inner.position.y = 1.5; core.add(inner); R.core = inner;
  for (let k = 0; k < 4; k++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(.58, .04, 8, 28), M.copper); ring.rotation.x = Math.PI / 2; ring.position.y = .6 + k * .6; core.add(ring); }
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; core.add(at(cyl(.05, .05, 2.3, M.pipe, 6), Math.cos(a) * .66, 1.5, Math.sin(a) * .66)); }
  I.add(core); col(0.42, 2.3, 7.0, 8.8);
  sign('REACTOR', .8, .2, .4, 2.55, 7.9, -Math.PI / 2, '#0b2a33', '#5fe3ff');
  // bulkhead-seal machinery bay
  { const mb = new THREE.Group(); mb.position.set(hw - .3, 0, 5.4); mb.add(at(box(.6, 1.6, 2.0, M.dark), 0, .8, 0)); for (let k = 0; k < 3; k++) { mb.add(at(new THREE.Mesh(new THREE.TorusGeometry(.18, .04, 8, 18), M.yellow), -.31, 1.1, -.6 + k * .6, 0, Math.PI / 2)); mb.add(at(box(.02, .22, .4, ledC), -.31, .5, -.6 + k * .6)); }
    mb.add(at(cyl(.08, .08, 1.4, M.pipeRed), 0, 2.3, -.4)); mb.add(at(cyl(.08, .08, 1.4, M.pipe), 0, 2.3, .4)); I.add(mb); col(1.6, 2.3, 4.35, 6.45); sign('SEALS', .6, .18, hw - .62, 1.85, 5.4, -Math.PI / 2); }
  // bilge hose reel — grab the hose while docked to hoover water out
  { const hr = new THREE.Group(); hr.position.set(-hw + .45, 0, 8.75); hr.add(at(box(.7, .2, .9, trim), 0, .1, 0));
    const drum = cyl(.42, .42, .55, std({ color: 0xf2b705, roughness: .45, metalness: .3, fog: false }), 20); drum.rotation.x = Math.PI / 2; drum.position.y = .75; hr.add(drum);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(.36, .07, 8, 24), std({ color: 0x1b1f24, roughness: .7, fog: false })); coil.position.y = .75; hr.add(coil);
    for (const s of [-1, 1]) hr.add(at(box(.06, .9, .06, trim), 0, .45, s * .3));
    const noz = new THREE.Group(); noz.position.set(.3, 1.25, 0); noz.add(at(cyl(.05, .09, .45, M.dark, 10), 0, 0, 0, 0, 0, .3)); hr.add(noz); R.hoseNozzle = noz;
    I.add(hr); R.hoseReel = hr; col(-2.3, -1.4, 8.25, 9.25); sign('BILGE HOSE', .8, .18, -hw + .02, 2.05, 8.75, Math.PI / 2); }

  // ---- storage hold: racks along the port wall, 3 shelves × 6 bays × 2 deep ----
  {
    const rackM = std({ color: 0x3a4148, roughness: .5, metalness: .7, fog: false });
    const shelfY = [.05, .72, 1.39], bayZ = [4.45, 4.93, 5.41, 5.89, 6.37, 6.85], deepX = [-1.98, -1.5];
    I.add(at(box(.04, 2.1, 2.95, std({ color: 0x1a2a33, roughness: .6, metalness: .3, emissive: 0x0a2a33, emissiveIntensity: .6, fog: false })), -2.17, 1.05, 5.65));
    for (const z of [4.2, 7.1]) for (const x of [-2.15, -1.27]) I.add(at(box(.08, 2.1, .08, M.yellow), x, 1.05, z));
    for (const y of [...shelfY, 2.06]) { I.add(at(box(1.0, .04, 2.95, rackM), -1.73, y, 5.65)); I.add(at(box(.03, .06, 2.95, M.hazard), -1.22, y + .05, 5.65)); }
    for (const y of shelfY) I.add(at(box(.02, .02, 2.9, ledC), -2.1, y + .6, 5.65));
    const cellLine = new THREE.LineBasicMaterial({ color: new THREE.Color(.25, 1.4, 1.2), transparent: true, opacity: .45, fog: false });
    const cellGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(.42, .6, .44));
    R.hold = [];
    for (let s = 0; s < 3; s++) for (let b = 0; b < 6; b++) for (let d = 0; d < 2; d++) {
      const p = new THREE.Vector3(deepX[d], shelfY[s] + .34, bayZ[b]); const outline = new THREE.LineSegments(cellGeo, cellLine); outline.position.copy(p); I.add(outline);
      R.hold.push({ p, outline });
    }
    col(-2.3, -1.2, 4.15, 7.15);
    // big readable signage: one facing you as you come through the bulkhead, one facing the walkway
    sign('STORAGE HOLD', 1.25, .28, -1.5, 2.05, 3.64, Math.PI);
    sign('STORAGE HOLD', 2.3, .3, -1.18, 2.42, 5.65, Math.PI / 2);
    const hl = new THREE.PointLight(0xbfe8ff, 5, 5, 1.6); hl.position.set(-1.2, 2.4, 5.65); I.add(hl);
    // hold capacity screen on the rack end, eye height, facing the walkway
    const hc = document.createElement('canvas'); hc.width = 512; hc.height = 288; R.holdCanvas = hc; R.holdTex = new THREE.CanvasTexture(hc); R.holdTex.colorSpace = THREE.SRGBColorSpace; R.holdTex.anisotropy = 4;
    const hs = new THREE.Mesh(new THREE.PlaneGeometry(.8, .45), new THREE.MeshBasicMaterial({ map: R.holdTex, color: new THREE.Color(1.4, 1.4, 1.4), fog: false })); at(hs, -1.17, 1.62, 4.62, 0, Math.PI / 2); I.add(hs);
    I.add(at(box(.04, .53, .88, M.darker), -1.2, 1.62, 4.62));
    // and a second copy by the doorway
    const hs2 = new THREE.Mesh(new THREE.PlaneGeometry(.8, .45), hs.material); at(hs2, -1.5, 1.45, 3.635, 0, Math.PI); I.add(hs2); I.add(at(box(.88, .53, .04, M.darker), -1.5, 1.45, 3.655));
  }
  // ---- exterior hull ----
  const E = new THREE.Group(); sub.add(E); R.exterior = E;
  const prof = [[0.01, -11.2], [1.1, -10.9], [1.9, -10.2], [2.5, -8.8], [2.95, -6.5], [3.12, -3], [3.15, 1], [3.1, 4.5], [2.95, 6.4]].map(([r, y]) => new THREE.Vector2(r, y));
  const hg = new THREE.LatheGeometry(prof, 48); hg.rotateX(-Math.PI / 2); hg.translate(0, 1.5, 0);
  const hull = new THREE.Mesh(hg, M.hullPaint); E.add(hull);
  // nose dome glass + rim
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.95, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8fd6ff, transparent: true, opacity: .16, roughness: .02, metalness: 1, envMapIntensity: 3, depthWrite: false, side: THREE.FrontSide }));
  dome.rotation.x = -Math.PI / 2; dome.position.set(0, 1.5, -6.4); dome.scale.set(1, 1, .9); E.add(dome);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.97, .16, 12, 48), M.hullDark); rim.position.set(0, 1.5, -6.4); E.add(rim);
  for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.TorusGeometry(2.9, .06, 6, 30, Math.PI / 2), M.hullDark); s.position.set(0, 1.5, -6.4); s.rotation.set(0, Math.PI / 2, k * Math.PI / 2); s.scale.z = .9; E.add(s); }
  // tower
  const tw = box(1.8, 1.4, 4.2, M.hullYellow); tw.position.set(0, 4.9, 2.2); E.add(tw);
  E.add(at(box(1.6, .2, 3.8, M.hullDark), 0, 5.7, 2.2));
  E.add(at(cyl(.06, .06, 2.2, M.hullDark, 6), .5, 6.6, 3.2)); E.add(at(cyl(.04, .04, 1.4, M.hullDark, 6), -.4, 6.3, 3.6));
  // fins
  const fin = (w, hh, d, x, y, z, rz = 0) => E.add(at(box(w, hh, d, M.hullDark), x, y, z, 0, 0, rz));
  R.tailParts = []; const nE = E.children.length; fin(.18, 3.4, 2.4, 0, 4.0, 9.8); fin(.18, 2.4, 2.0, 0, -1.4, 9.9); fin(7.6, .16, 2.0, 0, 1.5, 10.0); R.tailParts.push(...E.children.slice(nE));
  // thruster pods
  for (const s of [-1, 1]) {
    const pod = new THREE.Group(); pod.position.set(s * 3.9, .6, 6.5);
    const body = cyl(.75, .85, 4.2, M.hullYellow, 20); body.rotation.x = Math.PI / 2; pod.add(body);
    const cowl = new THREE.Mesh(new THREE.TorusGeometry(.9, .14, 10, 24), M.hullDark); cowl.position.z = 2.2; pod.add(cowl);
    const glowR = new THREE.Mesh(new THREE.TorusGeometry(.72, .05, 8, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(.6, 2.5, 3.5) })); glowR.position.z = 2.15; pod.add(glowR); R.navLights.push({ m: glowR, thruster: true });
    const prop = new THREE.Group(); prop.position.z = 2.25;
    for (let b = 0; b < 4; b++) { const bl = box(.18, 1.35, .05, M.hullDark); bl.rotation.z = b * Math.PI / 2; bl.rotation.y = .4; prop.add(bl); }
    pod.add(prop); R.props.push(prop);
    const strut = box(1.6, .3, 1.2, M.hullDark); strut.position.set(-s * .9, .3, 0); pod.add(strut);
    E.add(pod);
    // nav lights
    const nl = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), new THREE.MeshBasicMaterial({ color: s < 0 ? new THREE.Color(4, .2, .2) : new THREE.Color(.2, 4, .6) })); nl.position.set(s * 3.1, 2.2, -2); E.add(nl); R.navLights.push({ m: nl });
  }
  // headlights + spots + volumetric beams
  const coneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uI: { value: 1 }, uT: { value: 0 } },
    vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main(){ vL = -position.y/46.; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vL; varying vec3 vN; varying vec3 vV; uniform float uI; void main(){ float e=pow(abs(dot(vN,vV)),1.5); float a=(1.-vL)*(1.-vL)*e*smoothstep(0.,.06,vL); gl_FragColor=vec4(vec3(1.,.93,.8)*a*.055*uI,1.); }` });
  R.coneMat = coneMat;
  for (const s of [-1, 1]) {
    const hl = cyl(.32, .4, .4, M.hullDark, 16); hl.rotation.x = Math.PI / 2; hl.position.set(s * 2.0, -.2, -7.6); E.add(hl);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(.3, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.8) })); lens.position.set(s * 2.0, -.2, -7.82); lens.rotation.y = Math.PI; E.add(lens);
    const sp = new THREE.SpotLight(0xfff1dc, 600, 70, .42, .55, 1.4); sp.position.set(s * 2.0, -.2, -8); const tg = new THREE.Object3D(); tg.position.set(s * 4, -3, -40); E.add(tg); sp.target = tg; E.add(sp); R.spots.push(sp);
    const vc = new THREE.Mesh(new THREE.CylinderGeometry(.35, 9, 46, 24, 1, true), coneMat); vc.geometry.translate(0, -23, 0); vc.rotation.x = Math.PI / 2 - .06; vc.rotation.order = 'XYZ'; vc.position.set(s * 2.0, -.2, -8); vc.rotation.y = -s * .05; E.add(vc); R.cones = R.cones || []; R.cones.push(vc);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xfff0d8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .8 })); fl.scale.set(2.4, 2.4, 1); fl.position.set(s * 2.0, -.2, -8.1); E.add(fl);
  }
  // deep-water lights: a soft glow around the hull and a wide floodlight under the belly
  R.belly = new THREE.SpotLight(0xeef6ff, 0, 240, 1.05, .7, 1.25); R.belly.position.set(0, -1.6, -1); const btg = new THREE.Object3D(); btg.position.set(0, -60, -14); E.add(btg); R.belly.target = btg; E.add(R.belly);
  // ---- exterior detail ----
  // ballast tanks
  for (const s of [-1, 1]) {
    const bt = cyl(.7, .7, 11, M.hullYellow, 18); bt.rotation.x = Math.PI / 2; bt.position.set(s * 2.75, -.7, .5); E.add(bt);
    for (const z of [-4.5, 5.5]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(.7, 14, 10), M.hullYellow); cap.position.set(s * 2.75, -.7, z); E.add(cap); }
    for (const z of [-2, 1, 4]) { const band = new THREE.Mesh(new THREE.TorusGeometry(.72, .06, 6, 18), M.hullDark); band.position.set(s * 2.75, -.7, z); E.add(band); }
    // running light strip
    const strip = box(.06, .08, 12, new THREE.MeshBasicMaterial({ color: new THREE.Color(.4, 2.4, 3.2) })); strip.position.set(s * 3.13, 1.9, 0); E.add(strip); R.navLights.push({ m: strip, strip: true });
    // vents / grilles
    for (let k = 0; k < 4; k++) { const gr = box(.08, .5, .9, M.hullDark); gr.position.set(s * 3.1, 2.6, -1 + k * 1.2); gr.rotation.z = s * .35; E.add(gr); }
  }
  // handrails along the top
  for (const s of [-1, 1]) { const rail = cyl(.04, .04, 12, M.pipe, 6); rail.rotation.x = Math.PI / 2; rail.position.set(s * 1.3, 5.05, -2.5); E.add(rail); for (let z = -8; z <= 3; z += 2.2) E.add(at(cyl(.035, .035, .55, M.pipe, 6), s * 1.3, 4.8, z)); }
  // top hatch
  const th = cyl(.6, .6, .2, M.hullDark, 18); th.position.set(0, 4.65, -5.5); E.add(th); E.add(at(new THREE.Mesh(new THREE.TorusGeometry(.35, .05, 6, 16), M.red), 0, 4.78, -5.5, Math.PI / 2));
  // rotating sonar dome + dish
  const dome2 = new THREE.Mesh(new THREE.SphereGeometry(.7, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: .25, roughness: .05, metalness: 1 })); dome2.position.set(0, 5.8, 3.2); E.add(dome2);
  const dish = new THREE.Group(); dish.position.set(0, 5.85, 3.2); dish.add(at(box(.9, .3, .06, M.hullDark), 0, .2, 0)); dish.add(at(box(.08, .08, .08, new THREE.MeshBasicMaterial({ color: new THREE.Color(.3, 3, 1) })), 0, .38, 0)); E.add(dish); R.dish = dish;
  // floodlight bar on the tower
  const bar = box(3.2, .22, .3, M.hullDark); bar.position.set(0, 5.9, .2); E.add(bar);
  const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.8, 3.2) });
  for (let k = 0; k < 4; k++) { const l = cyl(.16, .2, .26, M.hullDark, 12); l.rotation.x = Math.PI / 2; l.position.set(-1.2 + k * .8, 5.9, -.05); E.add(l); const ln = new THREE.Mesh(new THREE.CircleGeometry(.14, 14), lampM); ln.position.set(-1.2 + k * .8, 5.9, -.19); ln.rotation.y = Math.PI; E.add(ln); }
  // antenna with blinking tip
  const ant = cyl(.03, .05, 3, M.hullDark, 6); ant.position.set(-.6, 7.3, 3.8); E.add(ant);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(.1, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, .4, .3) })); tip.position.set(-.6, 8.85, 3.8); E.add(tip); R.navLights.push({ m: tip, blink: true });
  // tail: main prop inside a shroud
  const nT = E.children.length;
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 1.2, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0x24292e, metalness: .7, roughness: .45, side: THREE.DoubleSide })); shroud.rotation.x = Math.PI / 2; shroud.position.set(0, 1.5, 11.8); E.add(shroud);
  E.add(at(new THREE.Mesh(new THREE.TorusGeometry(1.5, .12, 8, 28), M.hullYellow), 0, 1.5, 12.4));
  const mprop = new THREE.Group(); mprop.position.set(0, 1.5, 11.8); for (let b = 0; b < 5; b++) { const bl = box(.28, 1.25, .05, M.copper); bl.position.y = .6; const piv = new THREE.Group(); piv.rotation.z = b / 5 * Math.PI * 2; bl.rotation.y = .5; piv.add(bl); mprop.add(piv); } mprop.add(new THREE.Mesh(new THREE.SphereGeometry(.28, 10, 8), M.hullDark)); E.add(mprop); R.props.push(mprop);
  E.add(at(cyl(.3, .5, 1.6, M.hullDark, 10), 0, 1.5, 11.1, Math.PI / 2)); R.tailParts.push(...E.children.slice(nT));
  // ---- ball turrets: gimballed glass-fronted pods on each flank — you climb in through the hatch ----
  R.turrets = TURRETS.map(TT => {
    const base = new THREE.Group(); base.position.set(...TT.pos); sub.add(base);
    // fixed collar where the ball meets the hull
    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.12, .16, 12, 36), M.hullDark); collar.rotation.y = Math.PI / 2; collar.position.x = -TT.side * .55; base.add(collar);
    const yawG = new THREE.Group(); base.add(yawG); yawG.rotation.y = turretBaseYaw(TT.side);
    const pitchG = new THREE.Group(); yawG.add(pitchG);
    const RB = 1.2;
    // outer shell: open at the back (towards the hull) so you can see in through the hatch
    const shellG = new THREE.SphereGeometry(RB, 32, 20, 0, Math.PI * 2, 0, Math.PI * .72); shellG.rotateX(-Math.PI / 2); // opening faces +z (back)
    const outer = new THREE.Mesh(shellG, M.hullYellow); pitchG.add(outer);
    // front window cut-out ring + glass
    const winR = new THREE.Mesh(new THREE.TorusGeometry(.62, .09, 12, 32), M.hullDark); winR.position.z = -RB * .84; pitchG.add(winR);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(.62, 32), new THREE.MeshStandardMaterial({ color: 0x8fd6ff, transparent: true, opacity: .14, roughness: .02, metalness: 1, envMapIntensity: 2.5, depthWrite: false, side: THREE.DoubleSide })); glass.position.z = -RB * .86; glass.rotation.y = Math.PI; pitchG.add(glass);
    // inner padded shell (seen from inside / through the hatch), with the window hole
    const innerG = new THREE.SphereGeometry(RB - .06, 28, 16, 0, Math.PI * 2, Math.PI * .2, Math.PI * .52); innerG.rotateX(-Math.PI / 2);
    const innerS = new THREE.Mesh(innerG, std({ map: T.panelBox, color: 0x262c33, roughness: .8, metalness: .3, side: THREE.BackSide, fog: false })); pitchG.add(innerS);
    // seat, hand grips and gunsight inside
    const st = new THREE.Group(); st.position.set(0, -.75, .15); st.add(at(box(.55, .12, .5, M.leather), 0, .32, 0)); st.add(at(box(.55, .7, .12, M.leather), 0, .7, .28, -.15)); st.add(at(cyl(.06, .1, .3, M.pipe), 0, .12, 0)); pitchG.add(st);
    for (const s of [-1, 1]) { pitchG.add(at(cyl(.025, .025, .25, M.pipe, 6), s * .28, -.05, -.42, .5)); pitchG.add(at(box(.07, .14, .07, M.red), s * .28, .07, -.5)); }
    // twin cannons on the flanks of the ball
    const barrels = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * (RB - .05), -.05, -.2); pitchG.add(g);
      g.add(at(box(.34, .4, .9, M.hullDark), 0, 0, .1));
      const b = cyl(.08, .1, 2.4, M.hullDark, 12); b.rotation.x = Math.PI / 2; b.position.z = -1.3; g.add(b);
      const tip = cyl(.13, .13, .3, M.hullYellow, 12); tip.rotation.x = Math.PI / 2; tip.position.z = -2.45; g.add(tip);
      for (let k = 0; k < 3; k++) { const fin = cyl(.12, .12, .05, M.hullDark, 10); fin.rotation.x = Math.PI / 2; fin.position.z = -.6 - k * .3; g.add(fin); }
      barrels.push(g);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), M.lampRed); lamp.position.set(0, RB, 0); pitchG.add(lamp);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0x9ff6ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); flash.scale.setScalar(2.6); flash.position.set(0, -.05, -2.9); pitchG.add(flash);
    return { base, yawG, pitchG, flash, side: TT.side, outer, innerS, glass, barrels };
  });

  // claw mount (belly)
  const mount = new THREE.Group(); mount.position.set(0, -1.45, CLAW.rest[2]);
  mount.add(cyl(.9, 1.1, .5, M.hullDark, 16)); mount.add(at(new THREE.Mesh(new THREE.TorusGeometry(.95, .08, 6, 20), M.hazard), 0, -.25, 0, Math.PI / 2));
  E.add(mount);
  // stern hazard-striped bumpers
  for (const s of [-1, 1]) E.add(at(box(.3, .3, 2.2, M.hazard), s * 2.9, -1.2, -6.5));
  // ---- outpost interior (only shown while docked) ----
  {
    const ST = new THREE.Group(); I.add(ST); ST.visible = false; R.station = ST;
    const steel = std({ color: 0x8a949c, roughness: .5, metalness: .6, fog: false });
    const { hw: sw, z0: sz0, z1: sz1 } = STATION; const sh = 3.6;
    ST.add(at(box(1.5, .1, sz0 - 10, M.floor), 0, -.05, (10 + sz0) / 2)); ST.add(at(box(1.5, .1, sz0 - 10, M.dark), 0, 2.45, (10 + sz0) / 2));
    for (const s of [-1, 1]) ST.add(at(box(.1, 2.5, sz0 - 10, M.wallBox), s * .75, 1.25, (10 + sz0) / 2));
    for (let z = 10.6; z < sz0; z += .9) { const r = new THREE.Mesh(new THREE.TorusGeometry(.95, .07, 6, 20, Math.PI), M.yellow); r.position.set(0, 1.25, z); r.scale.set(.8, 1.25, 1); ST.add(r); }
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(sw * 2, sz1 - sz0), M.floor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, (sz0 + sz1) / 2); fl.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 ? v * (sz1 - sz0) : v * sw * 2; }); ST.add(fl);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(sw * 2, sz1 - sz0), M.wall); ce.rotation.x = Math.PI / 2; ce.position.set(0, sh, (sz0 + sz1) / 2); ST.add(ce);
    const fw = new THREE.Mesh(wallGeo(-sw, sw, sh, [{ x: 0, y: 1.2, w: 1.4, h: 2.3, rad: .2 }]), M.wall); fw.position.z = sz0; ST.add(fw);
    const bw = new THREE.Mesh(wallGeo(-sw, sw, sh, [{ x: 0, y: 1.9, w: 5, h: 1.6, rad: .4 }]), M.wall); bw.rotation.y = Math.PI; bw.position.z = sz1; ST.add(bw);
    ST.add(at(new THREE.Mesh(new THREE.PlaneGeometry(5, 1.6), M.glass), 0, 1.9, sz1 + .02));
    const L = new THREE.Mesh(wallGeo(-sz1, -sz0, sh, [{ x: -(sz0 + 4), y: 1.9, w: 4, h: 1.4, rad: .4 }, { x: -(sz0 + 10), y: 1.9, w: 3, h: 1.4, rad: .4 }]), M.wall); L.rotation.y = Math.PI / 2; L.position.x = -sw; ST.add(L);
    const Rw = new THREE.Mesh(wallGeo(sz0, sz1, sh, [{ x: sz0 + 3, y: 1.9, w: 3, h: 1.4, rad: .4 }, { x: sz0 + 10, y: 1.9, w: 3, h: 1.4, rad: .4 }]), M.wall); Rw.rotation.y = -Math.PI / 2; Rw.position.x = sw; ST.add(Rw);
    for (const [x, z, w] of [[-sw + .02, sz0 + 4, 4], [-sw + .02, sz0 + 10, 3], [sw - .02, sz0 + 3, 3], [sw - .02, sz0 + 10, 3]]) ST.add(at(new THREE.Mesh(new THREE.PlaneGeometry(w, 1.4), M.glass), x, 1.9, z, 0, Math.PI / 2));
    for (let z = sz0 + 1.5; z < sz1; z += 3) { ST.add(at(new THREE.Mesh(new THREE.BoxGeometry(2.4, .06, .3), M.lamp), 0, sh - .03, z)); ST.add(at(box(sw * 2, .2, .25, M.dark), 0, sh - .1, z + 1.5)); }
    for (const s of [-1, 1]) { const p = cyl(.12, .12, sz1 - sz0, M.pipeRed, 10); p.rotation.x = Math.PI / 2; p.position.set(s * (sw - .3), sh - .35, (sz0 + sz1) / 2); ST.add(p); }
    const sc = document.createElement('canvas'); sc.width = 512; sc.height = 96; R.stationSign = sc; R.stationSignTex = new THREE.CanvasTexture(sc); R.stationSignTex.colorSpace = THREE.SRGBColorSpace;
    ST.add(at(new THREE.Mesh(new THREE.PlaneGeometry(3.2, .6), new THREE.MeshBasicMaterial({ map: R.stationSignTex, color: new THREE.Color(1.5, 1.5, 1.5), fog: false })), 0, 2.95, sz0 + .03));
    const label = (txt, col, x, y, z, ry, w = 1.6) => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 512, 128); g.fillStyle = '#101418'; g.font = 'bold 60px sans-serif'; g.textAlign = 'center'; g.fillText(txt, 256, 86); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.4, 1.4, 1.4), fog: false })); at(m, x, y, z, 0, ry); ST.add(m); };
    const S0 = STATION.sell; ST.add(at(box(.8, 1.05, 3.4, steel), 4.7, .52, S0.z)); ST.add(at(box(.9, .08, 3.5, M.yellow), 4.65, 1.08, S0.z));
    ST.add(at(cyl(.25, .3, .15, M.copper, 16), 4.6, 1.2, S0.z - .9)); ST.add(at(box(.4, .3, .3, M.dark), 4.6, 1.27, S0.z + 1.1));
    label('TRADE', '#ffc21a', sw - .03, 2.6, S0.z, -Math.PI / 2, 2);
    const pad = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.35, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(.4, 3, 1.2), fog: false, transparent: true, opacity: .8, side: THREE.DoubleSide })); pad.rotation.x = -Math.PI / 2; pad.position.set(S0.x, .02, S0.z); ST.add(pad); R.sellPad = pad;
    const W0 = STATION.ship; const sw2 = new THREE.Group(); sw2.position.set(-4.75, 0, W0.z); ST.add(sw2);
    sw2.add(at(box(.6, 1.2, 1.5, M.dark), 0, .6, 0)); sw2.add(at(box(.2, .9, 1.4, M.darker), .2, 1.65, 0, 0, 0, -.2));
    const tsc = new THREE.Mesh(new THREE.PlaneGeometry(1.3, .8), screenMat(T.term, 1.5)); tsc.position.set(.32, 1.67, 0); tsc.rotation.order = 'YXZ'; tsc.rotation.set(-.2, Math.PI / 2, 0); sw2.add(tsc);
    label('SHIPWRIGHT', '#5fe3ff', -sw + .03, 2.75, W0.z, Math.PI / 2, 2.2);
    const B0 = STATION.bait; const bc = new THREE.Group(); bc.position.set(-4.75, 0, B0.z); ST.add(bc);
    bc.add(at(box(.6, 1.0, 1.4, steel), 0, .5, 0));
    const bloodM = new THREE.MeshStandardMaterial({ color: 0x8a0010, emissive: 0xff1020, emissiveIntensity: 1.6, roughness: .2, transparent: true, opacity: .9, fog: false });
    for (let k = 0; k < 4; k++) { bc.add(at(cyl(.11, .11, .32, bloodM, 12), .05, 1.18, -.45 + k * .3)); bc.add(at(cyl(.12, .12, .05, M.pipe, 12), .05, 1.36, -.45 + k * .3)); }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, 1.6, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xff3040, transparent: true, opacity: .35, emissive: 0xff0010, emissiveIntensity: .8, side: THREE.DoubleSide, fog: false, depthWrite: false })); tank.position.set(.1, 2.0, 0); bc.add(tank);
    label('BOSS BLOOD', '#ff4b4b', -sw + .03, 2.75, B0.z, Math.PI / 2, 2.2);
    for (const [x, z, s2] of [[3.8, sz0 + 1.2, .8], [4.3, sz0 + 1.3, .6], [-3.9, sz1 - 1.2, .9], [3.9, sz1 - 1.4, .7]]) ST.add(at(new THREE.Mesh(new THREE.BoxGeometry(s2, s2, s2), std({ map: T.crate, roughness: .6, metalness: .4, fog: false })), x, s2 / 2, z, 0, Math.random()));
    R.stationLight = new THREE.PointLight(0xffe2c0, 0, 18, 1.4); R.stationLight.position.set(0, 3.1, (sz0 + sz1) / 2); I.add(R.stationLight);
    const wc = document.createElement('canvas'); wc.width = 256; wc.height = 64; { const g = wc.getContext('2d'); g.fillStyle = '#2a3038'; g.fillRect(0, 0, 256, 64); for (let x = 10; x < 256; x += 40) { g.fillStyle = '#ffd890'; g.fillRect(x, 22, 24, 16); } }
    const wt = new THREE.CanvasTexture(wc); wt.colorSpace = THREE.SRGBColorSpace; wt.wrapS = THREE.RepeatWrapping; wt.repeat.x = 3;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(sw * 2 + .6, sh + .6, sz1 - sz0 + .6), std({ map: wt, emissiveMap: wt, emissive: 0xffc080, emissiveIntensity: 1.4, roughness: .5, metalness: .5 })); shell.position.set(0, sh / 2, (sz0 + sz1) / 2); ST.add(shell);
    const tun = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, sz0 - 10.3, 16, 1, true), std({ color: 0x8a949c, metalness: .6, roughness: .5 })); tun.rotation.x = Math.PI / 2; tun.position.set(0, 1.25, (10.3 + sz0) / 2); ST.add(tun);
  }
  // ---- water inside ----
  const wm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 0.0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vP; uniform float uT; void main(){ vUv=uv; vec3 p=position; p.z+=sin(p.x*3.0+uT*2.0)*0.03+sin(p.y*2.2-uT*1.7)*0.03; vP=p; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);} `,
    fragmentShader: `varying vec2 vUv; varying vec3 vP; uniform float uT; uniform float uA;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){ vec2 q=vP.xy*1.6; float w=n(q+vec2(uT*.5,uT*.3))*.6+n(q*2.3-vec2(uT*.4,-uT*.6))*.4;
        vec3 c=mix(vec3(.01,.07,.09),vec3(.04,.26,.3),w); c+=pow(w,7.)*vec3(.9,.9,.8); gl_FragColor=vec4(c,uA*(.62+w*.18)); }`
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2 - .02, z1 - z0 - .02, 24, 60), wm); water.rotation.x = -Math.PI / 2; water.position.set(0, 0, (z0 + z1) / 2); water.visible = false; I.add(water); R.water = water;
  return R;
}

// ---------- leak (spray particles) ----------
export function makeLeak(slot) {
  const [x, y, z, nx, ny, nz] = LEAK_SLOTS[slot];
  const N = 70; const geo = new THREE.BufferGeometry(); const pos = new Float32Array(N * 3); const vel = new Float32Array(N * 3); const life = new Float32Array(N);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: .07, color: 0xbfefff, transparent: true, opacity: .9, depthWrite: false, fog: false, map: T.glow, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  const g = new THREE.Group(); g.add(pts);
  const jet = new THREE.Mesh(new THREE.ConeGeometry(.12, .9, 10, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.8, 2.2), transparent: true, opacity: .45, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  jet.position.set(x + nx * .45, y + ny * .45, z + nz * .45); jet.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(nx, ny, nz)); g.add(jet);
  const crack = new THREE.Mesh(new THREE.CircleGeometry(.18, 8), new THREE.MeshBasicMaterial({ color: 0x050505, fog: false })); crack.position.set(x + nx * .02, y + ny * .02, z + nz * .02); crack.lookAt(x + nx, y + ny, z + nz); g.add(crack);
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffd38a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false })); spark.position.copy(crack.position).addScaledVector(new THREE.Vector3(nx, ny, nz), .1); spark.scale.set(.8, .8, 1); g.add(spark);
  for (let i = 0; i < N; i++) life[i] = -Math.random();
  return {
    group: g, slot, spark, jet,
    update(dt, waterY, patching) {
      const p = pos; const k = patching ? .35 : 1;
      jet.scale.set(1, (0.8 + Math.random() * .4) * k, 1);
      for (let i = 0; i < N; i++) {
        life[i] -= dt;
        if (life[i] <= 0) {
          life[i] = .5 + Math.random() * .5;
          p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
          const sp = (3 + Math.random() * 3) * k; const j = .35;
          vel[i * 3] = (nx + (Math.random() - .5) * j) * sp; vel[i * 3 + 1] = (ny + (Math.random() - .5) * j) * sp + 1; vel[i * 3 + 2] = (nz + (Math.random() - .5) * j) * sp;
        }
        vel[i * 3 + 1] -= 9.8 * dt;
        p[i * 3] += vel[i * 3] * dt; p[i * 3 + 1] += vel[i * 3 + 1] * dt; p[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (p[i * 3 + 1] < Math.max(0.02, waterY)) { p[i * 3 + 1] = Math.max(.02, waterY); vel[i * 3] *= .3; vel[i * 3 + 2] *= .3; vel[i * 3 + 1] = Math.abs(vel[i * 3 + 1]) * .15; }
      }
      geo.attributes.position.needsUpdate = true;
      spark.material.opacity = patching ? .6 + Math.random() * .8 : 0; spark.scale.setScalar(patching ? .4 + Math.random() * .6 : .1);
    }
  };
}
export function makePatch(slot) {
  const [x, y, z, nx, ny, nz] = LEAK_SLOTS[slot];
  const g = new THREE.Group(); const p = box(.5, .5, .04, M.pipe); g.add(p);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(at(cyl(.03, .03, .05, M.dark, 6), a * .19, b * .19, .03, Math.PI / 2));
  const weld = new THREE.Mesh(new THREE.TorusGeometry(.2, .02, 4, 16), new THREE.MeshStandardMaterial({ color: 0x3a3020, emissive: 0xff6010, emissiveIntensity: 1.5, fog: false })); g.add(weld); g.userData.weld = weld;
  g.position.set(x + nx * .03, y + ny * .03, z + nz * .03); g.lookAt(x + nx, y + ny, z + nz); g.rotateZ(Math.random() * 3);
  return g;
}

// ---------- diver ----------
const nameCache = {};
export function nameTag(name, color) {
  const c = cv(256, 64, (g, w, h) => {
    g.font = 'bold 34px Barlow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.65)'; g.strokeText(name, w / 2, h / 2); g.fillStyle = color; g.fillText(name, w / 2, h / 2);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(c), transparent: true, depthWrite: false, fog: false })); s.scale.set(1.1, .275, 1); return s;
}
export function makeDiver(name, color) {
  const g = new THREE.Group();
  const suit = std({ color, roughness: .6, metalness: .1, fog: false });
  const dark = M.darker, metal = M.pipe;
  const brass = std({ color: 0xb8893a, metalness: .9, roughness: .32, fog: false });
  const torso = new THREE.Group(); torso.position.y = .95; g.add(torso);
  torso.add(at(new THREE.Mesh(new THREE.CapsuleGeometry(.23, .5, 6, 14), suit), 0, .2, 0));
  torso.add(at(new THREE.Mesh(new THREE.TorusGeometry(.235, .045, 8, 18), dark), 0, -.06, 0, Math.PI / 2));
  for (const s of [-1, 1]) torso.add(at(box(.16, .1, .2, dark), s * .27, .5, 0));
  torso.add(at(box(.18, .14, .05, M.lampCool), 0, .32, -.23));
  const pack = new THREE.Group(); pack.position.set(0, .25, .26); torso.add(pack);
  pack.add(box(.42, .5, .14, dark));
  for (const s of [-1, 1]) pack.add(at(cyl(.085, .085, .58, M.yellow, 12), s * .11, .05, .09));
  const head = new THREE.Group(); head.position.y = .74; torso.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(.27, 22, 16), brass));
  head.add(at(new THREE.Mesh(new THREE.CylinderGeometry(.2, .24, .1, 18), brass), 0, -.25, 0));
  const face = new THREE.Mesh(new THREE.CircleGeometry(.15, 24), std({ color: 0x06121a, roughness: .05, metalness: .9, emissive: 0x0b3548, fog: false })); face.position.set(0, .01, -.262); face.rotation.y = Math.PI; head.add(face);
  head.add(at(new THREE.Mesh(new THREE.TorusGeometry(.155, .03, 8, 24), brass), 0, .01, -.255));
  for (const s of [-1, 1]) { const port = new THREE.Mesh(new THREE.CircleGeometry(.07, 16), face.material); port.position.set(s * .262, .02, -.03); port.rotation.y = s * Math.PI / 2; head.add(port); head.add(at(new THREE.Mesh(new THREE.TorusGeometry(.075, .02, 6, 16), brass), s * .258, .02, -.03, 0, s * Math.PI / 2)); }
  head.add(at(box(.12, .1, .08, suit), 0, .2, -.18));
  const lamp = cyl(.035, .045, .07, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.2, 1.0) }), 8); lamp.rotation.x = Math.PI / 2; lamp.position.set(0, .2, -.24); head.add(lamp);
  const limb = (r, l, x, y, parent) => { const p = new THREE.Group(); p.position.set(x, y, 0); const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), suit); m.position.y = -l / 2 - r * .5; p.add(m); const glove = new THREE.Mesh(new THREE.SphereGeometry(r * 1.15, 8, 6), dark); glove.position.y = -l - r; p.add(glove); parent.add(p); return p; };
  const armL = limb(.08, .42, -.36, .42, torso), armR = limb(.08, .42, .36, .42, torso);
  const legL = limb(.1, .5, -.14, .75, g), legR = limb(.1, .5, .14, .75, g);
  // wrench in right hand
  const wr = new THREE.Group(); wr.position.set(0, -.6, -.08); wr.add(box(.04, .04, .32, metal)); armR.add(wr);
  const tag = nameTag(name, color); tag.position.y = 2.15; g.add(tag);
  g.userData = { torso, armL, armR, legL, legR, head, tag, phase: 0 };
  return g;
}
export function poseDiver(d, { walk = 0, seated = false, patch = false, dt = .016, t = 0 }) {
  const u = d.userData; u.phase += dt * walk * 9;
  const s = Math.sin(u.phase) * Math.min(1, walk);
  if (seated) {
    u.legL.rotation.x = u.legR.rotation.x = -1.45; u.torso.position.y = .55 + .95 - .95 + .55 * 0 + .55; u.torso.position.y = .55;
    u.legL.position.y = u.legR.position.y = .55 - .2 + .2; u.legL.position.z = u.legR.position.z = 0;
    u.armL.rotation.x = u.armR.rotation.x = -1.0 + Math.sin(t * 2) * .05;
  } else {
    u.torso.position.y = .95 + Math.abs(s) * .04; u.legL.position.y = u.legR.position.y = .75;
    u.legL.rotation.x = s * .6; u.legR.rotation.x = -s * .6; u.armL.rotation.x = -s * .5;
    u.armR.rotation.x = patch ? -1.5 + Math.sin(t * 30) * .12 : s * .5;
  }
}

// ---------- creatures ----------
function vcolorize(geo, top, belly, axis = 1) {
  const p = geo.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(top), b = new THREE.Color(belly), tmp = new THREE.Color();
  let mn = Infinity, mx = -Infinity; for (let i = 0; i < p.count; i++) { const v = p.getComponent(i, axis); mn = Math.min(mn, v); mx = Math.max(mx, v); }
  for (let i = 0; i < p.count; i++) { const t = (p.getComponent(i, axis) - mn) / (mx - mn); tmp.copy(b).lerp(a, THREE.MathUtils.smoothstep(t, .3, .6)); c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
}
function finGeo(pts, d = .08) { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g; }
function teeth(n, rx, ry, len, y0 = 0, arcFrom = 0, arcTo = Math.PI) {
  const gs = []; for (let i = 0; i < n; i++) { const a = arcFrom + (arcTo - arcFrom) * (i + .5) / n; const g = new THREE.ConeGeometry(.06 * len * 4, len, 5); g.rotateX(Math.PI); g.translate(Math.cos(a) * rx, y0 - len / 2, Math.sin(a) * ry * -1); gs.push(g); }
  return mergeGeometries(gs);
}
const toothM = () => std({ color: 0xe8e2d0, roughness: .4 });
export function makeCreature(type) {
  const g = new THREE.Group(); const U = { type, parts: [], segs: null, tail: null, eyes: [] };
  g.userData = U;
  const FISH = { shark: [0x2f4555, 0xc8d3d6, 1.25, .85, .95, 1, 1], piranha: [0x3a3f48, 0xd8402a, .38, .85, .95, 1, 1], barracuda: [0x4d5b66, 0xdfe6ea, .62, .5, .55, 1.35, .8], grouper: [0x5a4a32, 0xd0ae7c, .95, 1.2, 1.15, .85, 1.3], viperfish: [0x0d1216, 0x24384a, .72, .6, .7, 1.2, 1.4], gulper: [0x0d0910, 0x2e1a30, 1.5, 1.0, 1.05, 1.05, 2.0] };
  if (FISH[type]) { const F = FISH[type];
    const prof = [[0, -3.4], [.3, -3.0], [.75, -1.9], [1.1, -.4], [1.15, .5], [1.0, 1.7], [.7, 2.6], [.2, 3.25], [0, 3.35]].map(([r, y]) => new THREE.Vector2(r, y));
    const bg = new THREE.LatheGeometry(prof, 24); bg.rotateX(-Math.PI / 2); bg.scale(F[3], F[4], F[5]); vcolorize(bg, F[0], F[1]);
    const skin = std({ vertexColors: true, roughness: .55, metalness: .1 }); g.add(new THREE.Mesh(bg, skin));
    const finM = std({ color: 0x2a3d4c, roughness: .6 });
    const dorsal = new THREE.Mesh(finGeo([[0, 0], [1.4, 0], [.2, 1.7]]), finM); dorsal.rotation.y = Math.PI / 2; dorsal.position.set(0, .85, .2); g.add(dorsal);
    for (const s of [-1, 1]) { const pf = new THREE.Mesh(finGeo([[0, 0], [1.1, 0], [1.6, -1.2]]), finM); pf.rotation.set(0, Math.PI / 2, s * .9); pf.position.set(s * .8, -.45, -.8); pf.scale.z = s; g.add(pf); }
    const tail = new THREE.Group(); tail.position.z = 2.9; g.add(tail);
    tail.add(new THREE.Mesh(finGeo([[0, 0], [1.6, 1.9], [1.1, 0], [1.4, -1.3]]), finM)); tail.children[0].rotation.y = -Math.PI / 2; U.tail = tail;
    const jawM = std({ color: 0x5a1010, roughness: .7 });
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(.55, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), jawM); mouth.scale.set(1.1 * F[6], .7 * F[6], 1); mouth.position.set(0, -.35, -2.4 * F[5]); g.add(mouth);
    const tth = new THREE.Mesh(teeth(14, .55, .5, .22, -.05, 0, Math.PI), toothM()); tth.position.set(0, -.25, -2.4 * F[5]); tth.scale.setScalar(F[6]); g.add(tth);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.2, .4) })); e.position.set(s * .5 * F[3], .15, -2.45 * F[5]); g.add(e); U.eyes.push(e); }
    if (type === 'viperfish' || type === 'gulper') for (let k = 0; k < 8; k++) { const ph = new THREE.Mesh(new THREE.SphereGeometry(.07, 6, 4), new THREE.MeshBasicMaterial({ color: type === 'gulper' ? new THREE.Color(3, .6, 2.6) : new THREE.Color(.4, 2.4, 3.4) })); ph.position.set((k % 2 ? 1 : -1) * .55 * F[3], -.5, -1.6 + k * .45); g.add(ph); }
    U.base = F[2]; g.scale.setScalar(U.base);
  } else if (type === 'angler') {
    const bg = new THREE.SphereGeometry(1.5, 28, 20); bg.scale(1.1, 1.0, 1.25);
    const pa = bg.attributes.position; for (let i = 0; i < pa.count; i++) { const z = pa.getZ(i); if (z < -0.6) pa.setY(i, pa.getY(i) * (1 + (z + .6) * .25)); }
    vcolorize(bg, 0x1d1a22, 0x3b2c30); g.add(new THREE.Mesh(bg, std({ vertexColors: true, roughness: .85 })));
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), std({ color: 0x1a0204, roughness: 1 })); mouth.scale.set(1.25, .8, 1); mouth.position.set(0, -.25, -1.86); mouth.rotation.y = Math.PI; g.add(mouth);
    const tm = toothM(); const tt = new THREE.Mesh(teeth(16, 1.15, .1, .55, 0, 0, Math.PI), tm); tt.rotation.x = -Math.PI / 2; tt.position.set(0, .45, -1.75); tt.scale.y = .7; g.add(tt);
    const tb = new THREE.Mesh(teeth(14, 1.1, .1, .45, 0, 0, Math.PI), tm); tb.rotation.x = Math.PI / 2; tb.position.set(0, -.9, -1.75); tb.scale.y = .7; g.add(tb);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.3, -.6), new THREE.Vector3(0, 2.6, -1.2), new THREE.Vector3(0, 2.7, -2.6), new THREE.Vector3(0, 1.9, -3.4)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, .06, 6), std({ color: 0x2a2228 })));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 5, 3.6) })); bulb.position.set(0, 1.8, -3.45); g.add(bulb);
    const bs = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0x7dffd0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); bs.scale.set(5, 5, 1); bs.position.copy(bulb.position); g.add(bs); U.lure = bs;
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.16, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 4, 3.4) })); e.position.set(s * .9, .65, -1.35); g.add(e); U.eyes.push(e); }
    const tail = new THREE.Group(); tail.position.z = 1.8; g.add(tail);
    const tf = new THREE.Mesh(finGeo([[0, 0], [1.4, 1.2], [1.0, 0], [1.4, -1.2]]), std({ color: 0x2a2026, roughness: .8, side: THREE.DoubleSide })); tf.rotation.y = -Math.PI / 2; tail.add(tf); U.tail = tail;
    U.base = 1.5; g.scale.setScalar(1.5);
  } else {
    // eel / leviathan: segmented chain
    const levi = type === 'levi'; const N = levi ? 26 : 16; const R0 = levi ? 3.2 : .7; const sp = levi ? 2.2 : .62;
    const skin = std({ color: levi ? 0x1b1730 : 0x14302a, roughness: .5, metalness: .2, emissive: levi ? 0x200a40 : 0x002018, emissiveIntensity: 1 });
    const spotM = new THREE.MeshBasicMaterial({ color: levi ? new THREE.Color(2.4, .8, 4) : new THREE.Color(.4, 3.2, 2.6) });
    const sg = new THREE.SphereGeometry(1, 16, 12); const dotG = new THREE.SphereGeometry(1, 6, 4);
    const segs = [];
    for (let i = 0; i < N; i++) {
      const r = R0 * (i === 0 ? 1.05 : Math.max(.15, 1 - Math.pow(i / N, 1.3) * .85));
      const m = new THREE.Mesh(sg, skin); m.scale.set(r, r * .85, r * 1.25);
      if (i % 2 === 0 && i > 0) for (const s of [-1, 1]) { const d = new THREE.Mesh(dotG, spotM); d.scale.setScalar(.14); d.position.set(s * .82, .25, 0); m.add(d); }
      if (i === 0) {
        for (const s of [-1, 1]) { const e = new THREE.Mesh(dotG, new THREE.MeshBasicMaterial({ color: levi ? new THREE.Color(4, .6, .6) : new THREE.Color(4, 3.5, .5) })); e.scale.setScalar(.16); e.position.set(s * .55, .35, -.6); m.add(e); U.eyes.push(e); }
        const tm = new THREE.Mesh(teeth(10, .5, .5, .3, -.1, 0, Math.PI), toothM()); tm.scale.set(1 / 1, 1 / .85, 1 / 1.25); tm.position.set(0, -.15, -.55); m.add(tm);
        if (levi) for (const s of [-1, 1]) { const horn = new THREE.Mesh(new THREE.ConeGeometry(.18, 1.3, 8), std({ color: 0xd8d0c0 })); horn.position.set(s * .6, .7, .2); horn.rotation.set(-1.0, 0, s * -.4); m.add(horn); }
      }
      if (i > 2 && i % 3 === 0) { const f = new THREE.Mesh(finGeo([[0, 0], [.9, 0], [.3, .8]], .05), std({ color: levi ? 0x3a2060 : 0x1d5a48, side: THREE.DoubleSide })); f.rotation.y = Math.PI / 2; f.position.set(0, .7, -.4); m.add(f); }
      g.add(m); segs.push({ m, p: new THREE.Vector3(0, 0, i * sp) });
    }
    U.segs = segs; U.sp = sp;
  }
  // a pulsing hit flash light-weight sprite
  const hf = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0x8ff0ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); hf.scale.setScalar(type === 'levi' ? 30 : 10); g.add(hf); U.flash = hf;
  return g;
}

// ---------- treasures ----------
const TM = {};
function tmats() {
  if (TM.gold) return TM;
  TM.gold = std({ color: 0xe0b040, metalness: 1, roughness: .22, emissive: 0x6a4500, emissiveIntensity: 1 });
  TM.wood = std({ color: 0x5b3a1e, roughness: .85 });
  TM.clay = std({ color: 0xb0603a, roughness: .9 });
  TM.iron = std({ color: 0x3a3a3e, metalness: .85, roughness: .45 });
  TM.brass = std({ color: 0xc89b3c, metalness: 1, roughness: .3, emissive: 0x3a2400, emissiveIntensity: .8 });
  TM.shell = std({ color: 0xd8c8b8, roughness: .6 });
  TM.bone = std({ color: 0xe6dcc6, roughness: .6, emissive: 0x2a2010, emissiveIntensity: .5 });
  TM.cry = std({ color: 0x9d5cff, emissive: 0x7a2cff, emissiveIntensity: 2.6, roughness: .15, flatShading: true });
  TM.cry2 = std({ color: 0x4fe0ff, emissive: 0x20b8ff, emissiveIntensity: 2.2, roughness: .15, flatShading: true });
  TM.alien = std({ color: 0x101418, metalness: .9, roughness: .2 });
  TM.alienG = new THREE.MeshBasicMaterial({ color: new THREE.Color(.4, 4, 3) });
  TM.heart = std({ color: 0xff2050, emissive: 0xff1040, emissiveIntensity: 3, roughness: .2, flatShading: true });
  TM.cratex = std({ map: T.crate, emissiveMap: T.crate, emissive: 0xffb020, emissiveIntensity: 2, roughness: .5, metalness: .5 });
  return TM;
}
export function makeTreasure(t) {
  const X = tmats(); const g = new THREE.Group(); const inner = new THREE.Group(); g.add(inner); const ty = t.type;
  const add = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { at(o, x, y, z, rx, ry, rz); inner.add(o); return o; };
  if (ty === 'crate') { add(new THREE.Mesh(new THREE.BoxGeometry(1.3, 1, 1), X.cratex), 0, .5); add(box(1.36, .12, 1.06, M.hullDark), 0, .2); add(box(1.36, .12, 1.06, M.hullDark), 0, .85); }
  else if (ty === 'amphora') { const prof = [[0, 0], [.25, .05], [.45, .4], [.5, .8], [.35, 1.2], [.15, 1.4], [.18, 1.6], [0, 1.6]].map(([r, y]) => new THREE.Vector2(r, y)); add(new THREE.Mesh(new THREE.LatheGeometry(prof, 16), X.clay), 0, 0, 0, 0, 0, .9); for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.TorusGeometry(.15, .04, 6, 10, Math.PI), X.clay), s * .25 + .45, .55, 0, 0, 0, 1.2); }
  else if (ty === 'chest') { add(box(1.5, .8, .95, X.wood), 0, .4); const lid = add(new THREE.Mesh(new THREE.CylinderGeometry(.48, .48, 1.5, 16, 1, false, 0, Math.PI), X.wood), 0, .8, -.1); lid.rotation.set(-.45, 0, Math.PI / 2); for (const x of [-.55, 0, .55]) add(box(.1, .84, 1.0, X.brass), x, .4); add(box(1.35, .12, .8, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 2.4, .6) })), 0, .82); }
  else if (ty === 'pearl') { const sh = new THREE.SphereGeometry(1.1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2); add(new THREE.Mesh(sh, X.shell), 0, .1, 0, Math.PI, 0, 0).scale.set(1, .4, 1); const top = add(new THREE.Mesh(sh, X.shell), 0, .2, .4, -.9); top.scale.set(1, .4, 1); add(new THREE.Mesh(new THREE.SphereGeometry(.38, 18, 14), std({ color: 0xffffff, emissive: 0xffd8f0, emissiveIntensity: 1.6, roughness: .1, metalness: .3 })), 0, .45, 0); }
  else if (ty === 'safe') { add(box(1.2, 1.3, 1.1, X.iron), 0, .65); add(new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, .1, 16), X.brass), 0, .7, -.58, Math.PI / 2); add(box(.08, .4, .08, X.brass), .35, .7, -.58); add(box(1.24, .1, 1.14, X.brass), 0, 1.3); }
  else if (ty === 'bell') { const prof = [[0, 1.4], [.25, 1.35], [.4, 1.1], [.5, .5], [.75, 0], [.8, -.05]].map(([r, y]) => new THREE.Vector2(r, y)); add(new THREE.Mesh(new THREE.LatheGeometry(prof, 20), X.brass), 0, .1, 0, 0, 0, .5); add(new THREE.Mesh(new THREE.TorusGeometry(.2, .06, 6, 12), X.brass), -.6, 1.3, 0, 0, 0, .5); }
  else if (ty === 'idol') { add(box(1.1, .4, 1.1, M.stone), 0, .2); add(cyl(.32, .42, 1.1, X.gold, 12), 0, .95); add(new THREE.Mesh(new THREE.SphereGeometry(.36, 16, 12), X.gold), 0, 1.75); for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 4, 4.5) })), s * .13, 1.8, -.31); add(new THREE.Mesh(new THREE.TorusGeometry(.45, .06, 8, 20), X.gold), 0, 2.2, 0, Math.PI / 2 - .3); }
  else if (ty === 'mask') { const m = add(new THREE.Mesh(new THREE.SphereGeometry(.7, 20, 14, 0, Math.PI), X.gold), 0, .55, 0, -1.2); m.scale.set(1, 1.3, .5); for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 4, 3.5) })), s * .25, .75, .25); add(new THREE.Mesh(new THREE.ConeGeometry(.6, .9, 10, 1, true), X.gold), 0, 1.4, -.1, -.4); }
  else if (ty === 'head') { const h = add(new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), M.stone), 0, 1.4); h.scale.set(1, 1.25, 1); add(box(.6, 1.1, .8, M.stone), 0, 1.4, -1.5); for (const s of [-1, 1]) add(new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(.4, 3, 3.6) })), s * .6, 2.0, -1.4); add(box(3.4, .4, 2.4, X.gold), 0, 3.3, 0); }
  else if (ty === 'crystal') { for (let i = 0; i < 6; i++) { const o = add(new THREE.Mesh(new THREE.OctahedronGeometry(.4, 0), i % 2 ? X.cry2 : X.cry), Math.cos(i * 1.1) * .45, .7, Math.sin(i * 1.1) * .45, (Math.random() - .5) * .8, Math.random() * 3, (Math.random() - .5) * .8); o.scale.set(.8, 2.4 + Math.random() * 1.4, .8); } }
  else if (ty === 'fossil') { for (let i = 0; i < 7; i++) add(new THREE.Mesh(new THREE.SphereGeometry(.35 - i * .03, 10, 8), X.bone), 0, .4, -1.2 + i * .4); for (let i = 1; i < 6; i++) add(new THREE.Mesh(new THREE.TorusGeometry(.6 - i * .05, .05, 6, 12, Math.PI), X.bone), 0, .35, -1.2 + i * .4, 0, Math.PI / 2, Math.PI); add(new THREE.Mesh(new THREE.SphereGeometry(.55, 12, 10), X.bone), 0, .5, -1.7).scale.set(1, .7, 1.4); }
  else if (ty === 'relic') { add(new THREE.Mesh(new THREE.OctahedronGeometry(.8, 0), X.alien), 0, 1.1).scale.set(1, 1.6, 1); add(new THREE.Mesh(new THREE.TorusGeometry(.9, .06, 6, 30), X.alienG), 0, 1.1, 0, Math.PI / 2); add(new THREE.Mesh(new THREE.TorusGeometry(1.1, .04, 6, 30), X.alienG), 0, 1.1, 0, .6, .4); g.userData.spin = inner.children[1]; }
  else if (ty === 'trophy') {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(.45, 2.2, 10), std({ color: 0xf3ead2, roughness: .35, emissive: 0x401010, emissiveIntensity: .8 })); fang.position.y = 1.5; fang.rotation.z = .25; inner.add(fang);
    add(cyl(.7, .9, .5, X.iron, 16), 0, .25, 0); add(new THREE.Mesh(new THREE.TorusGeometry(.75, .08, 8, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, .5, .4) })), 0, .55, 0, Math.PI / 2);
    for (let i = 0; i < 3; i++) add(new THREE.Mesh(new THREE.TorusGeometry(1.1 + i * .25, .04, 6, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, .6, .3) })), 0, 1.2 + i * .4, 0, Math.PI / 2 + i * .3, i);
    g.userData.spin = inner.children[inner.children.length - 1];
  }
  else if (ty === 'carcass') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(.9, 16, 10), std({ color: 0x8a8f94, roughness: .7 })); body.scale.set(.7, .55, 1.7); body.position.y = .55; body.rotation.z = Math.PI * .9; inner.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(.86, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0xe8d8d0, roughness: .6 })); belly.scale.set(.68, .5, 1.65); belly.position.y = .62; inner.add(belly);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(.6, .9, 4), std({ color: 0x6a7076, roughness: .7 })); tail.rotation.x = -Math.PI / 2; tail.scale.set(1, .2, 1); tail.position.set(0, .55, 1.9); inner.add(tail);
    for (let k = 0; k < 3; k++) { const gash = new THREE.Mesh(new THREE.BoxGeometry(.08, .05, .5), std({ color: 0x8a1010, roughness: .5 })); gash.position.set(.45, .7 - k * .12, -.3 + k * .35); gash.rotation.y = .4; inner.add(gash); }
  }
  else { const h = add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 1), X.heart), 0, 2); g.userData.core = h; for (let i = 0; i < 3; i++) { const r = add(new THREE.Mesh(new THREE.TorusGeometry(2.2 + i * .5, .06, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, .5, 1.2) })), 0, 2, 0, Math.random() * 3, Math.random() * 3); g.userData['r' + i] = r; } }
  const glowC = TTYPE[ty].glow;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: glowC, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .6 }));
  sp.scale.setScalar(ty === 'heart' ? 16 : ty === 'head' || ty === 'trophy' ? 9 : 5); sp.position.y = ty === 'heart' ? 2 : .8; g.add(sp);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(.35, .9, 70, 10, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(glowC).multiplyScalar(.5), transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  col.position.y = 35; col.visible = false; g.add(col);
  g.userData.inner = inner; g.userData.col = col; g.userData.glow = sp; inner.rotation.y = t.rot;
  return g;
}

// ---------- claw ----------
export function buildClaw() {
  const g = new THREE.Group();
  const head = new THREE.Group(); g.add(head);
  head.add(at(cyl(.55, .7, .9, M.hullYellow, 18), 0, .1, 0));
  head.add(at(new THREE.Mesh(new THREE.TorusGeometry(.62, .08, 6, 20), M.hullDark), 0, .55, 0, Math.PI / 2));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.6, .06, 6, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(.6, 3, 2.4) })); ring.rotation.x = Math.PI / 2; ring.position.y = -.35; head.add(ring);
  const fingers = [];
  for (let i = 0; i < 3; i++) {
    const piv = new THREE.Group(); const a = i / 3 * Math.PI * 2; piv.position.set(Math.cos(a) * .5, -.35, Math.sin(a) * .5); piv.rotation.y = -a;
    const up = box(.14, .9, .16, M.hullDark); up.position.set(.0, -.45, 0); piv.add(up);
    const lo = new THREE.Group(); lo.position.set(0, -.9, 0); const lb = box(.12, .7, .14, M.hullYellow); lb.position.y = -.35; lo.add(lb); const tipM = box(.1, .2, .2, M.hullDark); tipM.position.set(-.08, -.72, 0); lo.add(tipM); piv.add(lo);
    piv.userData.lo = lo; head.add(piv); fingers.push(piv);
  }
  const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xbff6ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .35 })); lamp.scale.setScalar(1.2); lamp.position.y = -.4; head.add(lamp);
  const spot = new THREE.SpotLight(0xd8f4ff, 220, 32, .7, .6, 1.4); spot.position.set(0, -.3, 0); const tg = new THREE.Object3D(); tg.position.set(0, -10, 0); head.add(tg); spot.target = tg; head.add(spot);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1, 6), M.hullDark); g.add(cable);
  const cable2 = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(.15, .8, .7) })); g.add(cable2);
  return { group: g, head, fingers, cable, cable2, ring, spot };
}
export function setClaw(C, open) { for (const f of C.fingers) { f.rotation.z = THREE.MathUtils.lerp(-.15, .55, open); f.userData.lo.rotation.z = THREE.MathUtils.lerp(-.9, -.2, open); } }
