// Authoritative simulation — runs on the host (the crew member who has been aboard longest)
import { clamp, damp, angDiff, terrainH, DOCK, OUTPOST, UPG, UPK, CTYPE, CTYPES, TREASURES, TTYPE, TKEYS, TSIZE, holdUsed, HEART, genTreasures, LEAK_SLOTS, SEAT, SUBI, CLAW, LANDMARKS, collide, roomOf, objDone, OBJ } from './util.js';

const SAVE_KEY = 'pressure-save-v3';
export const SAVE = { key: SAVE_KEY, owner: 'local' };
export function saveData(S) { return { v: 3, ts: Date.now(), m: S.m, up: S.up, ob: S.ob, st: S.st, disc: S.disc, gen: S.gen || 0, got: S.got }; }
export function readLocal() { try { const s = JSON.parse(localStorage.getItem(SAVE.key) || 'null'); return s && s.v === 3 ? s : null; } catch (e) { return null; } }
export function applySave(S, s) {
  if (!s || s.v !== 3) return S;
  S.m = s.m || 0; S.up = (s.up || []).slice(); S.ob = s.ob || 0; S.st = Object.assign({ sal: 0, sold: 0, buys: 0, kills: 0, idols: 0, heart: 0, win: 0, earned: 0, maxD: 0, disc: 0 }, s.st || {});
  S.got = (s.got || []).slice(); S.disc = (s.disc || []).slice(); S.gen = s.gen || 0;
  while (S.up.length < 8) S.up.push(0); genTreasures(S.gen); return S;
}
export function newState() {
  const S = { t: 0, sub: [DOCK.x, DOCK.y, DOCK.z, DOCK.yaw, 0, 0, 0], fl: 0, lk: [], cr: [], got: [], cg: [], cl: [...CLAW.rest, 0, -1], mv: {}, disc: [], gen: 0, sh: [], m: 0, up: [0, 0, 0, 0, 0, 0, 0, 0], ob: 0, pg: [0, 0, 0], wp: 0, dk: 1, pi: '', nv: '', cw: '', bt: [], ev: [], es: 0, ack: {}, st: { sal: 0, sold: 0, buys: 0, kills: 0, idols: 0, heart: 0, win: 0, earned: 0, maxD: 0, disc: 0 }, nid: 1, own: SAVE.owner };
  applySave(S, readLocal()); genTreasures(S.gen);
  return S;
}
export function saveState(S) { if (S.own && S.own !== SAVE.owner) return; try { localStorage.setItem(SAVE.key, JSON.stringify(saveData(S))); } catch (e) { } }
export function wipeSave() { try { localStorage.removeItem(SAVE.key); } catch (e) { } }

const H = { ai: new Map(), bots: new Map(), spawnT: 6, crushT: 4, shotCd: 0, scrapeCd: 0, undockT: 0, pingCd: 0, botPing: 8, fullT: 0, saveT: 0 };
export function hostReset() { H.ai.clear(); H.bots.clear(); }
function ev(S, k, a = 0) { S.es++; S.ev.push([S.es, k, a]); if (S.ev.length > 10) S.ev.shift(); }
const nid = S => S.nid++;

function spawnLeak(S, kind) {
  const used = new Set(S.lk.map(l => l[1])); const free = []; for (let i = 0; i < LEAK_SLOTS.length; i++) if (!used.has(i)) free.push(i);
  if (!free.length) { S.fl = Math.min(1, S.fl + .05); return; }
  const slot = free[(Math.random() * free.length) | 0]; S.lk.push([nid(S), slot, 0]); ev(S, 'leak', slot);
}
function hullHit(S, n, kind, ty = -1) { for (let i = 0; i < n; i++) spawnLeak(S, kind); if (S.cl[4] >= 0) dropHeld(S); S.sub[4] *= .4; S.sub[5] += (Math.random() - .5) * .6; ev(S, 'hit', ty); }
export function clawWorld(S, cl = S.cl) { const [x, y, z, yaw] = S.sub; const c = Math.cos(yaw), s = Math.sin(yaw); return [x + cl[0] * c + cl[2] * s, y + cl[1], z - cl[0] * s + cl[2] * c]; }
export function tpos(S, id) { const t = TREASURES[id]; const m = S.mv && S.mv[id]; if (m) return [m[0], terrainH(m[0], m[1]), m[1]]; return [t.x, t.y, t.z]; }
function dropHeld(S) { const id = S.cl[4]; if (id < 0) return; const w = clawWorld(S); S.mv[id] = [Math.round(w[0] * 10) / 10, Math.round(w[2] * 10) / 10]; const ks = Object.keys(S.mv); if (ks.length > 24) delete S.mv[ks[0]]; S.cl[4] = -1; S.cl[3] = 0; ev(S, 'drop', id); }
function doPing(S) { S.pg = [S.pg[0] + 1, Math.round(S.sub[0]), Math.round(S.sub[2])]; ev(S, 'ping'); }
function lose(S) {
  ev(S, 'lost', S.cg.length); S.cg = []; S.m = Math.floor(S.m * .85);
  S.sub = [DOCK.x, DOCK.y, DOCK.z, DOCK.yaw, 0, 0, 0]; S.fl = 0; S.lk = []; S.cr = []; H.ai.clear(); S.sh = []; S.cl = [...CLAW.rest, 0, -1]; S.dk = 1; H.undockT = 4;
}
function sell(S) {
  if (!S.cg.length) return;
  let v = 0; for (const [, val] of S.cg) v += val;
  if (S.cg.some(c => TKEYS[c[0]] === 'heart')) { S.st.win = 1; ev(S, 'win'); }
  S.m += v; S.st.earned += v; S.st.sold += S.cg.length; ev(S, 'sell', [S.cg.length, v]); S.cg = [];
  const onFloor = TREASURES.length - S.got.length;
  if (onFloor < TREASURES.length * .55 && S.cl[4] < 0) { S.gen = (S.gen || 0) + 1; genTreasures(S.gen); S.got = S.st.win ? [HEART] : []; S.mv = {}; ev(S, 'restock', S.gen); }
}

export function hostStep(S, dt, crew) {
  S.t += dt; dt = Math.min(dt, .05);
  const ids = new Set(crew.map(c => c.id));
  if (!S.ack) S.ack = {};
  // ---- seats ----
  if (S.pi && !ids.has(S.pi)) S.pi = '';
  if (S.nv && !S.nv.startsWith('bot') && !ids.has(S.nv)) S.nv = '';
  if (S.cw && !ids.has(S.cw)) S.cw = '';
  if (!S.cl) S.cl = [...CLAW.rest, 0, -1]; if (!S.mv) S.mv = {}; if (!S.disc) S.disc = [];
  for (const c of crew) {
    const w = c.p.want; const free = id => { if (S.pi === id) S.pi = ''; if (S.nv === id) S.nv = ''; if (S.cw === id) S.cw = ''; };
    if (w === 'pilot') { if (!S.pi) { free(c.id); S.pi = c.id; } }
    else if (w === 'nav') { if (!S.nv || S.nv.startsWith('bot')) { free(c.id); S.nv = c.id; } }
    else if (w === 'claw') { if (!S.cw) { free(c.id); S.cw = c.id; } }
    else free(c.id);
    if (!S.ack[c.id]) S.ack[c.id] = [c.p.buy ? c.p.buy[0] : 0, c.p.fire || 0, c.p.ping || 0, c.p.grab || 0];
  }
  for (const k of Object.keys(S.ack)) if (!ids.has(k)) delete S.ack[k];
  const pc = crew.find(c => c.id === S.pi);
  const pilotClaw = pc && pc.p.cm;
  const inp = pc && pc.p.in && !pilotClaw ? pc.p.in : [0, 0, 0];
  const it = clamp(+inp[0] || 0, -1, 1), ir = clamp(+inp[1] || 0, -1, 1), iv = clamp(+inp[2] || 0, -1, 1);

  // ---- sub physics ----
  let [x, y, z, yaw, spd, yr, vy] = S.sub;
  H.undockT -= dt; H.scrapeCd -= dt; H.shotCd -= dt; H.pingCd -= dt; H.fullT -= dt;
  const clawOut = S.cl[1] < CLAW.rest[1] - 2;
  const maxSp = UPG.eng.vals[S.up[1]] * (clawOut ? .35 : 1);
  if (S.dk) {
    if (Math.abs(it) > .15 || Math.abs(iv) > .3) { S.dk = 0; H.undockT = 6; ev(S, 'undock'); }
    else { const k = 1 - Math.exp(-2 * dt); x += (DOCK.x - x) * k; y += (DOCK.y - y) * k; z += (DOCK.z - z) * k; yaw += angDiff(yaw, DOCK.yaw) * k; spd = damp(spd, 0, 3, dt); vy = 0; yr = 0; }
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
    if (g + 2.3 - y > 3) { // a wall: block instead of climbing it
      if (Math.abs(spd) > 6 && H.scrapeCd <= 0) { hullHit(S, 1, 'scrape'); H.scrapeCd = 3; }
      x = px; z = pz; spd *= -.25; g = gAt(x, z);
    }
    const fl = g + 2.3;
    if (y < fl) { const pen = fl - y; y = fl; if ((pen > .35 && Math.abs(spd) > 5.5 || vy < -4.5) && H.scrapeCd <= 0) { hullHit(S, 1, 'scrape'); H.scrapeCd = 3; spd *= .5; } if (vy < 0) vy = 0; }
    y = Math.min(y, -6.5); x = clamp(x, -2550, 2550); z = clamp(z, -2550, 2550);
    const od = Math.hypot(x - OUTPOST.x, z - OUTPOST.z); if (od < 15) { x = OUTPOST.x + (x - OUTPOST.x) / od * 15; z = OUTPOST.z + (z - OUTPOST.z) / od * 15; spd *= .5; }
    if (H.undockT <= 0 && Math.hypot(x - DOCK.x, z - DOCK.z) < 18 && Math.abs(y - DOCK.y) < 12 && Math.abs(spd) < 6.5) {
      S.dk = 1; ev(S, 'dock'); sell(S);
      for (const [id, , , , , , , ] of S.cr) { const a = H.ai.get(id); if (a && a.mode !== 4) { a.mode = 3; a.t = 8; } }
    }
  }
  S.sub = [x, y, z, yaw, spd, yr, vy];
  const depth = -y; S.st.maxD = Math.max(S.st.maxD, depth);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw); const cx = x, cy = y + 1.5, cz = z;

  // ---- pressure ----
  const rating = UPG.hull.vals[S.up[0]];
  if (depth > rating) { H.crushT -= dt * (1 + (depth - rating) / 25); if (H.crushT <= 0) { spawnLeak(S, 'crush'); ev(S, 'crush'); H.crushT = 5; } }
  else H.crushT = Math.max(H.crushT, 3.5);

  // ---- flooding & repair ----
  const pump = UPG.pumps.vals[S.up[4]];
  S.fl = clamp(S.fl + (S.lk.length * .0105 - pump - (S.dk ? .06 : 0)) * dt, 0, 1);
  const bots = [...H.bots.values()];
  for (let i = S.lk.length - 1; i >= 0; i--) {
    const l = S.lk[i]; let rate = S.dk ? .5 : 0;
    for (const c of crew) if (c.p.patch === l[0] && S.pi !== c.id && S.nv !== c.id) rate += .8;
    for (const b of bots) if (b.patch && b.leak === l[0]) rate += .38;
    l[2] += rate * dt;
    if (l[2] >= 1) { S.lk.splice(i, 1); ev(S, 'fix', l[1]); }
  }
  if (S.fl >= 1) { lose(S); return; }

  // ---- claw arm ----
  {
    const cap = UPG.cargo.vals[S.up[5]]; const cable = UPG.claw.vals[S.up[6]];
    const op = crew.find(c => c.id === S.cw) || (pilotClaw ? pc : null);
    const cl = S.cl; const held = cl[4]; const wf = held >= 0 ? TTYPE[TREASURES[held].type].w : 1;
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
          if (best >= 0) { cl[4] = best; S.got.push(best); delete S.mv[best]; ev(S, 'grab', best); } else ev(S, 'clack', 1);
        }
      }
    } else {
      // nobody on the claw: winch it home
      const k = Math.min(1, dt * 1.6); for (let i = 0; i < 3; i++) cl[i] += (CLAW.rest[i] - cl[i]) * k;
    }
    // limits
    const hx = cl[0] - CLAW.rest[0], hz = cl[2] - CLAW.rest[2], hr = Math.hypot(hx, hz); if (hr > CLAW.R) { cl[0] = CLAW.rest[0] + hx / hr * CLAW.R; cl[2] = CLAW.rest[2] + hz / hr * CLAW.R; }
    cl[1] = clamp(cl[1], CLAW.rest[1] - cable, CLAW.rest[1]);
    const w = clawWorld(S); const g = terrainH(w[0], w[2]) + .9; if (w[1] < g) cl[1] += g - w[1];
    // stow into cargo when reeled home
    if (cl[4] >= 0 && Math.hypot(cl[0] - CLAW.rest[0], cl[1] - CLAW.rest[1], cl[2] - CLAW.rest[2]) < 1.7) {
      if (holdUsed(S.cg) + (TSIZE[TREASURES[cl[4]].type] || 1) <= cap) { const id = cl[4]; const ty = TREASURES[id].type; S.cg.push([TKEYS.indexOf(ty), TREASURES[id].value]); S.st.sal++; if (ty === 'idol' || ty === 'mask') S.st.idols++; if (id === HEART) S.st.heart = 1; cl[4] = -1; cl[3] = 0; ev(S, 'loot', [TKEYS.indexOf(ty), TREASURES[id].value]); }
      else if (H.fullT <= 0) { ev(S, 'full'); H.fullT = 6; }
    }
  }
  // ---- discoveries ----
  for (const L of LANDMARKS) { if (S.disc.includes(L.id)) continue; if (Math.hypot(L.x - cx, L.z - cz) < 80 && Math.abs(L.y - cy) < 140) { S.disc.push(L.id); S.m += L.bonus; S.st.earned += L.bonus; S.st.disc = (S.st.disc || 0) + 1; ev(S, 'disc', L.id); } }

  // ---- crew actions: fire / ping / buy / waypoint ----
  for (const c of crew) {
    const a = S.ack[c.id], p = c.p;
    if (p.fire && p.fire !== a[1]) { a[1] = p.fire; if (c.id === S.pi && H.shotCd <= 0 && !S.dk) fire(S, x, y, z, fx, fz); }
    if (p.ping && p.ping !== a[2]) { a[2] = p.ping; if (c.id === S.nv && H.pingCd <= 0) { doPing(S); H.pingCd = 5; } }
    if (p.buy && p.buy[0] !== a[0]) {
      a[0] = p.buy[0]; const k = p.buy[1] | 0; if (S.up[k] === undefined) S.up[k] = 0; const lv = S.up[k], u = UPG[UPK[k]];
      if (u && lv < 4 && S.m >= u.cost[lv]) { S.m -= u.cost[lv]; S.up[k]++; S.st.buys++; ev(S, 'buy', k); } else ev(S, 'nofunds', k);
    }
    if (c.id === S.nv && p.wp !== undefined) S.wp = p.wp || 0;
  }

  // ---- shots ----
  for (let i = S.sh.length - 1; i >= 0; i--) {
    const s = S.sh[i]; s[1] += s[4] * 80 * dt; s[2] += s[5] * 80 * dt; s[3] += s[6] * 80 * dt; s[7] -= dt; let hit = false;
    for (const c of S.cr) {
      if (c[6] === 4) continue; const C = CTYPE[CTYPES[c[1]]]; const a = H.ai.get(c[0]); if (!a) continue;
      let d = Math.hypot(s[1] - c[2], s[2] - c[3], s[3] - c[4]);
      if (a.segs) for (const q of a.segs) d = Math.min(d, Math.hypot(s[1] - q[0], s[2] - q[1], s[3] - q[2]));
      if (d < C.r + 1.6) {
        hit = true; a.hp -= UPG.cannon.vals[S.up[3]]; c[7] = Math.max(0, a.hp / (a.mhp || C.hp)); ev(S, 'zap', [Math.round(s[1]), Math.round(s[2]), Math.round(s[3])]);
        if (a.hp <= 0) { a.mode = 4; a.t = 5; c[6] = 4; const b = Math.round(C.bounty * (1 + depth / 3000) / 10) * 10; S.st.kills++; S.m += b; S.st.earned += b; ev(S, 'kill', [c[1], b]); }
        else if (a.mode === 2 || Math.random() < .5) { a.mode = 3; a.t = 2.5; }
        break;
      }
    }
    if (hit || s[7] <= 0) S.sh.splice(i, 1);
  }

  // ---- creatures ----
  H.spawnT -= dt;
  const alive = S.cr.filter(c => c[6] !== 4).length;
  const maxC = depth < 90 ? 0 : Math.min(5, 1 + Math.floor(Math.log2(1 + depth / 300)));
  if (H.spawnT <= 0 && alive < maxC && !S.dk) {
    H.spawnT = 10 + Math.random() * 10;
    const cand = CTYPES.map((k, i) => ({ k, i, C: CTYPE[k] })).filter(o => o.C.dmin <= depth + 15 && !(o.k === 'levi' && S.cr.some(c => c[1] === o.i)));
    if (cand.length) {
      let tw = cand.reduce((s, o) => s + o.C.w, 0), r = Math.random() * tw, pick = cand[0]; for (const o of cand) { r -= o.C.w; if (r <= 0) { pick = o; break; } }
      const a = Math.random() * Math.PI * 2, dist = 95 + Math.random() * 30; let sx = cx + Math.cos(a) * dist, sz = cz + Math.sin(a) * dist; let sy = clamp(cy + (Math.random() - .5) * 30, terrainH(sx, sz) + 6, -8);
      const id = nid(S); S.cr.push([id, pick.i, sx, sy, sz, 0, 0, 1]);
      const hp = pick.C.hp * (1 + depth / 2000); H.ai.set(id, { vx: 0, vy: 0, vz: 0, mode: 0, t: 0, ang: Math.random() * 6, cw: Math.random() < .5 ? 1 : -1, hp, mhp: hp, dir: [Math.cos(a + 2), 0, Math.sin(a + 2)] });
    }
  }
  const subV = [fx * spd, vy, fz * spd];
  for (let i = S.cr.length - 1; i >= 0; i--) {
    const c = S.cr[i]; const C = CTYPE[CTYPES[c[1]]]; let a = H.ai.get(c[0]);
    if (!a) { const mh = C.hp * (1 + depth / 2000); a = { vx: 0, vy: 0, vz: 0, mode: c[6] === 4 ? 4 : 1, t: 4, ang: 0, cw: 1, hp: mh * c[7], mhp: mh, dir: [1, 0, 0] }; H.ai.set(c[0], a); }
    let px = c[2], py = c[3], pz = c[4];
    const dx = cx - px, dy = cy - py, dz = cz - pz, dist = Math.hypot(dx, dy, dz);
    let tx = px + a.dir[0] * 20, ty = py, tz = pz + a.dir[2] * 20, sp = C.speed * .4, k = 1.4;
    a.t -= dt;
    if (S.dk && a.mode !== 4 && a.mode !== 3) { a.mode = 3; a.t = 8; }
    if (a.mode === 0) { if (dist < 90) { a.mode = 1; a.t = 4 + Math.random() * 4; a.ang = Math.atan2(pz - cz, px - cx); } }
    else if (a.mode === 1) {
      a.ang += dt * .45 * a.cw; const R = 30 + C.r * 2; tx = cx + Math.cos(a.ang) * R; ty = cy + Math.sin(S.t * .7 + c[0]) * 5; tz = cz + Math.sin(a.ang) * R; sp = C.speed * .75;
      if (a.t <= 0) { a.mode = 2; a.t = 5; ev(S, 'roar', c[1]); }
    } else if (a.mode === 2) {
      tx = cx + subV[0] * .6; ty = cy + subV[1] * .6; tz = cz + subV[2] * .6; sp = C.speed * 1.7; k = 2.6;
      // distance to sub's body segment
      let best = 1e9; for (let s = -9; s <= 10; s += 3.8) { const bx = cx - fx * s, bz = cz - fz * s; const d = Math.hypot(bx - px, cy - py, bz - pz); if (d < best) best = d; }
      if (a.segs) for (const q of a.segs.slice(0, 3)) { for (let s = -9; s <= 10; s += 3.8) best = Math.min(best, Math.hypot(cx - fx * s - q[0], cy - q[1], cz - fz * s - q[2])); }
      if (best < C.r + 3.3) { hullHit(S, C.dmg + (depth > 3000 ? 1 : 0), 'bite', c[1]); a.mode = 3; a.t = 3 + Math.random() * 2; }
      else if (a.t <= 0) { a.mode = 1; a.t = 4 + Math.random() * 3; }
    } else if (a.mode === 3) {
      const n = Math.max(dist, 1); tx = px - dx / n * 50; ty = py - dy / n * 10; tz = pz - dz / n * 50; sp = C.speed * 1.1;
      if (a.t <= 0) { a.mode = S.dk ? 3 : 1; a.t = 5 + Math.random() * 4; }
    } else if (a.mode === 4) { a.vx *= .97; a.vz *= .97; a.vy = damp(a.vy, -2.5, 1, dt); if (a.t <= 0) { S.cr.splice(i, 1); H.ai.delete(c[0]); continue; } }
    if (a.mode !== 4) {
      const ex = tx - px, ey = ty - py, ez = tz - pz, en = Math.hypot(ex, ey, ez) || 1;
      a.vx = damp(a.vx, ex / en * sp, k, dt); a.vy = damp(a.vy, ey / en * sp * .6, k, dt); a.vz = damp(a.vz, ez / en * sp, k, dt);
    }
    px += a.vx * dt; py += a.vy * dt; pz += a.vz * dt;
    py = clamp(py, terrainH(px, pz) + 4, -5);
    c[2] = px; c[3] = py; c[4] = pz;
    if (a.mode !== 4 && Math.hypot(a.vx, a.vz) > .5) c[5] = c[5] + angDiff(c[5], Math.atan2(-a.vx, -a.vz)) * Math.min(1, dt * 4);
    c[6] = a.mode;
    if (C.r > 5) { // leviathan body for hit tests (approx chain behind head)
      const bx = Math.sin(c[5]), bz = Math.cos(c[5]); a.segs = [0, 1, 2, 3, 4, 5, 6].map(j => [px + bx * j * 7, py, pz + bz * j * 7]);
    }
    if (dist > 300) { S.cr.splice(i, 1); H.ai.delete(c[0]); }
  }

  // ---- bots ----
  const nb = clamp(3 - crew.length, 0, 2); const want = ['Helena', 'Dan'].slice(0, nb);
  for (const [n] of H.bots) if (!want.includes(n)) { if (S.nv === 'bot:' + n) S.nv = ''; H.bots.delete(n); }
  for (const n of want) if (!H.bots.has(n)) { const prev = (S.bt || []).find(b => b[0] === n); H.bots.set(n, { n, x: prev ? prev[1] : (n === 'Dan' ? .8 : -.6), z: prev ? prev[2] : (n === 'Dan' ? -1 : 6), yaw: 0, walk: 0, seat: 0, patch: 0, leak: 0, idleT: 0, ix: 0, iz: 0 }); }
  const claimed = new Map();
  for (const b of H.bots.values()) botStep(S, b, dt, depth, claimed);
  S.bt = [...H.bots.values()].map(b => [b.n, b.x, b.z, b.yaw, b.walk, b.seat, b.patch]);

  // ---- objectives ----
  let guard = 0; while (S.ob < OBJ.length - 1 && objDone(S.ob, S, depth) && guard++ < 3) { S.ob++; ev(S, 'obj', S.ob); }
  H.saveT -= dt; if (H.saveT <= 0) { H.saveT = 4; saveState(S); }
}

function fire(S, x, y, z, fx, fz) {
  H.shotCd = .75 - S.up[3] * .09;
  const ox = x + fx * 10.5, oy = y + 1.0, oz = z + fz * 10.5;
  let dx = fx, dy = 0, dz = fz, best = 130;
  for (const c of S.cr) {
    if (c[6] === 4) continue; const vx = c[2] - ox, vy = c[3] - oy, vz = c[4] - oz, d = Math.hypot(vx, vy, vz);
    if (d < best && (vx * fx + vz * fz) / d > .8) { best = d; dx = vx / d; dy = vy / d; dz = vz / d; }
  }
  S.sh.push([S.nid++, ox, oy, oz, dx, dy, dz, 1.7]); ev(S, 'fire');
}

function leakFloor(slot) { const [x, , z, nx, , nz] = LEAK_SLOTS[slot]; const p = { x: x + nx * .8, z: z + nz * .8 }; return collide(p, .3); }
function botStep(S, b, dt, depth, claimed) {
  b.patch = 0; let target = null;
  const leakTarget = () => {
    let best = null, bd = 1e9;
    for (const l of S.lk) { const p = leakFloor(l[1]); const d = Math.hypot(p.x - b.x, p.z - b.z) + (claimed.get(l[0]) ? 6 : 0); if (d < bd) { bd = d; best = { x: p.x, z: p.z, leak: l[0], slot: l[1] }; } }
    if (best) claimed.set(best.leak, 1); return best;
  };
  if (b.n === 'Dan') {
    const humanNav = S.nv && S.nv !== 'bot:Dan';
    if (S.lk.length >= 3 || humanNav) { if (S.nv === 'bot:Dan') S.nv = ''; b.seat = 0; target = leakTarget(); }
    else if (b.seat) {
      b.x = SEAT.nav.x; b.z = SEAT.nav.z; b.yaw = 0; b.walk = 0; S.nv = 'bot:Dan';
      H.botPing -= dt; if (H.botPing <= 0 && !S.dk && depth > 15) { doPing(S); H.botPing = 22; }
      return;
    } else if (!S.nv) target = { x: SEAT.nav.x, z: SEAT.nav.z + .7, seat: 1 };
  } else target = leakTarget();
  if (!target) {
    b.idleT -= dt; if (b.idleT <= 0) { const spots = [[-1.2, 1.6], [.6, 6.2], [.3, -.6], [-.4, 3.0], [1.2, 8.9]]; const s = spots[(Math.random() * spots.length) | 0]; b.ix = s[0]; b.iz = s[1]; b.idleT = 6 + Math.random() * 6; }
    target = { x: b.ix, z: b.iz, idle: 1 };
  }
  // path through bulkhead doors
  const rb = roomOf(b.z), rt = roomOf(target.z); let gx = target.x, gz = target.z;
  if (rb !== rt) {
    const dir = rt > rb ? 1 : -1; const bz = dir > 0 ? SUBI.bulk[rb] : SUBI.bulk[rb - 1]; const before = bz - dir * .9;
    if (Math.abs(b.x) < .45 && (b.z - before) * dir > -.25) { gx = 0; gz = bz + dir * 1.0; } else { gx = 0; gz = before; }
  }
  const dx = gx - b.x, dz = gz - b.z, d = Math.hypot(dx, dz);
  const arrived = rb === rt && d < .3;
  if (!arrived) {
    const sp = (target.idle ? 1.3 : 2.4) * (1 - S.fl * .4); const st = Math.min(d, sp * dt);
    const p = collide({ x: b.x + dx / d * st, z: b.z + dz / d * st }, .28); b.x = p.x; b.z = p.z;
    b.yaw += angDiff(b.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 8); b.walk = sp / 2.4;
  } else {
    b.walk = 0;
    if (target.seat) { b.seat = 1; S.nv = 'bot:Dan'; }
    else if (target.leak) { b.patch = 1; b.leak = target.leak; const [lx, , lz] = LEAK_SLOTS[target.slot]; b.yaw += angDiff(b.yaw, Math.atan2(-(lx - b.x), -(lz - b.z))) * Math.min(1, dt * 8); }
  }
}

// rounded copy for the network
export function pack(S) {
  const r = v => typeof v === 'number' ? Math.round(v * 100) / 100 : v;
  return JSON.parse(JSON.stringify(S, (k, v) => r(v)));
}
