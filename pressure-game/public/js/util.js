// Shared constants, math helpers, deterministic world data
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export function angDiff(a, b) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
export function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const perm = new Uint8Array(512);
{ const r = rng(7); const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
function g2(h, x, y) { switch (h & 7) { case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y; case 4: return x; case 5: return -x; case 6: return y; default: return -y; } }
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); const X = xi & 255, Y = yi & 255; x -= xi; y -= yi;
  const u = fade(x), v = fade(y); const a = perm[X] + Y, b = perm[X + 1] + Y;
  return lerp(lerp(g2(perm[a], x, y), g2(perm[b], x - 1, y), u), lerp(g2(perm[a + 1], x, y - 1), g2(perm[b + 1], x - 1, y - 1), u), v) * 0.7;
}
export function fbm(x, y, o = 4) { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < o; i++) { s += noise(x * f, y * f) * a; n += a; a *= 0.5; f *= 2.03; } return s / n; }

// ---------- World: a vast ocean pit. Terraced shelves separated by sheer walls, down to ~10,900 m ----------
export const WORLD = { x0: -2700, x1: 2700, z0: -2700, z1: 2700 };
// [radius from the pit centre, depth]; short radius spans are cliff walls
const PROF = [[2700, -18], [2500, -22], [1990, -75], [1910, -165], [1640, -245], [1575, -520], [1290, -650], [1205, -1260], [940, -1460], [835, -2700], [580, -3150], [455, -5300], [270, -5750], [170, -10600], [125, -10850], [0, -10900]];
export function baseDepth(r) {
  if (r >= PROF[0][0]) return PROF[0][1];
  for (let i = 0; i < PROF.length - 1; i++) {
    const [r0, d0] = PROF[i], [r1, d1] = PROF[i + 1];
    if (r >= r1) { const t = (r0 - r) / (r0 - r1); const s = r0 - r1 < 130 ? t * t * (3 - 2 * t) : t; return d0 + (d1 - d0) * s; }
  }
  return PROF[PROF.length - 1][1];
}
export const OUTPOST = { x: 0, z: -2250 };
export const DOCK = { x: 0, y: -18, z: -2214, yaw: Math.PI };
export function terrainH(x, z) {
  const r0 = Math.hypot(x, z), ang = Math.atan2(z, x);
  const r = r0 + fbm(Math.cos(ang) * 3 + 11, Math.sin(ang) * 3 + r0 * .002, 3) * 55 * smooth(120, 420, r0);
  let h = baseDepth(r); const dep = -h; const amp = Math.min(40, 12 + dep * .006) * (.3 + .7 * smooth(60, 200, r0));
  h += fbm(x * .006 + 3.1, z * .006, 5) * amp * 1.6;
  h += (1 - Math.abs(noise(x * .025, z * .025))) * amp * .3 - amp * .15;
  // strata ledges on the walls
  h += Math.sin(h * .06) * Math.min(8, dep * .004);
  const ax = Math.max(Math.abs(x), Math.abs(z)); if (ax > 2550) h += (ax - 2550) * .6;
  const od = Math.hypot(x - OUTPOST.x, z - OUTPOST.z); if (od < 80) h = lerp(-34 + fbm(x * .05, z * .05, 2) * 3, h, smooth(40, 80, od));
  return Math.min(h, -4);
}
export const ZONES = [
  { name: 'Sunlit Shallows', d: 0 }, { name: 'Kelp Shelf', d: 150 }, { name: 'Wreck Shelf', d: 480 },
  { name: 'Sunken Ruins', d: 1150 }, { name: 'Abyssal Plain', d: 2600 }, { name: 'Hadal Ledge', d: 5200 }, { name: 'Challenger Deep', d: 9500 }];
export const zoneOf = d => { let z = 0; for (let i = 0; i < ZONES.length; i++) if (d >= ZONES[i].d) z = i; return z; };
export const atm = d => 1 + d / 10.06;
const polar = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];

// ---------- Sub interior (local coords; floor y=0, forward = -z) ----------
export const SUBI = { hw: 2.2, h: 3, z0: -6.6, z1: 10, bulk: [-2.2, 3.8] };
export const SEAT = { pilot: { x: -0.9, z: -4.35, y: 1.22 }, nav: { x: 1.05, z: -4.2, y: 1.22 }, claw: { x: 1.15, z: 0.15, y: 1.22 } };
export const TERMINAL = { x: -1.9, z: 0.8 };
export const HOLO = { x: -1.15, z: 2.7 };
export const COLL = [
  [-2.3, 2.3, -6.8, -5.55],
  [-1.4, -0.4, -4.85, -3.85], [0.55, 1.55, -4.7, -3.7],
  [-2.3, -0.78, -2.35, -2.05], [0.78, 2.3, -2.35, -2.05],
  [-2.3, -0.78, 3.65, 3.95], [0.78, 2.3, 3.65, 3.95],
  [-2.3, -1.7, 0.3, 1.3], [1.7, 2.3, 1.1, 3.3], [1.8, 2.3, -1.6, -0.8],
  [1.72, 2.3, -0.45, 0.75], [0.85, 1.5, -0.18, 0.48], [-1.65, -0.65, 2.25, 3.15],
  [-0.95, 0.95, 7.25, 9.15], [-2.3, -0.95, 4.3, 7.0], [1.35, 2.3, 4.9, 7.6], [-2.3, 2.3, 9.7, 10.4]
];
export const LEAK_SLOTS = [
  [-2.17, 1.9, -3.2, 1, 0, 0], [2.17, 1.1, -3.0, -1, 0, 0], [0.4, 2.97, -3.6, 0, -1, 0],
  [-2.17, 1.2, -1.2, 1, 0, 0], [2.17, 2.3, -0.2, -1, 0, 0], [-2.17, 2.3, 2.9, 1, 0, 0],
  [2.17, 1.9, 3.5, -1, 0, 0], [-0.6, 2.97, 1.4, 0, -1, 0], [-2.17, 2.3, 8.5, 1, 0, 0],
  [2.17, 1.7, 8.7, -1, 0, 0], [0.9, 2.97, 5.6, 0, -1, 0], [-2.17, 0.7, 7.6, 1, 0, 0]];
export function collide(p, r) {
  p.x = clamp(p.x, -SUBI.hw + r, SUBI.hw - r); p.z = clamp(p.z, SUBI.z0 + 0.9 + r, SUBI.z1 - r);
  for (const [x0, x1, z0, z1] of COLL) {
    if (p.x > x0 - r && p.x < x1 + r && p.z > z0 - r && p.z < z1 + r) {
      const dl = p.x - (x0 - r), dr = (x1 + r) - p.x, df = p.z - (z0 - r), db = (z1 + r) - p.z;
      const m = Math.min(dl, dr, df, db);
      if (m === dl) p.x = x0 - r; else if (m === dr) p.x = x1 + r; else if (m === df) p.z = z0 - r; else p.z = z1 + r;
    }
  }
  return p;
}
export const roomOf = z => z < -2.2 ? 0 : z < 3.8 ? 1 : 2;
// claw: rest position of the claw head in sub-local coords (under the belly)
export const CLAW = { rest: [0, -2.3, -3.4], R: 13 };

// ---------- Economy ----------
export const UPK = ['hull', 'eng', 'lights', 'cannon', 'pumps', 'cargo', 'claw', 'ballast'];
export const UPG = {
  hull: { name: 'Hull plating', desc: 'Crush depth', vals: [260, 800, 2000, 5000, 11200], cost: [1200, 6000, 30000, 120000], fmt: v => v.toLocaleString('en-GB') + ' m' },
  ballast: { name: 'Ballast tanks', desc: 'How fast you sink and rise', vals: [8, 16, 28, 45, 70], cost: [900, 5000, 22000, 90000], fmt: v => v + ' m/s' },
  eng: { name: 'Engines', desc: 'Top speed', vals: [10, 14, 19, 25, 32], cost: [800, 4000, 18000, 70000], fmt: v => v + ' m/s' },
  lights: { name: 'Floodlights', desc: 'Light range in the dark', vals: [60, 90, 130, 180, 240], cost: [600, 3000, 14000, 60000], fmt: v => v + ' m' },
  cannon: { name: 'Pulse cannon', desc: 'Damage and fire rate', vals: [1, 1.7, 2.6, 3.8, 5.5], cost: [800, 4000, 18000, 70000], fmt: v => v.toFixed(1) + '×' },
  pumps: { name: 'Bilge pumps', desc: 'Drains flood water', vals: [0.004, 0.009, 0.015, 0.022, 0.03], cost: [600, 3000, 14000, 50000], fmt: v => (v * 100).toFixed(1) + '%/s' },
  cargo: { name: 'Storage hold', desc: 'Rack space in the hold — big finds take more room', vals: [6, 10, 16, 24, 36], cost: [500, 3000, 15000, 60000], fmt: v => v + ' spaces' },
  claw: { name: 'Claw arm', desc: 'Cable length and winch speed', vals: [25, 40, 60, 80, 110], cost: [600, 3000, 14000, 50000], fmt: v => v + ' m' },
};
export const TTYPE = {
  crate: { name: 'Salvage crate', base: 140, w: 1, glow: 0xffc23a },
  amphora: { name: 'Ancient amphora', base: 220, w: 1, glow: 0xffa860 },
  chest: { name: 'Sunken chest', base: 480, w: 1.4, glow: 0xffb347 },
  pearl: { name: 'Giant pearl clam', base: 700, w: 1.6, glow: 0xffe9f6 },
  safe: { name: "Captain's safe", base: 1700, w: 2.2, glow: 0xffd36b },
  bell: { name: 'Ship’s bell', base: 1300, w: 1.8, glow: 0xffc870 },
  idol: { name: 'Ancient idol', base: 4800, w: 1.6, glow: 0x7ff0ff },
  mask: { name: 'Golden mask', base: 6200, w: 1.2, glow: 0xffd84a },
  head: { name: 'Statue head', base: 9500, w: 3, glow: 0x9fffe8 },
  crystal: { name: 'Abyss crystal', base: 15000, w: 1.5, glow: 0xc77dff },
  fossil: { name: 'Leviathan fossil', base: 22000, w: 2.6, glow: 0xffefd0 },
  relic: { name: 'Alien relic', base: 48000, w: 1.8, glow: 0x5fffd2 },
  heart: { name: 'The Abyss Heart', base: 250000, w: 3, glow: 0xff3d6e },
};
export const TKEYS = Object.keys(TTYPE);
// how much rack space each kind of find takes in the hold
export const TSIZE = { crate: 1, amphora: 1, chest: 2, pearl: 2, safe: 2, bell: 2, idol: 2, mask: 1, head: 4, crystal: 2, fossil: 4, relic: 2, heart: 4 };
export const holdUsed = cg => cg.reduce((s, c) => s + (TSIZE[TKEYS[c[0]]] || 1), 0);
const ZT = [[['crate', 3], ['amphora', 2]], [['chest', 3], ['pearl', 2]], [['safe', 2], ['bell', 2], ['chest', 1]], [['idol', 3], ['mask', 2], ['head', 1]], [['crystal', 3], ['fossil', 2]], [['relic', 2], ['fossil', 1], ['crystal', 1]], [['relic', 1]]];
// shelves: radius bands that hold treasure (rim → floor)
const SHELF = [[2000, 2480], [1660, 1890], [1300, 1560], [950, 1190], [590, 820], [285, 440], [0, 150]];
export const CTYPE = {
  eel: { name: 'Glow eel', hp: 3, speed: 13, r: 2.2, dmg: 1, bounty: 150, dmin: 120, w: 3 },
  shark: { name: 'Ripjaw', hp: 6, speed: 15, r: 3.2, dmg: 2, bounty: 500, dmin: 450, w: 3 },
  angler: { name: 'Lanternmaw', hp: 9, speed: 12, r: 3.4, dmg: 2, bounty: 1800, dmin: 1100, w: 3 },
  levi: { name: 'Leviathan', hp: 30, speed: 17, r: 7, dmg: 3, bounty: 12000, dmin: 2600, w: 1 },
};
export const CTYPES = Object.keys(CTYPE);

export const LANDMARKS = [
  { name: 'Coral Arch', r: 2160, a: -1.32, kind: 'arch' }, { name: 'Sunken Seaplane', r: 2300, a: -1.95, kind: 'plane' },
  { name: 'Kelp Cathedral', r: 1770, a: -1.42, kind: 'kelpring' }, { name: 'The Sunken Galleon', r: 1430, a: -1.72, kind: 'galleon' },
  { name: 'Ironclad Graveyard', r: 1420, a: -.95, kind: 'ironclad' }, { name: 'Gate of the Drowned King', r: 1070, a: -1.5, kind: 'gate' },
  { name: 'Temple of Tides', r: 1060, a: -2.35, kind: 'temple' }, { name: 'Whale Fall', r: 700, a: -1.2, kind: 'whale' },
  { name: 'Vent Fields', r: 700, a: -2.05, kind: 'vents' }, { name: 'Crystal Spires', r: 690, a: -.45, kind: 'crystals' },
  { name: 'The Monolith', r: 360, a: -1.6, kind: 'monolith' }, { name: 'Heart of the Abyss', r: 0, a: 0, kind: 'heartsite' },
].map((l, i) => { const [x, z] = polar(l.r, l.a); return { ...l, id: i, x, z, y: terrainH(x, z), bonus: Math.round(20 * Math.pow(i + 1, 2.3)) * 10 }; });

// treasure is regenerated (new positions) each time the seabed is picked over: gen = generation
export const TREASURES = [];
export let HEART = 0;
export function genTreasures(gen = 0) {
  TREASURES.length = 0; const r = rng(4242 + gen * 977); let id = 0;
  const pick = list => { const tw = list.reduce((s, x) => s + x[1], 0); let v = r() * tw; for (const [t, w] of list) { v -= w; if (v <= 0) return t; } return list[0][0]; };
  const add = (type, x, z) => { const y = terrainH(x, z); TREASURES.push({ id: id++, type, x, y, z, rot: r() * 6.28, value: Math.round(TTYPE[type].base * (.85 + r() * .4) / 10) * 10 }); };
  const counts = [10, 10, 10, 9, 8, 6, 3];
  SHELF.forEach(([r0, r1], zi) => {
    for (let i = 0; i < counts[zi]; i++) {
      let x, z, k = 0;
      do { const a = r() < .7 ? -2.6 + r() * 2.3 : r() * 6.283; const rr = r0 + 15 + r() * (r1 - r0 - 30); [x, z] = polar(rr, a); k++; } while (Math.hypot(x - OUTPOST.x, z - OUTPOST.z) < 140 && k < 30);
      add(pick(ZT[zi]), x, z);
    }
  });
  for (const l of LANDMARKS) { if (l.kind === 'heartsite') continue; const zi = zoneOf(-l.y); const a = r() * 6.28, d = 12 + r() * 16; add(pick(ZT[Math.min(zi, 6)]), l.x + Math.cos(a) * d, l.z + Math.sin(a) * d); }
  add('heart', 9, 6); HEART = TREASURES.length - 1;
  return TREASURES;
}
genTreasures(0);

export const OBJ = [
  { t: 'Take the helm', h: 'Walk to the cockpit and sit in the pilot seat' },
  { t: 'Dive to 40 m', h: 'Hold Shift (or ▼) to sink' },
  { t: 'Find treasure with sonar', h: 'Navigator seat → PING. Treasure is rare — search wide' },
  { t: 'Salvage a treasure with the claw', h: 'Hover over it, press G (CLAW), lower, grab, reel in', c: 'sal', n: 1 },
  { t: 'Sell your haul', h: 'Follow the OUTPOST marker home and dock' },
  { t: 'Buy an upgrade', h: 'Hull plating lets you go deeper; ballast makes you sink faster' },
  { t: 'Go over the edge', h: 'Drop off the rim wall onto the Kelp Shelf, past 150 m' },
  { t: 'Discover a landmark', h: 'Strange things lie on every shelf', c: 'disc', n: 1 },
  { t: 'Reach the Wreck Shelf', h: 'Past 480 m — hull Mk II' },
  { t: 'Reach the Sunken Ruins', h: 'Past 1,150 m — hull Mk III' },
  { t: 'Recover an idol or golden mask', h: 'They lie among the ruins', c: 'idols', n: 1 },
  { t: 'Reach the Abyssal Plain', h: 'Past 2,600 m — hull Mk IV' },
  { t: 'Descend to the Hadal Ledge', h: 'Past 5,200 m — hull Mk V' },
  { t: 'Touch the bottom of the world', h: 'The Challenger Deep, about 10,900 m' },
  { t: 'Recover the Abyss Heart', h: 'It lies at the very centre of the pit floor' },
  { t: 'Bring the Heart home', h: 'Haul it 11 km back up and sell it at the outpost' },
  { t: 'Free dive', h: 'Salvage, discover and go deeper' },
];
export function objDone(i, S, d) {
  const s = S.st;
  switch (i) {
    case 0: return !!S.pi; case 1: return d >= 40; case 2: return (S.pg && S.pg[0] > 0) || s.sal >= 1; case 3: return s.sal >= 1; case 4: return s.sold > 0;
    case 5: return s.buys > 0; case 6: return d >= 150; case 7: return (s.disc || 0) >= 1; case 8: return d >= 480;
    case 9: return d >= 1150; case 10: return s.idols >= 1; case 11: return d >= 2600; case 12: return d >= 5200; case 13: return d >= 10500;
    case 14: return !!s.heart; case 15: return !!s.win;
  }
  return false;
}
export const CREW_COLORS = ['#3d8bff', '#ff4b4b', '#ffc21a', '#3ddc84'];
export const fmt$ = n => '$' + Math.round(n).toLocaleString('en-GB');
export const fmtD = d => Math.round(d).toLocaleString('en-GB') + ' m';
