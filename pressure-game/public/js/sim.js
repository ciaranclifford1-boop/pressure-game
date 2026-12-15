// Authoritative simulation — runs on the host (the crew member who has been aboard longest)
import { clamp, damp, angDiff, terrainH, OUTPOSTS, UPG, UPK, CTYPE, CTYPES, TREASURES, TTYPE, TKEYS, TSIZE, holdUsed, HEART, genTreasures, LEAK_SLOTS, CLAW, LANDMARKS, OBJ, objDone, BOSSES, bloodCost, TURRETS, turretBaseYaw, TURRET_YAW, TURRET_PITCH, STATION, levelOf, SEED, WORLD, LEVELS, cliffShift, HAZARDS, HAZ_R, megaPush } from './util.js';

const SAVE_KEY = 'pressure-save-v4';
export const SAVE = { key: SAVE_KEY, owner: 'local', slot: -1 };
const ST0 = () => ({ sal: 0, sold: 0, buys: 0, kills: 0, idols: 0, heart: 0, win: 0, earned: 0, maxD: 0, disc: 0, blood: 0, bosses: 0, maxLv: 0 });
export function saveData(S) { return { v: 4, ts: Date.now(), seed: S.seed || 1, code: S.code || '', m: S.m, up: S.up, ob: S.ob, st: S.st, disc: S.disc, gen: S.gen || 0, got: S.got, cg: S.cg, blood: S.blood || 0, home: S.home || 0 }; }
export function readLocal() { try { const s = JSON.parse(localStorage.getItem(SAVE.key) || 'null'); return s && s.v === 4 ? s : null; } catch (e) { return null; } }
export function applySave(S, s) {
  if (!s || s.v !== 4) return S;
  S.code = s.code || ''; S.seed = s.seed || 1;
  S.m = s.m || 0; S.up = (s.up || []).slice(); S.ob = s.ob || 0; S.st = Object.assign(ST0(), s.st || {});
  S.got = (s.got || []).slice(); S.disc = (s.disc || []).slice(); S.gen = s.gen || 0; S.cg = (s.cg || []).map(c => c.slice()); S.blood = s.blood || 0;
  S.home = clamp(s.home || 0, 0, OUTPOSTS.length - 1); const d = OUTPOSTS[S.home].dock; S.sub = [d.x, d.y, d.z, d.yaw, 0, 0, 0]; S.dk = S.home + 1;
  let u = 1; for (const c of S.cg) c[2] = c[2] || u++;
  while (S.up.length < UPK.length) S.up.push(0); genTreasures(S.gen); return S;
}
export function newState() {
  const d = OUTPOSTS[0].dock;
  const S = {
    t: 0, sub: [d.x, d.y, d.z, d.yaw, 0, 0, 0], fl: 0, lk: [], cr: [], got: [], cg: [], cl: [...CLAW.rest, 0, -1], mv: {}, dyn: [], disc: [], gen: 0, sh: [], m: 0,
    up: UPK.map(() => 0), ob: 0, pg: [0, 0, 0], wp: 0, dk: 1, home: 0, pi: '', nv: '', cw: '', tl: '', tr: '', tu: [[0, 0], [0, 0]], ca: {}, blood: 0, boss: 0,
    ev: [], es: 0, ack: {}, st: ST0(), nid: 1, uid: 1, own: SAVE.owner, seed: SEED
  };
  applySave(S, readLocal()); genTreasures(S.gen); S.uid = 1 + S.cg.reduce((m, c) => Math.max(m, c[2] || 0), 0);
  return S;
}
export function saveState(S) { if (SAVE.slot < 0 || (S.own && S.own !== SAVE.owner)) return; try { localStorage.setItem(SAVE.key, JSON.stringify(saveData(S))); } catch (e) { } }
export function wipeSave() { try { localStorage.removeItem(SAVE.key); } catch (e) { } }

const H = { overT: 0, ai: new Map(), spawnT: 6, crushT: 4, shotCd: 0, tcd: [0, 0], scrapeCd: 0, undockT: 0, pingCd: 0, fullT: 0, saveT: 0, bossT: 0, lastKill: null };
export function hostReset() { H.ai.clear(); }
function ev(S, k, a = 0) { S.es++; S.ev.push([S.es, k, a]); if (S.ev.length > 10) S.ev.shift(); }
const nid = S => S.nid++;
export const SEATKEY = { pilot: 'pi', nav: 'nv', claw: 'cw', tl: 'tl', tr: 'tr' };
const DYN = 100000;

// ---- treasure helpers (static treasure ids < DYN, boss trophies >= DYN) ----
export function heldType(S, id) { if (id < 0) return null; if (id >= DYN) { const d = (S.dyn || []).find(q => q[0] === id); return d && d[4] ? 'carcass' : 'trophy'; } return TREASURES[id] ? TREASURES[id].type : null; }
export function tpos(S, id) {
  if (id >= DYN) { const d = (S.dyn || []).find(q => q[0] === id); return d ? [d[2], terrainH(d[2], d[3]), d[3]] : [0, -9999, 0]; }
  const t = TREASURES[id]; const m = S.mv && S.mv[id]; if (m) return [m[0], terrainH(m[0], m[1]), m[1]]; return [t.x, t.y, t.z];
}
export function clawWorld(S, cl = S.cl) { const [x, y, z, yaw] = S.sub; const c = Math.cos(yaw), s = Math.sin(yaw); return [x + cl[0] * c + cl[2] * s, y + cl[1], z - cl[0] * s + cl[2] * c]; }
export function subToWorld(S, lx, ly, lz) { const [x, y, z, yaw] = S.sub; const c = Math.cos(yaw), s = Math.sin(yaw); return [x + lx * c + lz * s, y + ly, z - lx * s + lz * c]; }
export function turretDir(S, i, aim) { // world direction of turret i given [yawOffset, pitch]
  const a = turretBaseYaw(TURRETS[i].side) + clamp(aim[0], -TURRET_YAW, TURRET_YAW), p = clamp(aim[1], TURRET_PITCH[0], TURRET_PITCH[1]);
  const lx = -Math.sin(a) * Math.cos(p), ly = Math.sin(p), lz = -Math.cos(a) * Math.cos(p); const yaw = S.sub[3]; const c = Math.cos(yaw), s = Math.sin(yaw);
  return [lx * c + lz * s, ly, -lx * s + lz * c];
}

function spawnLeak(S) {
  const used = new Set(S.lk.map(l => l[1])); const free = []; for (let i = 0; i < LEAK_SLOTS.length; i++) if (!used.has(i)) free.push(i);
  S.fl = Math.min(1, S.fl + .035 * UPG.pumps.vals[S.up[4]]);
  if (!free.length) { S.fl = Math.min(1, S.fl + .05); return; }
  const slot = free[(Math.random() * free.length) | 0]; S.lk.push([nid(S), slot, 0]); ev(S, 'leak', slot);
}
function hullHit(S, n, ty = -1) { for (let i = 0; i < n; i++) spawnLeak(S); if (S.cl[4] >= 0) dropHeld(S); S.sub[4] *= .4; S.sub[5] += (Math.random() - .5) * .6; ev(S, 'hit', ty); }
function dropHeld(S) {
  const id = S.cl[4]; if (id < 0) return; const w = clawWorld(S);
  if (id >= DYN) { const d = S.dyn.find(q => q[0] === id); if (d) { d[2] = Math.round(w[0] * 10) / 10; d[3] = Math.round(w[2] * 10) / 10; } }
  else { S.mv[id] = [Math.round(w[0] * 10) / 10, Math.round(w[2] * 10) / 10]; const ks = Object.keys(S.mv); if (ks.length > 24) delete S.mv[ks[0]]; S.got = S.got.filter(g => g !== id); }
  S.cl[4] = -1; S.cl[3] = 0; ev(S, 'drop', id);
}
export const sonarLv = S => S.up[UPK.indexOf('sonar')] || 0;
export const pingRange = S => sonarLv(S) >= 3 ? 750 : 500;
function doPing(S) { S.pg = [S.pg[0] + 1, Math.round(S.sub[0]), Math.round(S.sub[2]), pingRange(S)]; ev(S, 'ping'); }
function endBoss(S, why) { if (!S.boss) return; for (const c of S.cr) if (c[8]) { const a = H.ai.get(c[0]); if (a) { a.mode = 3; a.t = 2; a.leave = 1; } } S.boss = 0; H.bossT = 0; ev(S, 'bossgone', why); }
function lose(S, why = 'flood') {
  S.imp = 0; S.pr = 0; H.overT = 0;
  ev(S, 'lost', why); endBoss(S, 'lost'); S.cg = []; S.ca = {}; S.m = Math.floor(S.m * .85);
  const d = OUTPOSTS[S.home || 0].dock; S.sub = [d.x, d.y, d.z, d.yaw, 0, 0, 0]; S.fl = 0; S.lk = []; S.cr = []; H.ai.clear(); S.sh = []; S.cl = [...CLAW.rest, 0, -1]; S.dk = (S.home || 0) + 1; H.undockT = 4;
}
function maybeRestock(S) { if (S.hz && S.hz.length > 60) S.hz = S.hz.slice(-60);
  const onFloor = TREASURES.length - S.got.length;
  if (onFloor < TREASURES.length * .55 && S.cl[4] < 0) { S.gen = (S.gen || 0) + 1; genTreasures(S.gen); S.got = S.st.win ? [HEART] : []; S.mv = {}; ev(S, 'restock', S.gen); }
}
function spawnBoss(S, tier, cx, cy, cz) {
  const B = BOSSES[tier]; const kind = CTYPES.indexOf(B.kind);
  for (let i = 0; i < B.n; i++) {
    const a = Math.random() * Math.PI * 2, dist = (B.n > 1 ? 55 : 85) + Math.random() * 20; const sx = cx + Math.cos(a) * dist, sz = cz + Math.sin(a) * dist;
    const sy = clamp(cy + (Math.random() - .5) * 20, terrainH(sx, sz) + 6, -8); const id = nid(S);
    S.cr.push([id, kind, sx, sy, sz, 0, 1, 1, 1, B.s]);
    H.ai.set(id, { vx: 0, vy: 0, vz: 0, mode: 1, t: 1 + Math.random() * 3, ang: a, cw: Math.random() < .5 ? 1 : -1, hp: B.hp, mhp: B.hp, dir: [1, 0, 0], boss: 1 });
  }
  S.boss = { t: tier, n: B.name, hp: 1, c: B.n }; ev(S, 'boss', tier);
}

export function hostStep(S, dt, crew) {
  S.t += dt; dt = Math.min(dt, .05);
  // the hull has failed: everyone watches the implosion, then the crew wakes up back at the outpost
  if (S.imp) { if (S.t - S.imp > 7.5) lose(S, 'crush'); return; }
  const ids = new Set(crew.map(c => c.id)); const solo = crew.length <= 1;
  if (!S.ack) S.ack = {}; if (!S.cl) S.cl = [...CLAW.rest, 0, -1]; if (!S.mv) S.mv = {}; if (!S.disc) S.disc = []; if (!S.dyn) S.dyn = []; if (!S.ca) S.ca = {}; if (!S.tu) S.tu = [[0, 0], [0, 0]]; if (!S.hz) S.hz = [];
  // ---- seats ----
  for (const k of Object.values(SEATKEY)) if (S[k] && !ids.has(S[k])) S[k] = '';
  for (const c of crew) {
    const w = c.p.want; const free = id => { for (const k of Object.values(SEATKEY)) if (S[k] === id) S[k] = ''; };
    const key = SEATKEY[w];
    if (key) { if (S[key] !== c.id && !S[key]) { free(c.id); S[key] = c.id; } }
    else free(c.id);
    if (!S.ack[c.id]) S.ack[c.id] = [c.p.buy ? c.p.buy[0] : 0, c.p.fire || 0, c.p.ping || 0, c.p.grab || 0, c.p.sell || 0, c.p.bb || 0, c.p.rel || 0];
  }
  for (const k of Object.keys(S.ack)) if (!ids.has(k)) delete S.ack[k];
  for (const k of Object.keys(S.ca)) if (!ids.has(k)) delete S.ca[k];
  const pc = crew.find(c => c.id === S.pi);
  const pilotClaw = pc && pc.p.cm && solo;
  const inp = pc && pc.p.in && !pilotClaw ? pc.p.in : [0, 0, 0];
  const it = clamp(+inp[0] || 0, -1, 1), ir = clamp(+inp[1] || 0, -1, 1), iv = clamp(+inp[2] || 0, -1, 1);

  // ---- sub physics ----
  let [x, y, z, yaw, spd, yr, vy] = S.sub;
  H.undockT -= dt; H.scrapeCd -= dt; H.shotCd -= dt; H.pingCd -= dt; H.fullT -= dt; H.tcd[0] -= dt; H.tcd[1] -= dt;
  const clawOut = S.cl[1] < CLAW.rest[1] - 2;
  const maxSp = UPG.eng.vals[S.up[1]] * (clawOut ? .35 : 1);
  if (S.dk) {
    const D = OUTPOSTS[S.dk - 1].dock;
    if (Math.abs(it) > .15 || Math.abs(iv) > .3) { S.dk = 0; S.ca = {}; H.undockT = 6; ev(S, 'undock'); }
    else { const k = 1 - Math.exp(-2 * dt); x += (D.x - x) * k; y += (D.y - y) * k; z += (D.z - z) * k; yaw += angDiff(yaw, D.yaw) * k; spd = damp(spd, 0, 3, dt); vy = 0; yr = 0; }
  }
  if (!S.dk) {
    const tgt = it >= 0 ? it * maxSp : it * maxSp * .45;
    spd = damp(spd, tgt, Math.abs(it) > .05 ? .8 : .45, dt);
    yr = damp(yr, -ir * .5 * (.55 + .45 * Math.min(1, Math.abs(spd) / 5 + .25)), 2.2, dt);
    yaw += yr * dt;
    vy = damp(vy, iv * UPG.ballast.vals[S.up[7] || 0] * (clawOut ? .4 : 1), 1.1, dt);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const px = x, pz = z; x += fx * spd * dt; z += fz * spd * dt; y += vy * dt;
    const gAt = (X, Z) => Math.max(terrainH(X, Z), terrainH(X + fx * 8, Z + fz * 8), terrainH(X - fx * 9, Z - fz * 9), terrainH(X + fz * 3.5, Z - fx * 3.5), terrainH(X - fz * 3.5, Z + fx * 3.5));
    let g = gAt(x, z);
    if (g + 2.3 - y > 3) { if (Math.abs(spd) > 6 && H.scrapeCd <= 0) { hullHit(S, 1); H.scrapeCd = 3; } x = px; z = pz; spd *= -.25; g = gAt(x, z); }
    const fl = g + 2.3;
    if (y < fl) { const pen = fl - y; y = fl; if ((pen > .35 && Math.abs(spd) > 5.5 || vy < -4.5) && H.scrapeCd <= 0) { hullHit(S, 1); H.scrapeCd = 3; spd *= .5; } if (vy < 0) vy = 0; }
    // the great ruins are solid: slide along their walls, scrape if you ram them
    { let worst = 0; for (const off of [-8, 0, 7.5]) { const p = { x: x + fx * off, y: y + 1.5, z: z + fz * off }; const h = megaPush(p, 3.4); if (h) { x += p.x - (x + fx * off); z += p.z - (z + fz * off); y += p.y - (y + 1.5); worst = Math.max(worst, h); } }
      if (worst > .05) { if (worst > .4 && Math.abs(spd) > 6 && H.scrapeCd <= 0) { hullHit(S, 1); H.scrapeCd = 3; } spd *= .85; } }
    y = Math.min(y, -6.5); x = clamp(x, WORLD.x0 + 150, WORLD.x1 - 150);
    // floating hazards
    if (!S.hz) S.hz = []; H.hzT = (H.hzT || 0) - dt; H.stingT = (H.stingT || 0) - dt;
    for (const hz of HAZARDS) {
      if (Math.abs(hz.x - x) > 40 || Math.abs(hz.z - z) > 40 || S.hz.includes(hz.id)) continue;
      const d = Math.hypot(hz.x - x, (hz.y - (y + 1.5)) * 1.6, hz.z - z);
      if (hz.kind === 'mine' && d < HAZ_R.mine + 2.6) { S.hz.push(hz.id); ev(S, 'mine', [Math.round(hz.x), Math.round(hz.y), Math.round(hz.z), 1]); hullHit(S, 2 + Math.floor(levelOf(-hz.y) / 5)); spd *= .2; }
      else if (hz.kind === 'jelly' && d < HAZ_R.jelly && H.stingT <= 0) { H.stingT = 2.5; ev(S, 'sting'); if (Math.random() < .35) spawnLeak(S); }
      else if (hz.kind === 'debris' && d < HAZ_R.debris * hz.s + 2.5) { const dx = x - hz.x, dz = z - hz.z, l = Math.hypot(dx, dz) || 1; x = hz.x + dx / l * (HAZ_R.debris * hz.s + 2.6); z = hz.z + dz / l * (HAZ_R.debris * hz.s + 2.6); if (Math.abs(spd) > 7 && H.scrapeCd <= 0) { hullHit(S, 1); H.scrapeCd = 3; } spd *= -.2; }
    }
    for (const o of OUTPOSTS) { const od = Math.hypot(x - o.x, z - o.z); if (od < 18 && Math.abs(y - o.dock.y) < 60) { x = o.x + (x - o.x) / od * 18; z = o.z + (z - o.z) / od * 18; spd *= .5; } }
    if (H.undockT <= 0) for (const o of OUTPOSTS) {
      const D = o.dock;
      if (Math.hypot(x - D.x, z - D.z) < 18 && Math.abs(y - D.y) < 12 && Math.abs(spd) < 6.5) {
        S.dk = o.k + 1; S.home = o.k; ev(S, 'dock', o.k); endBoss(S, 'dock');
        for (const c of S.cr) { const a = H.ai.get(c[0]); if (a && a.mode !== 4) { a.mode = 3; a.t = 8; } }
        break;
      }
    }
  }
  S.sub = [x, y, z, yaw, spd, yr, vy];
  const depth = -y; S.st.maxD = Math.max(S.st.maxD, depth); S.st.maxLv = Math.max(S.st.maxLv || 0, levelOf(depth));
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw); const cx = x, cy = y + 1.5, cz = z;

  // ---- pressure ----
  const rating = UPG.hull.vals[S.up[0]];
  // too deep for too long and the hull gives way — the deeper past the rating, the faster
  if (depth > rating && !S.dk) {
    H.overT += dt * (1 + (depth - rating) / 30);
    H.crushT -= dt * (1 + (depth - rating) / 25); if (H.crushT <= 0) { spawnLeak(S); ev(S, 'crush'); H.crushT = 5; }
    if (H.overT >= 22) { S.imp = S.t; S.sub[4] = 0; S.sub[5] = 0; S.sub[6] = 0; endBoss(S, 'lost'); ev(S, 'implode'); }
  } else { H.overT = Math.max(0, H.overT - dt * 1.5); H.crushT = Math.max(H.crushT, 3.5); }
  S.pr = Math.round(Math.min(1, H.overT / 22) * 100) / 100;

  // ---- flooding & repair ----
  // water only comes in through open leaks and never drains at sea — hoover it out at an outpost
  const seal = UPG.pumps.vals[S.up[4]];
  // the bilge hose runs into an onboard pump tank: at sea it fills up, at an outpost it's emptied
  const pcap = UPG.pump.vals[S.up[UPK.indexOf('pump')] || 0]; if (S.pc === undefined || S.pc > pcap) S.pc = Math.min(S.pc ?? pcap, pcap);
  // S.pc = seconds of suction left in the pump tank (each hose running uses a second per second)
  let vac = 0; for (const c of crew) if (c.p.vac) vac++;
  if (S.dk) S.pc = Math.min(pcap, S.pc + dt * pcap / 4);
  let suck = 0;
  if (vac && S.fl > 0) { if (S.dk) suck = vac * .045 * dt; else if (S.pc > 0) { const use = Math.min(vac * dt, S.pc); S.pc -= use; suck = use * .045; if (S.pc <= 0 && !H.pcWarn) { H.pcWarn = 1; ev(S, 'pumpfull'); } } }
  suck = Math.min(suck, S.fl); if (S.pc > .5) H.pcWarn = 0;
  S.pc = Math.round(S.pc * 100) / 100;
  S.fl = clamp(S.fl + S.lk.length * .009 * seal * dt - suck, 0, 1);
  for (let i = S.lk.length - 1; i >= 0; i--) {
    const l = S.lk[i]; let rate = S.dk ? .5 : 0;
    for (const c of crew) if (c.p.patch === l[0]) rate += .8;
    l[2] += rate * dt;
    if (l[2] >= 1) { S.lk.splice(i, 1); ev(S, 'fix', l[1]); }
  }
  if (S.fl >= 1) { lose(S); return; }

  // ---- claw arm (claw seat only — or the pilot, when playing alone) ----
  {
    const cap = UPG.cargo.vals[S.up[5]]; const cable = UPG.claw.vals[S.up[6]];
    const op = crew.find(c => c.id === S.cw) || (pilotClaw ? pc : null);
    const cl = S.cl; const held = cl[4]; const wf = held >= 0 ? TTYPE[heldType(S, held)].w : 1;
    const sp = (5 + S.up[6] * 1.6) / Math.sqrt(wf);
    if (op && !S.dk) {
      const ci = op.p.ci || [0, 0, 0];
      cl[0] += clamp(+ci[0] || 0, -1, 1) * sp * dt; cl[2] -= clamp(+ci[1] || 0, -1, 1) * sp * dt; cl[1] += clamp(+ci[2] || 0, -1, 1) * sp * 1.2 * dt;
      const a = S.ack[op.id]; if (a && op.p.grab && op.p.grab !== a[3]) {
        a[3] = op.p.grab;
        if (cl[3]) { if (cl[4] >= 0) dropHeld(S); else { cl[3] = 0; ev(S, 'clack', 0); } }
        else {
          cl[3] = 1; const w = clawWorld(S); let best = -1, bd = 3.8; const got = new Set(S.got);
          for (const t of TREASURES) { if (got.has(t.id)) continue; if (Math.abs(t.x - w[0]) > 40 || Math.abs(t.z - w[2]) > 40) continue; const p = tpos(S, t.id); const d = Math.hypot(p[0] - w[0], p[1] + .7 - w[1], p[2] - w[2]); if (d < bd) { bd = d; best = t.id; } }
          for (const q of S.dyn) { const p = tpos(S, q[0]); const d = Math.hypot(p[0] - w[0], p[1] + .7 - w[1], p[2] - w[2]); if (d < bd + .6) { bd = d; best = q[0]; } }
          if (best >= 0) { cl[4] = best; if (best < DYN) { S.got.push(best); delete S.mv[best]; } ev(S, 'grab', best); } else ev(S, 'clack', 1);
        }
      }
    } else { const k = Math.min(1, dt * 1.6); for (let i = 0; i < 3; i++) cl[i] += (CLAW.rest[i] - cl[i]) * k; }
    const hx = cl[0] - CLAW.rest[0], hz = cl[2] - CLAW.rest[2], hr = Math.hypot(hx, hz); if (hr > CLAW.R) { cl[0] = CLAW.rest[0] + hx / hr * CLAW.R; cl[2] = CLAW.rest[2] + hz / hr * CLAW.R; }
    cl[1] = clamp(cl[1], CLAW.rest[1] - cable, CLAW.rest[1]);
    const w = clawWorld(S); const g = terrainH(w[0], w[2]) + .9; if (w[1] < g) cl[1] += g - w[1];
    if (cl[4] >= 0 && Math.hypot(cl[0] - CLAW.rest[0], cl[1] - CLAW.rest[1], cl[2] - CLAW.rest[2]) < 1.7) {
      const id = cl[4], ty = heldType(S, id);
      if (holdUsed(S.cg) + (TSIZE[ty] || 1) <= cap) {
        if (id >= DYN) { const q = S.dyn.find(d => d[0] === id); if (q && q[4]) { S.cg.push([TKEYS.indexOf('carcass'), q[5], S.uid++, 0, q[4]]); ev(S, 'loot', [TKEYS.indexOf('carcass'), q[5], q[4]]); } else { S.cg.push([TKEYS.indexOf('trophy'), 0, S.uid++, q ? q[1] : 0]); ev(S, 'loot', [TKEYS.indexOf('trophy'), 0]); } S.dyn = S.dyn.filter(d => d[0] !== id); }
        else { const v = TREASURES[id].value; S.cg.push([TKEYS.indexOf(ty), v, S.uid++]); if (ty === 'idol' || ty === 'mask') S.st.idols++; if (id === HEART) S.st.heart = 1; ev(S, 'loot', [TKEYS.indexOf(ty), v]); }
        S.st.sal++; cl[4] = -1; cl[3] = 0;
      } else if (H.fullT <= 0) { ev(S, 'full'); H.fullT = 6; }
    }
  }
  // ---- discoveries ----
  for (const L of LANDMARKS) { if (S.disc.includes(L.id)) continue; if (Math.hypot(L.x - cx, L.z - cz) < 80 && Math.abs(L.y - cy) < 140) { S.disc.push(L.id); S.m += L.bonus; S.st.earned += L.bonus; S.st.disc = (S.st.disc || 0) + 1; ev(S, 'disc', L.id); } }

  // ---- crew actions ----
  for (const c of crew) {
    const a = S.ack[c.id], p = c.p;
    while (a.length < 8) a.push(0);
    if (p.fire && p.fire !== a[1]) { a[1] = p.fire; if (c.id === S.pi && H.shotCd <= 0 && !S.dk) bowFire(S, x, y, z, fx, fz); }
    if (p.ping && p.ping !== a[2]) { a[2] = p.ping; const sl = sonarLv(S); const may = (c.id === S.nv && sl >= 1) || (c.id === S.pi && sl >= 2); if (!may) ev(S, 'noping', c.id === S.pi ? 2 : 1); else if (H.pingCd <= 0) { doPing(S); H.pingCd = sl >= 4 ? 2.5 : 5; } }
    if (c.id === S.nv && p.wp !== undefined) S.wp = p.wp || 0;
    // turrets
    TURRETS.forEach((T, i) => { if (S[T.seat] !== c.id) return; const aim = Array.isArray(p.ta) ? p.ta : [0, 0]; const tap = p.tfc && p.tfc !== a[7]; if (tap) a[7] = p.tfc; S.tu[i] = [clamp(+aim[0] || 0, -TURRET_YAW, TURRET_YAW), clamp(+aim[1] || 0, TURRET_PITCH[0], TURRET_PITCH[1])]; if ((p.tf || tap) && H.tcd[i] <= 0 && !S.dk) turretFire(S, i); });
    // release boss blood (pilot)
    if (p.rel && p.rel !== a[6]) {
      a[6] = p.rel;
      if (c.id === S.pi && !S.dk && !S.boss && S.blood > 0 && S.up[0] < UPG.hull.vals.length - 1) { S.blood--; H.bossT = 5; S.boss = { t: S.up[0], n: BOSSES[S.up[0]].name, hp: 1, c: 0, wait: 1 }; ev(S, 'blood', S.up[0]); }
      else ev(S, 'noblood', S.dk ? 1 : S.boss ? 2 : S.blood > 0 ? 3 : 0);
    }
    // ---- at the outpost ----
    if (S.dk) {
      // pick up / put down hold items
      const want = p.take | 0, mine = S.ca[c.id];
      if (want && want !== mine) { const taken = Object.values(S.ca).includes(want); if (!taken && S.cg.some(q => q[2] === want)) S.ca[c.id] = want; }
      else if (!want && mine) delete S.ca[c.id];
      if (p.sell && p.sell !== a[4]) {
        a[4] = p.sell; const uid = S.ca[c.id]; const it = S.cg.find(q => q[2] === uid);
        if (it && Math.hypot((+p.x || 0) - STATION.sell.x, (+p.z || 0) - STATION.sell.z) < STATION.sell.r + 1.5) {
          const ty = TKEYS[it[0]];
          if (ty === 'trophy') ev(S, 'notrade');
          else { S.cg = S.cg.filter(q => q !== it); delete S.ca[c.id]; S.m += it[1]; S.st.earned += it[1]; S.st.sold++; if (ty === 'heart') { S.st.win = 1; ev(S, 'win'); } ev(S, 'sold', [it[0], it[1]]); maybeRestock(S); }
        }
      }
      if (p.bb && p.bb !== a[5]) {
        a[5] = p.bb; const cost = bloodCost(S.up[0]);
        if (S.up[0] >= UPG.hull.vals.length - 1) ev(S, 'nofunds', -1);
        else if (S.m >= cost) { S.m -= cost; S.blood = (S.blood || 0) + 1; S.st.blood = (S.st.blood || 0) + 1; ev(S, 'bought', S.up[0]); } else ev(S, 'nofunds', -2);
      }
      if (p.buy && p.buy[0] !== a[0]) {
        a[0] = p.buy[0]; const k = p.buy[1] | 0; if (S.up[k] === undefined) S.up[k] = 0; const lv = S.up[k], u = UPG[UPK[k]];
        if (u && lv < u.vals.length - 1 && S.m >= u.cost[lv]) {
          if (u.trophy) {
            const tr = S.cg.find(q => TKEYS[q[0]] === 'trophy' && (q[3] | 0) === lv);
            if (!tr) { ev(S, 'needtrophy', lv); continue; }
            S.cg = S.cg.filter(q => q !== tr); for (const kk of Object.keys(S.ca)) if (S.ca[kk] === tr[2]) delete S.ca[kk];
          }
          S.m -= u.cost[lv]; S.up[k]++; S.st.buys++; ev(S, 'buy', k);
        } else ev(S, 'nofunds', k);
      }
    }
  }
  for (const k of Object.keys(S.ca)) if (!S.cg.some(q => q[2] === S.ca[k])) delete S.ca[k];

  // ---- boss arrival ----
  if (S.boss && S.boss.wait) { H.bossT -= dt; if (H.bossT <= 0) spawnBoss(S, S.boss.t, cx, cy, cz); }

  // ---- shots ----
  for (let i = S.sh.length - 1; i >= 0; i--) {
    const s = S.sh[i]; s[1] += s[4] * 90 * dt; s[2] += s[5] * 90 * dt; s[3] += s[6] * 90 * dt; s[7] -= dt; let hit = false;
    for (const c of S.cr) {
      if (c[6] === 4) continue; const C = CTYPE[CTYPES[c[1]]]; const a = H.ai.get(c[0]); if (!a) continue; const sc = c[9] || 1;
      let d = Math.hypot(s[1] - c[2], s[2] - c[3], s[3] - c[4]);
      if (a.segs) for (const q of a.segs) d = Math.min(d, Math.hypot(s[1] - q[0], s[2] - q[1], s[3] - q[2]));
      if (d < C.r * sc + 1.4) {
        hit = true; hurtCreature(S, c, s[8] || 2, depth); ev(S, 'zap', [Math.round(s[1]), Math.round(s[2]), Math.round(s[3])]);
        if (s[9]) { ev(S, 'boom', [Math.round(s[1]), Math.round(s[2]), Math.round(s[3]), s[9]]); for (const o of S.cr) { if (o === c || o[6] === 4) continue; const od = Math.hypot(o[2] - s[1], o[3] - s[2], o[4] - s[3]); if (od < s[9] + CTYPE[CTYPES[o[1]]].r) hurtCreature(S, o, s[8] * .6, depth); } }
        if (s[10]) { let from = c; const done = new Set([c]); for (let j = 0; j < s[10]; j++) { let best = null, bd = 28; for (const o of S.cr) { if (done.has(o) || o[6] === 4) continue; const od = Math.hypot(o[2] - from[2], o[3] - from[3], o[4] - from[4]); if (od < bd) { bd = od; best = o; } } if (!best) break; done.add(best); ev(S, 'arc', [Math.round(from[2]), Math.round(from[3]), Math.round(from[4]), Math.round(best[2]), Math.round(best[3]), Math.round(best[4])]); hurtCreature(S, best, s[8] * .5, depth); from = best; } }
        break;
      }
    }
    if (!hit) for (const hz of HAZARDS) { if (hz.kind !== 'mine' || Math.abs(hz.x - s[1]) > 8 || Math.abs(hz.z - s[3]) > 8 || S.hz.includes(hz.id)) continue; if (Math.hypot(hz.x - s[1], hz.y - s[2], hz.z - s[3]) < HAZ_R.mine) { hit = true; S.hz.push(hz.id); ev(S, 'mine', [Math.round(hz.x), Math.round(hz.y), Math.round(hz.z), 0]); const sd = Math.hypot(hz.x - S.sub[0], hz.y - S.sub[1], hz.z - S.sub[2]); if (sd < 14) hullHit(S, 1); for (const o of S.cr) if (o[6] !== 4 && Math.hypot(o[2] - hz.x, o[3] - hz.y, o[4] - hz.z) < 16) hurtCreature(S, o, 40, -hz.y); break; } }
    if (hit || s[7] <= 0) S.sh.splice(i, 1);
  }
  // boss health / defeat
  if (S.boss && !S.boss.wait) {
    let hp = 0, mx = 0; for (const c of S.cr) if (c[8]) { const a = H.ai.get(c[0]); if (a) { mx += a.mhp; if (c[6] !== 4) hp += Math.max(0, a.hp); } }
    S.boss.hp = mx ? hp / mx : 0;
    if (hp <= 0 && mx > 0) {
      const tier = S.boss.t; const [kx, kz] = H.lastKill || [cx, cz]; const id = DYN + nid(S); S.dyn.push([id, tier, Math.round(kx * 10) / 10, Math.round(kz * 10) / 10]);
      const b = Math.round(250 * Math.pow(1.6, tier) / 10) * 10; S.m += b; S.st.earned += b; S.st.bosses = (S.st.bosses || 0) + 1; S.st.kills++;
      ev(S, 'bossdown', [tier, b]); S.boss = 0;
    }
  }

  // ---- creatures ----
  H.spawnT -= dt;
  const alive = S.cr.filter(c => c[6] !== 4 && !c[8]).length;
  const maxC = depth < 60 ? 0 : Math.min(6, 2 + Math.floor(Math.log2(1 + depth / 400)));
  // carcasses rot away after a few minutes
  if (S.dyn.length) S.dyn = S.dyn.filter(q => !q[4] || q[0] === S.cl[4] || S.t - q[6] < 300);
  if (H.spawnT <= 0 && alive < maxC && !S.dk && !S.boss) {
    H.spawnT = 6 + Math.random() * 8;
    const cand = CTYPES.map((k, i) => ({ k, i, C: CTYPE[k] })).filter(o => o.C.w > 0 && o.C.dmin <= depth + 15 && !(o.k === 'levi' && S.cr.some(c => c[1] === o.i)));
    if (cand.length) {
      let tw = cand.reduce((s, o) => s + o.C.w, 0), r = Math.random() * tw, pick = cand[0]; for (const o of cand) { r -= o.C.w; if (r <= 0) { pick = o; break; } }
      const a = Math.random() * Math.PI * 2, dist = 95 + Math.random() * 30; let sx = cx + Math.cos(a) * dist, sz = cz + Math.sin(a) * dist; let sy = clamp(cy + (Math.random() - .5) * 30, terrainH(sx, sz) + 6, -8);
      const id = nid(S); S.cr.push([id, pick.i, sx, sy, sz, 0, 0, 1, 0, 1]);
      const lvT = levelOf(depth); const hp = pick.C.hp * (1 + depth / 2000) * 2 * (1 + lvT * .12); H.ai.set(id, { vx: 0, vy: 0, vz: 0, mode: 0, t: 0, ang: Math.random() * 6, cw: Math.random() < .5 ? 1 : -1, hp, mhp: hp, dir: [Math.cos(a + 2), 0, Math.sin(a + 2)] });
    }
  }
  const subV = [fx * spd, vy, fz * spd];
  for (let i = S.cr.length - 1; i >= 0; i--) {
    const c = S.cr[i]; const C = CTYPE[CTYPES[c[1]]]; let a = H.ai.get(c[0]); const sc = c[9] || 1, boss = !!c[8], swarm = CTYPES[c[1]] === 'piranha';
    if (!a) { const mh = boss ? BOSSES[S.boss ? S.boss.t : 0].hp : C.hp * (1 + depth / 2000) * 2; a = { vx: 0, vy: 0, vz: 0, mode: c[6] === 4 ? 4 : 1, t: 2, ang: 0, cw: 1, hp: mh * c[7], mhp: mh, dir: [1, 0, 0], boss: c[8] }; H.ai.set(c[0], a); }
    let px = c[2], py = c[3], pz = c[4];
    const dx = cx - px, dy = cy - py, dz = cz - pz, dist = Math.hypot(dx, dy, dz);
    const spdMul = boss ? 1 + (S.boss ? S.boss.t : 0) * .03 : 1;
    let tx = px + a.dir[0] * 20, ty = py, tz = pz + a.dir[2] * 20, sp = C.speed * .4 * spdMul, k = 1.4;
    a.t -= dt;
    if (S.dk && a.mode !== 4 && a.mode !== 3) { a.mode = 3; a.t = 8; }
    if (a.mode === 0) { if (dist < 90) { a.mode = 1; a.t = 4 + Math.random() * 4; a.ang = Math.atan2(pz - cz, px - cx); } }
    else if (a.mode === 1) {
      a.ang += dt * (swarm ? 1.1 : .45) * a.cw; const R = swarm ? 14 + (c[0] % 7) * 2 : 30 + C.r * sc * 2; tx = cx + Math.cos(a.ang) * R; ty = cy + Math.sin(S.t * .7 + c[0]) * (swarm ? 8 : 5); tz = cz + Math.sin(a.ang) * R; sp = C.speed * .8 * spdMul;
      if (a.t <= 0) { a.mode = 2; a.t = 5; if (!swarm || Math.random() < .15) ev(S, 'roar', c[1]); }
    } else if (a.mode === 2) {
      tx = cx + subV[0] * .6; ty = cy + subV[1] * .6; tz = cz + subV[2] * .6; sp = C.speed * 1.7 * spdMul; k = 2.6;
      let best = 1e9; for (let s = -9; s <= 10; s += 3.8) { const bx = cx - fx * s, bz = cz - fz * s; const d = Math.hypot(bx - px, cy - py, bz - pz); if (d < best) best = d; }
      if (a.segs) for (const q of a.segs.slice(0, 3)) { for (let s = -9; s <= 10; s += 3.8) best = Math.min(best, Math.hypot(cx - fx * s - q[0], cy - q[1], cz - fz * s - q[2])); }
      if (best < C.r * sc + 3.3) {
        if (swarm) { if (Math.random() < .35 + (S.boss ? S.boss.t * .02 : 0)) hullHit(S, 1, c[1]); else ev(S, 'nibble'); }
        else hullHit(S, C.dmg + (boss ? 1 + Math.floor((S.boss ? S.boss.t : 0) / 4) : 0) + (depth > 1500 ? 1 : 0) + (depth > 4000 ? 1 : 0), c[1]);
        a.mode = 3; a.t = swarm ? .8 + Math.random() : boss ? 1.6 : 3 + Math.random() * 2;
      } else if (a.t <= 0) { a.mode = 1; a.t = boss ? 1.5 + Math.random() * 2 : 4 + Math.random() * 3; }
    } else if (a.mode === 3) {
      const n = Math.max(dist, 1); tx = px - dx / n * 50; ty = py - dy / n * 10; tz = pz - dz / n * 50; sp = C.speed * 1.1;
      if (a.t <= 0) { if (a.leave) { S.cr.splice(i, 1); H.ai.delete(c[0]); continue; } a.mode = S.dk ? 3 : 1; a.t = boss ? 1.5 + Math.random() * 2 : 5 + Math.random() * 4; }
    } else if (a.mode === 4) { a.vx *= .97; a.vz *= .97; a.vy = damp(a.vy, -2.5, 1, dt); if (a.t <= 0) { S.cr.splice(i, 1); H.ai.delete(c[0]); continue; } }
    if (a.mode !== 4) { const ex = tx - px, ey = ty - py, ez = tz - pz, en = Math.hypot(ex, ey, ez) || 1; a.vx = damp(a.vx, ex / en * sp, k, dt); a.vy = damp(a.vy, ey / en * sp * .6, k, dt); a.vz = damp(a.vz, ez / en * sp, k, dt); }
    px += a.vx * dt; py += a.vy * dt; pz += a.vz * dt;
    py = clamp(py, terrainH(px, pz) + 3 + C.r * sc * .5, -5);
    c[2] = px; c[3] = py; c[4] = pz;
    if (a.mode !== 4 && Math.hypot(a.vx, a.vz) > .5) c[5] = c[5] + angDiff(c[5], Math.atan2(-a.vx, -a.vz)) * Math.min(1, dt * 4);
    c[6] = a.mode;
    if (C.r > 5) { const bx = Math.sin(c[5]), bz = Math.cos(c[5]); a.segs = [0, 1, 2, 3, 4, 5, 6].map(j => [px + bx * j * 7 * sc, py, pz + bz * j * 7 * sc]); }
    if (dist > (boss ? 600 : 300)) { S.cr.splice(i, 1); H.ai.delete(c[0]); }
  }

  // ---- objectives ----
  let guard = 0; while (S.ob < OBJ.length - 1 && objDone(S.ob, S, depth) && guard++ < 3) { S.ob++; ev(S, 'obj', S.ob); }
  H.saveT -= dt; if (H.saveT <= 0) { H.saveT = 4; saveState(S); }
}

function hurtCreature(S, c, dmg, depth) {
  const C = CTYPE[CTYPES[c[1]]]; const a = H.ai.get(c[0]); if (!a || c[6] === 4) return;
  a.hp -= dmg; c[7] = Math.max(0, a.hp / (a.mhp || C.hp));
  if (a.hp <= 0) {
    a.mode = 4; a.t = 5; c[6] = 4; H.lastKill = [c[2], c[4]];
    if (!c[8]) {
      const b = Math.round(C.bounty * (1 + depth / 3000) / 10) * 10; S.st.kills++;
      // the body sinks to the seabed — claw it aboard and sell it at an outpost
      S.dyn.push([DYN + nid(S), 0, Math.round(c[2] * 10) / 10, Math.round(c[4] * 10) / 10, c[1] + 1, b, Math.round(S.t)]);
      const carc = S.dyn.filter(q => q[4] && q[0] !== S.cl[4]); if (carc.length > 14) S.dyn = S.dyn.filter(q => q !== carc[0]);
      ev(S, 'kill', [c[1], b]);
    }
  } else if (!a.boss && (a.mode === 2 || Math.random() < .5)) { a.mode = 3; a.t = 2.5; }
}
function bowFire(S, x, y, z, fx, fz) {
  H.shotCd = .75 - S.up[3] * .09;
  const ox = x + fx * 10.5, oy = y + 1.0, oz = z + fz * 10.5;
  let dx = fx, dy = 0, dz = fz, best = 130;
  for (const c of S.cr) { if (c[6] === 4) continue; const vx = c[2] - ox, vy = c[3] - oy, vz = c[4] - oz, d = Math.hypot(vx, vy, vz); if (d < best && (vx * fx + vz * fz) / d > .8) { best = d; dx = vx / d; dy = vy / d; dz = vz / d; } }
  S.sh.push([S.nid++, ox, oy, oz, dx, dy, dz, 1.7, 2 * UPG.cannon.vals[S.up[3]]]); ev(S, 'fire');
}
function turretFire(S, i) {
  const U8 = k => UPG[k].vals[S.up[UPK.indexOf(k)] || 0];
  H.tcd[i] = 1 / U8('trate');
  const T = TURRETS[i]; const d = turretDir(S, i, S.tu[i]); const m = subToWorld(S, T.pos[0], T.pos[1], T.pos[2]);
  // slight aim assist toward a creature close to the crosshair
  let dx = d[0], dy = d[1], dz = d[2], bestDot = .994;
  for (const c of S.cr) { if (c[6] === 4) continue; const vx = c[2] - m[0], vy = c[3] - m[1], vz = c[4] - m[2], n = Math.hypot(vx, vy, vz); if (n > 160) continue; const dot = (vx * d[0] + vy * d[1] + vz * d[2]) / n; if (dot > bestDot) { bestDot = dot; dx = vx / n; dy = vy / n; dz = vz / n; } }
  const n = U8('tmulti'), dmg = 1.6 * U8('tdmg'), boom = U8('tboom'), chain = U8('tchain');
  for (let k = 0; k < n; k++) {
    const sp = n > 1 ? (k / (n - 1) - .5) * .06 * Math.min(n, 3) : 0; // fan the barrels out a touch
    const ex = dx + (-dz) * sp, ez = dz + dx * sp, l = Math.hypot(ex, dy, ez);
    S.sh.push([S.nid++, m[0] + dx * 2.6, m[1] + dy * 2.6, m[2] + dz * 2.6, ex / l, dy / l, ez / l, 1.6, dmg, boom, chain]);
  }
  ev(S, 'tfire', i);
}
// rounded copy for the network
export function pack(S) {
  const r = v => typeof v === 'number' ? Math.round(v * 100) / 100 : v;
  return JSON.parse(JSON.stringify(S, (k, v) => r(v)));
}
