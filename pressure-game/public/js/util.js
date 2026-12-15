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

// ---------- World: a vast terraced pit — 15 levels, each a shelf, separated by cliff walls ----------
export const LEVELS = [
  { name: 'Blue Shelf', d: 150 }, { name: 'Coral Reach', d: 300 }, { name: 'Kelp Forest', d: 460 }, { name: 'Kelp Deeps', d: 640 },
  { name: 'Wreck Shelf', d: 850 }, { name: 'Ship Graveyard', d: 1100 }, { name: 'Sunken Ruins', d: 1400 }, { name: 'Drowned City', d: 1750 },
  { name: 'Temple Steps', d: 2150 }, { name: 'Abyssal Plain', d: 2600 }, { name: 'Vent Fields', d: 3100 }, { name: 'Crystal Hollows', d: 3700 },
  { name: 'Hadal Ledge', d: 4400 }, { name: 'The Black Wall', d: 5600 }, { name: 'Challenger Deep', d: 10900 }];
// The ocean is a long rectangle: shallows on the far left (west), getting deeper level by level as you head right (east).
// Each level is a vast, rolling seabed several kilometres across, ending in a cliff down to the next.
export const ZH = 3600; // half-width north–south
const LEN = [3000, 3000, 3100, 3100, 3200, 3200, 3300, 3300, 3400, 3400, 3500, 3500, 3600, 3600, 2600];
{
  let x = 0;
  LEVELS.forEach((L, i) => {
    L.top = i ? LEVELS[i - 1].d + 8 : 0; const prev = i ? LEVELS[i - 1].d : 110;
    L.prev = prev; L.x0 = x; L.cw = i ? clamp((L.d - prev) * 0.9, 120, 700) : 0; L.x1 = x + LEN[i]; x = L.x1;
  });
}
export const XL = LEVELS[LEVELS.length - 1].x1;
export const WORLD = { x0: -500, x1: XL + 400, z0: -ZH - 400, z1: ZH + 400 };
export const WR = Math.max(XL, ZH); // legacy
// the cliff lines wiggle north–south so they never look ruled
export const cliffShift = (z, i) => fbm(z * .0011 + i * 7.13, i * 3.1, 3) * 220;
export function levelAtX(x, z = 0) {
  for (let i = LEVELS.length - 1; i >= 0; i--) if (x - (i ? cliffShift(z, i) : 0) >= LEVELS[i].x0) return i;
  return 0;
}
// plateau depth of level i at fraction t (0 = just past the cliff, 1 = far edge)
const plateau = (L, t) => L.d - (L.d - L.prev) * .2 * (1 - t);
export function baseDepth(x, z = 0) {
  if (x < 0) return Math.max(20, LEVELS[0].prev + x * .1);
  const i = levelAtX(x, z), L = LEVELS[i]; const cx = x - (i ? cliffShift(z, i) : 0);
  const t = clamp((cx - L.x0) / (L.x1 - L.x0), 0, 1); let d = plateau(L, t);
  if (i && cx < L.x0 + L.cw) { const s = clamp((cx - L.x0) / L.cw, 0, 1); d = L.prev + (d - L.prev) * (s * s * (3 - 2 * s)); }
  if (x > XL) d = Math.max(30, d - (x - XL) * 2);
  return d;
}
export const levelOf = d => { let z = 0; for (let i = 0; i < LEVELS.length; i++) if (d >= LEVELS[i].top) z = i; return z; };
export const ZONES = LEVELS.map(L => ({ name: L.name, d: L.top }));
export const zoneOf = levelOf;
export const atm = d => 1 + d / 10.06;
// outposts on every third level, a little way past the cliff, in the middle of the channel
export const OUTPOSTS = [0, 3, 6, 9, 12].map((lv, k) => {
  const L = LEVELS[lv]; const x = L.x0 + L.cw + (k ? 450 : 350), z = 0; const g = baseDepth(x, z + 30);
  return { k, lv, name: k ? `Outpost ${['', 'Kelpline', 'Anchor Deep', 'Black Spire', 'Last Light'][k]}` : 'Outpost 7', x, z: z - 48, dock: { x, y: k ? -g + 16 : -9, z, yaw: Math.PI } };
});
export const OUTPOST = { x: OUTPOSTS[0].x, z: OUTPOSTS[0].z };
export const DOCK = OUTPOSTS[0].dock;
export function terrainH(x, z) {
  const bd = baseDepth(x, z); let h = -bd; const dep = bd;
  if (x > 0 && x < XL) {
    const i = levelAtX(x, z), L = LEVELS[i], range = Math.max(30, L.d - L.prev);
    const cx = x - (i ? cliffShift(z, i) : 0); const onPlat = i ? smooth(L.x0 + L.cw * .6, L.x0 + L.cw + 120, cx) : 1;
    // broad rolling hills and long ridges — always shallower than the level floor
    // keep plenty of open water: hills never rise more than ~35% of the way to the surface, and stay low around outposts
    let od = 1e9; for (const o of OUTPOSTS) od = Math.min(od, Math.hypot(x - o.x, z - o.z));
    const minD = i ? L.prev + range * .45 : 60; const cap = Math.max(0, Math.min(bd * .35, 110, bd - minD)) * (.25 + .75 * smooth(250, 900, od));
    const hills = (fbm(x * .0012 + i * 5.3, z * .0012, 4) * .5 + .5) * Math.min(cap, range * .45 + 18);
    const ridge = Math.pow(1 - Math.abs(noise(x * .0007 + 40, z * .0009)), 4) * Math.min(cap * .6, range * .3 + 10);
    // trenches that cut down to the true floor depth
    const trench = Math.pow(1 - Math.abs(noise(x * .0009 - 7, z * .0011 + 3)), 8) * (bd - plateau(L, 0)) * .9;
    h += (hills + ridge) * onPlat * (1 - smooth(.3, 1, Math.pow(1 - Math.abs(noise(x * .0009 - 7, z * .0011 + 3)), 8))) + trench * 0;
  }
  const amp = Math.min(30, 10 + dep * .005);
  h += fbm(x * .006 + 3.1, z * .006, 5) * amp * 1.4;
  h += (1 - Math.abs(noise(x * .025, z * .025))) * amp * .3 - amp * .15;
  h += Math.sin(h * .06) * Math.min(6, dep * .003);
  const az = Math.abs(z); if (az > ZH - 350) h += Math.pow(az - ZH + 350, 1.35) * .5;
  for (const o of OUTPOSTS) { if (!o.k) continue; const od = Math.hypot(x - o.x, z - (o.z + 24)); if (od < 95) h = lerp(o.dock.y - 16 + fbm(x * .05, z * .05, 2) * 2, h, smooth(55, 95, od)); }
  return Math.min(h, -4);
}

// ---------- Sub interior (local coords; floor y=0, forward = -z) ----------
export const SUBI = { hw: 2.2, h: 3, z0: -6.6, z1: 10, bulk: [-2.2, 3.8] };
export const SEAT = {
  pilot: { x: -0.9, z: -4.35, yaw: 0 }, nav: { x: 1.05, z: -4.2, yaw: 0 }, claw: { x: 1.15, z: -0.9, yaw: -Math.PI / 2 },
  tl: { x: -3.3, z: 1.4, yaw: Math.PI / 2 }, tr: { x: 3.3, z: 1.4, yaw: -Math.PI / 2 }
};
export const SEATS = ['pilot', 'nav', 'claw', 'tl', 'tr'];
export const SEAT_NAME = { pilot: 'Pilot', nav: 'Navigator', claw: 'Claw', tl: 'Port gunner', tr: 'Starboard gunner' };
export const HOLO = { x: -1.2, z: -0.9 };
// turret mounts on the hull (local), side -1 = port, +1 = starboard
export const TURRETS = [{ side: -1, pos: [-3.35, 1.45, 1.4], seat: 'tl' }, { side: 1, pos: [3.35, 1.45, 1.4], seat: 'tr' }];
export const TURRET_YAW = 1.5, TURRET_PITCH = [-1.0, 1.0];
export const turretBaseYaw = side => side < 0 ? Math.PI / 2 : -Math.PI / 2;
export const COLL = []; // [x0, x1, z0, z1] boxes, registered by buildSub() for every solid prop
export const REAR = [[-2.3, -0.62, 9.7, 10.4], [0.62, 2.3, 9.7, 10.4]];
// the outpost interior, reached through the rear hatch while docked (same local frame, behind the sub)
export const STATION = { hw: 5, z0: 13.5, z1: 26, sell: { x: 3.3, z: 19.5, r: 1.5 }, ship: { x: -4.0, z: 17.2 }, bait: { x: -4.0, z: 22.6 } };
const SCOLL = [[4.3, 5.1, 17.8, 21.2], [-5.1, -4.5, 16.5, 18], [-5.1, -4.5, 21.9, 23.3]];
export const LEAK_SLOTS = [
  [-2.17, 1.9, -3.4, 1, 0, 0], [2.17, 1.1, -3.0, -1, 0, 0], [0.4, 2.97, -3.6, 0, -1, 0],
  [-2.17, 1.2, -1.6, 1, 0, 0], [2.17, 2.3, 0.2, -1, 0, 0], [-2.17, 2.3, 2.9, 1, 0, 0],
  [2.17, 1.9, 3.1, -1, 0, 0], [-0.6, 2.97, 1.4, 0, -1, 0], [-2.17, 2.5, 8.3, 1, 0, 0],
  [2.17, 2.4, 9.2, -1, 0, 0], [0.2, 2.97, 5.6, 0, -1, 0], [-2.17, 0.7, 8.9, 1, 0, 0]];
function pushOut(p, r, list) {
  for (const [x0, x1, z0, z1] of list) {
    if (p.x > x0 - r && p.x < x1 + r && p.z > z0 - r && p.z < z1 + r) {
      const dl = p.x - (x0 - r), dr = (x1 + r) - p.x, df = p.z - (z0 - r), db = (z1 + r) - p.z;
      const m = Math.min(dl, dr, df, db);
      if (m === dl) p.x = x0 - r; else if (m === dr) p.x = x1 + r; else if (m === df) p.z = z0 - r; else p.z = z1 + r;
    }
  }
}
// open = docked: the rear hatch leads into the outpost
export function collide(p, r, open = false) {
  if (open && p.z > 9.6) {
    if (p.z < STATION.z0) p.x = clamp(p.x, -0.7 + r, 0.7 - r); else p.x = clamp(p.x, -STATION.hw + r, STATION.hw - r);
    p.z = clamp(p.z, 9.4, STATION.z1 - r); pushOut(p, r, SCOLL);
    if (p.z < 10.6) pushOut(p, r, REAR);
    return p;
  }
  p.x = clamp(p.x, -SUBI.hw + r, SUBI.hw - r);
  p.z = clamp(p.z, SUBI.z0 + 0.9 + r, open && Math.abs(p.x) < 0.62 - r + .05 ? 14 : SUBI.z1 - r);
  pushOut(p, r, COLL); if (p.z > 9.3) pushOut(p, r, REAR);
  return p;
}
export const inStation = p => p.z > 10.2;
export const CLAW = { rest: [0, -2.3, -3.4], R: 13 };

// ---------- Economy ----------
export const UPK = ['hull', 'eng', 'lights', 'cannon', 'pumps', 'cargo', 'claw', 'ballast', 'trate', 'tdmg', 'tboom', 'tmulti', 'tchain', 'pump'];
export const UPG = {
  hull: { name: 'Hull plating', desc: 'Survive the next level down — needs that level’s boss trophy', vals: LEVELS.map(L => L.d + 60), cost: LEVELS.slice(1).map((_, i) => Math.round(300 * Math.pow(1.75, i) / 10) * 10), fmt: v => v.toLocaleString('en-GB') + ' m', trophy: true },
  ballast: { name: 'Ballast tanks', desc: 'How fast you sink and rise', vals: [8, 16, 28, 45, 70], cost: [900, 5000, 22000, 90000], fmt: v => v + ' m/s' },
  eng: { name: 'Engines', desc: 'Top speed', vals: [22, 29, 37, 47, 60], cost: [900, 4500, 20000, 75000], fmt: v => v + ' m/s' },
  trate: { name: 'Gun: fire rate', desc: 'Faster-cycling turret breeches', vals: [1.2, 1.9, 2.8, 4, 5.5], cost: [600, 3000, 14000, 55000], fmt: v => v + ' shots/s', gun: true },
  tdmg: { name: 'Gun: heavy rounds', desc: 'Damage per turret shot', vals: [1, 1.6, 2.5, 3.8, 5.5], cost: [700, 3500, 16000, 65000], fmt: v => v.toFixed(1) + '× damage', gun: true },
  tboom: { name: 'Gun: explosive rounds', desc: 'Shells burst and hurt everything nearby', vals: [0, 4, 7, 11], cost: [2500, 12000, 48000], fmt: v => v ? v + ' m blast' : 'none', gun: true },
  tmulti: { name: 'Gun: extra barrels', desc: 'More shells per shot, slight spread', vals: [1, 2, 3, 4], cost: [2000, 10000, 40000], fmt: v => v + (v > 1 ? ' barrels' : ' barrel'), gun: true },
  tchain: { name: 'Gun: shock rounds', desc: 'Hits arc lightning to nearby creatures', vals: [0, 1, 2, 4], cost: [6000, 25000, 90000], fmt: v => v ? v + ' arc' + (v > 1 ? 's' : '') : 'none', gun: true },
  cannon: { name: 'Bow cannon', desc: 'Pilot’s forward gun', vals: [1, 1.7, 2.6, 3.8, 5.5], cost: [800, 4000, 18000, 70000], fmt: v => v.toFixed(1) + '×' },
  lights: { name: 'Floodlights', desc: 'Light range in the dark', vals: [60, 90, 130, 180, 240], cost: [600, 3000, 14000, 60000], fmt: v => v + ' m' },
  pumps: { name: 'Bulkhead seals', desc: 'Leaks let water in more slowly', vals: [1, .8, .64, .5, .38], cost: [600, 3000, 14000, 50000], fmt: v => Math.round(v * 100) + '% inflow' },
  pump: { name: 'Bilge pump tank', desc: 'How much water the hose can hoover at sea before you must dock to empty it', vals: [1.5, 2.5, 4, 6, 9], cost: [800, 4000, 16000, 60000], fmt: v => v + ' sub-loads' },
  cargo: { name: 'Storage hold', desc: 'Rack space in the hold — big finds take more room', vals: [6, 10, 16, 24, 36], cost: [500, 3000, 15000, 60000], fmt: v => v + ' spaces' },
  claw: { name: 'Claw arm', desc: 'Cable length and winch speed', vals: [25, 40, 60, 80, 110], cost: [600, 3000, 14000, 50000], fmt: v => v + ' m' },
};
export const SHOP_ORDER = ['hull', 'trate', 'tdmg', 'tboom', 'tmulti', 'tchain', 'cannon', 'eng', 'ballast', 'lights', 'pumps', 'pump', 'cargo', 'claw'];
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
  trophy: { name: 'Boss trophy', base: 0, w: 2, glow: 0xff3a3a },
  carcass: { name: 'Carcass', base: 0, w: 1, glow: 0xff8a6a },
};
export const TKEYS = Object.keys(TTYPE);
export const TSIZE = { crate: 1, amphora: 1, chest: 2, pearl: 2, safe: 2, bell: 2, idol: 2, mask: 1, head: 4, crystal: 2, fossil: 4, relic: 2, heart: 4, trophy: 2, carcass: 2 };
export const holdUsed = cg => cg.reduce((s, c) => s + (TSIZE[TKEYS[c[0]]] || 1), 0);
const ZT = [[['crate', 3], ['amphora', 2]], [['crate', 2], ['amphora', 3]], [['chest', 3], ['pearl', 2]], [['chest', 2], ['pearl', 3]], [['safe', 2], ['bell', 2], ['chest', 1]], [['safe', 3], ['bell', 2]],
  [['idol', 3], ['mask', 2]], [['idol', 2], ['mask', 2], ['head', 1]], [['mask', 2], ['head', 2]], [['crystal', 3], ['fossil', 1]], [['crystal', 2], ['fossil', 2]], [['crystal', 3], ['fossil', 2]], [['relic', 2], ['fossil', 1]], [['relic', 3]], [['relic', 1]]];
export const CTYPE = {
  eel: { name: 'Glow eel', hp: 3, speed: 13, r: 2.2, dmg: 1, bounty: 150, dmin: 120, w: 3 },
  shark: { name: 'Ripjaw', hp: 6, speed: 15, r: 3.2, dmg: 2, bounty: 500, dmin: 450, w: 3 },
  angler: { name: 'Lanternmaw', hp: 9, speed: 12, r: 3.4, dmg: 2, bounty: 1800, dmin: 1100, w: 3 },
  levi: { name: 'Leviathan', hp: 30, speed: 17, r: 7, dmg: 3, bounty: 12000, dmin: 2600, w: 1 },
  piranha: { name: 'Piranha', hp: 2, speed: 18, r: 1.1, dmg: 1, bounty: 20, dmin: 99999, w: 0 },
  barracuda: { name: 'Barracuda', hp: 2, speed: 17, r: 1.6, dmg: 1, bounty: 90, dmin: 0, w: 5, fish: 1 },
  grouper: { name: 'Bruiser grouper', hp: 5, speed: 12, r: 2.4, dmg: 1, bounty: 260, dmin: 300, w: 4, fish: 1 },
  viperfish: { name: 'Viperfish', hp: 7, speed: 19, r: 1.8, dmg: 2, bounty: 800, dmin: 900, w: 4, fish: 1 },
  gulper: { name: 'Gulper', hp: 15, speed: 14, r: 3.2, dmg: 2, bounty: 2800, dmin: 2000, w: 3, fish: 1 },
};
export const CTYPES = Object.keys(CTYPE);
// one boss guards the way to each level below the first; beat it to earn the trophy the hull upgrade needs
export const BOSSES = [
  { name: 'Bloodjaw', kind: 'shark', s: 2.0, hp: 30, n: 1 }, { name: 'Razor Swarm', kind: 'piranha', s: 1, hp: 2, n: 14 },
  { name: 'The Coil', kind: 'eel', s: 2.2, hp: 70, n: 1 }, { name: 'Old Lantern', kind: 'angler', s: 2.0, hp: 110, n: 1 },
  { name: 'Red Tide', kind: 'piranha', s: 1.2, hp: 4, n: 22 }, { name: 'Ironjaw', kind: 'shark', s: 3.0, hp: 190, n: 1 },
  { name: 'Mother Eel', kind: 'eel', s: 3.4, hp: 260, n: 1 }, { name: 'Gloom Queen', kind: 'angler', s: 3.0, hp: 340, n: 1 },
  { name: 'Bone Swarm', kind: 'piranha', s: 1.5, hp: 9, n: 30 }, { name: 'The Wyrm', kind: 'levi', s: 1.0, hp: 560, n: 1 },
  { name: 'Abyss Maw', kind: 'angler', s: 4.5, hp: 720, n: 1 }, { name: 'Night Swarm', kind: 'piranha', s: 1.8, hp: 16, n: 40 },
  { name: 'Elder Leviathan', kind: 'levi', s: 1.4, hp: 1100, n: 1 }, { name: 'The Deep King', kind: 'levi', s: 2.0, hp: 1800, n: 1 },
];
export const bloodCost = tier => Math.round(120 * Math.pow(1.7, tier) / 10) * 10;

const LM = [['Coral Arch', 0, 'arch', -1.2], ['Sunken Seaplane', 1, 'plane', -1.95], ['Kelp Cathedral', 2, 'kelpring', -1.3], ['The Sunken Galleon', 4, 'galleon', -1.85],
  ['Ironclad Graveyard', 5, 'ironclad', -1.05], ['Gate of the Drowned King', 6, 'gate', -1.4], ['Temple of Tides', 8, 'temple', -2.0], ['Whale Fall', 9, 'whale', -1.15],
  ['Vent Fields', 10, 'vents', -1.9], ['Crystal Spires', 11, 'crystals', -1.3], ['The Monolith', 13, 'monolith', -1.75], ['Heart of the Abyss', 14, 'heartsite', 0]];
export const LANDMARKS = LM.map(([name, lv, kind, a], i) => {
  const L = LEVELS[lv]; let x, z;
  if (kind === 'heartsite') { x = L.x1 - 350; z = 0; } else { x = L.x0 + L.cw + (L.x1 - L.x0 - L.cw) * (.35 + ((-a * 1.37) % 1) * .45); z = Math.sin(i * 2.3 + 1) * (ZH - 900); }
  return { name, kind, lv, id: i, x, z, y: terrainH(x, z), bonus: Math.round(20 * Math.pow(i + 1, 2.3)) * 10 };
});

const SITE_KINDS = [['boat', 'arch', 'anchor'], ['boat', 'plane', 'containers', 'anchor'], ['boat', 'containers', 'trawler'], ['trawler', 'containers', 'boat'],
  ['galleon', 'trawler', 'freighter'], ['ironclad', 'freighter', 'galleon', 'trawler'], ['colosseum', 'columns', 'statue'], ['colosseum', 'ziggurat', 'columns', 'statue'],
  ['temple', 'colosseum', 'statue', 'ziggurat'], ['whale', 'columns', 'colosseum', 'statue'], ['vents', 'whale', 'statue', 'ziggurat'], ['crystals', 'cathedral', 'statue'],
  ['obelisks', 'cathedral', 'ringgate'], ['monolith', 'obelisks', 'ringgate'], ['obelisks', 'ringgate', 'cathedral']];
export const SITES = [];
{
  const r = rng(777);
  LEVELS.forEach((L, lv) => {
    if (lv === 14) return; const n = 24 - Math.floor(lv / 2), kinds = SITE_KINDS[lv];
    for (let i = 0; i < n; i++) {
      let x, z, k = 0, ok;
      do { x = L.x0 + L.cw + 80 + r() * (L.x1 - L.x0 - L.cw - 160); z = (r() * 2 - 1) * (ZH - 450); ok = !OUTPOSTS.some(o => Math.hypot(x - o.x, z - o.z) < 220) && !SITES.some(q => Math.hypot(x - q.x, z - q.z) < 380); k++; } while (!ok && k < 40);
      if (!ok) continue;
      SITES.push({ id: SITES.length, kind: kinds[(r() * kinds.length) | 0], lv, x, z, y: terrainH(x, z), rot: r() * 6.283, s: 1 + lv * .09 + r() * .2, seed: (r() * 1e6) | 0 });
    }
  });
  const pr = rng(31); const LL = LEVELS[14]; for (let i = 0; i < 8; i++) { const x = LL.x0 + LL.cw + 200 + pr() * (LL.x1 - LL.x0 - LL.cw - 500), z = (pr() * 2 - 1) * (ZH - 600); SITES.push({ id: SITES.length, kind: pr() < .5 ? 'obelisks' : 'ringgate', lv: 14, x, z, y: terrainH(x, z), rot: pr() * 6.28, s: 2.2, seed: i }); }
}
// ---------- drifting hazards: tethered sea mines, stinging jelly blooms, floating wreck debris ----------
export const HAZ_R = { mine: 5.5, jelly: 14, debris: 7 };
export const HAZARDS = [];
{
  const r = rng(5150);
  LEVELS.forEach((L, lv) => {
    const counts = { mine: 26 + lv * 3, jelly: 7 + (lv >> 1), debris: 10 };
    for (const kind of ['mine', 'jelly', 'debris']) for (let i = 0; i < counts[kind]; i++) {
      const x = L.x0 + L.cw + 60 + r() * (L.x1 - L.x0 - L.cw - 120), z = (r() * 2 - 1) * (ZH - 400);
      if (OUTPOSTS.some(o => Math.hypot(x - o.x, z - o.z) < 300)) continue;
      const g = terrainH(x, z); const top = Math.max(g + 12, -(L.prev * .55) - 8);
      const y = kind === 'mine' ? Math.min(-12, g + 10 + r() * Math.max(5, (top - g - 10))) : Math.min(-15, g + 25 + r() * Math.max(10, (top - g - 25)));
      HAZARDS.push({ id: HAZARDS.length, kind, lv, x, y, z, g, s: kind === 'debris' ? 1 + r() * 1.5 : 1, seed: (r() * 1e6) | 0 });
    }
  });
}
export const TREASURES = [];
export let HEART = 0;
export function genTreasures(gen = 0) {
  TREASURES.length = 0; const r = rng(4242 + gen * 977); let id = 0;
  const pick = list => { const tw = list.reduce((s, x) => s + x[1], 0); let v = r() * tw; for (const [t, w] of list) { v -= w; if (v <= 0) return t; } return list[0][0]; };
  const add = (type, x, z, lv) => { const y = terrainH(x, z); TREASURES.push({ id: id++, type, x, y, z, rot: r() * 6.28, value: Math.round(TTYPE[type].base * (.85 + r() * .4) * (1 + lv * .12) / 10) * 10 }); };
  const counts = [34, 32, 32, 30, 30, 28, 28, 26, 26, 24, 24, 22, 22, 20, 12];
  LEVELS.forEach((L, lv) => {
    for (let i = 0; i < counts[lv]; i++) {
      let x, z, k = 0;
      do { x = L.x0 + L.cw + 40 + r() * (L.x1 - L.x0 - L.cw - 80); z = (r() * 2 - 1) * (ZH - 420); k++; } while (OUTPOSTS.some(o => Math.hypot(x - o.x, z - o.z) < 120) && k < 30);
      add(pick(ZT[lv]), x, z, lv);
    }
  });
  // wrecks and ruins hide treasure
  for (const q of SITES) { if (r() > .6) continue; const n = 1 + (r() < .3 ? 1 : 0); for (let j = 0; j < n; j++) { const a = r() * 6.28, d = (8 + r() * 20) * q.s; add(pick(ZT[q.lv]), q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, q.lv); } }
  for (const l of LANDMARKS) { if (l.kind === 'heartsite') continue; const a = r() * 6.28, d = 12 + r() * 16; add(pick(ZT[l.lv]), l.x + Math.cos(a) * d, l.z + Math.sin(a) * d, l.lv); }
  { const hs = LANDMARKS.find(l => l.kind === 'heartsite'); add('heart', hs.x + 9, hs.z + 6, 14); } HEART = TREASURES.length - 1;
  return TREASURES;
}
genTreasures(0);

export const OBJ = [
  { t: 'Take the helm', h: 'Walk to the cockpit and sit in the pilot seat' },
  { t: 'Dive to 100 m', h: 'Hold Shift (or ▼) to sink' },
  { t: 'Find treasure with sonar', h: 'Navigator seat → PING. Treasure is rare — search wide' },
  { t: 'Salvage a treasure with the claw', h: 'Claw seat (or G at the helm when solo): lower, grab, reel in' },
  { t: 'Sell it at the outpost', h: 'Dock, walk out the rear hatch, carry it to the trade counter' },
  { t: 'Buy boss blood', h: 'At the bait counter inside the outpost' },
  { t: 'Summon and defeat the boss', h: 'Out in open water, pilot presses B to release the blood. Man the turrets!' },
  { t: 'Upgrade the hull with the trophy', h: 'Claw the trophy aboard, dock, and visit the Shipwright' },
  { t: 'Reach level 3', h: 'Every level down needs a stronger hull — and a boss trophy' },
  { t: 'Reach level 4 — the next outpost', h: 'Outposts sit on every third level' },
  { t: 'Reach level 7', h: 'Anchor Deep outpost' },
  { t: 'Reach level 10', h: 'Black Spire outpost' },
  { t: 'Reach level 13', h: 'Last Light outpost' },
  { t: 'Reach the Challenger Deep', h: 'Level 15 — nearly 11 km down' },
  { t: 'Recover the Abyss Heart', h: 'It lies at the far eastern end of the Challenger Deep' },
  { t: 'Bring the Heart home', h: 'Carry it to any outpost’s trade counter' },
  { t: 'Free dive', h: 'Salvage, discover and go deeper' },
];
export function objDone(i, S, d) {
  const s = S.st, lv = levelOf(d);
  switch (i) {
    case 0: return !!S.pi; case 1: return d >= 100; case 2: return (S.pg && S.pg[0] > 0) || s.sal >= 1; case 3: return s.sal >= 1; case 4: return s.sold > 0;
    case 5: return (s.blood || 0) > 0; case 6: return (s.bosses || 0) > 0; case 7: return S.up[0] >= 1;
    case 8: return lv >= 2; case 9: return lv >= 3; case 10: return lv >= 6; case 11: return lv >= 9; case 12: return lv >= 12; case 13: return lv >= 14;
    case 14: return !!s.heart; case 15: return !!s.win;
  }
  return false;
}
export const CREW_COLORS = ['#3d8bff', '#ff4b4b', '#ffc21a', '#3ddc84'];
export const fmt$ = n => '$' + Math.round(n).toLocaleString('en-GB');
export const fmtD = d => Math.round(d).toLocaleString('en-GB') + ' m';
