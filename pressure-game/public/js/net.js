// Co-op over the artifact "room" capability. Presence only: each player publishes their own
// state; the host (earliest aboard) also publishes the world. Works solo when no room is available.
export const NET = { room: null, me: 'local', host: true, hostId: 'local', peers: [], since: Date.now(), status: 'solo', code: '', cap: 0 };

// When hosted on our own server: a WebSocket relay that offers the same calls as the artifact room.
// If the connection drops it reconnects by itself (same crew code), and tells the game what's happening.
function wsRoom(code) {
  return new Promise((resolve, reject) => {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    let ws = null, me = null, mine = {}, tries = 0, opened = false, dead = false; const peers = new Map(), hs = [], errs = [];
    const emit = () => { const arr = [...peers.values()].map(p => ({ peer: p.peer, presence: p.presence, isMe: p.peer === me, sameTab: p.peer === me, kind: 'viewer', guest: false })); for (const h of hs) h({ peers: arr, joined: [], left: [], updated: [] }); };
    const api = {
      status: 'connecting', onStatus: null,
      presence: async patch => { mine = { ...mine }; for (const k in patch) { if (patch[k] === null) delete mine[k]; else mine[k] = patch[k]; } if (me) peers.set(me, { peer: me, presence: mine }); if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify({ t: 'p', presence: patch })); } catch (e) { } } emit(); },
      onPeers: (h, err) => { hs.push(h); if (err) errs.push(err); setTimeout(emit, 0); return () => { }; },
      peers: () => [...peers.values()],
      close: () => { dead = true; try { ws.close(); } catch (e) { } },
    };
    const setStatus = st => { api.status = st; if (api.onStatus) api.onStatus(st); };
    const open = () => {
      ws = new WebSocket(`${proto}://${location.host}/ws?room=${encodeURIComponent(code)}`);
      let gotHello = false;
      ws.onmessage = e => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.t === 'hello') {
          gotHello = true; tries = 0; me = m.id; peers.clear(); for (const p of m.peers) peers.set(p.id, { peer: p.id, presence: p.presence }); peers.set(me, { peer: me, presence: mine });
          // re-send everything we had, so the crew sees us straight away
          try { ws.send(JSON.stringify({ t: 'p', presence: mine })); } catch (er) { }
          emit(); if (!opened) { opened = true; resolve(api); } setStatus('online');
        } else if (m.t === 'p') { peers.set(m.id, { peer: m.id, presence: m.presence }); emit(); }
        else if (m.t === 'leave') { peers.delete(m.id); emit(); }
      };
      ws.onclose = ev => {
        if (dead) return;
        if (!opened && tries === 0 && !gotHello) { /* first attempt failed: keep trying in the background */ }
        if (ev && ev.code === 1013) { setStatus('full'); for (const f of errs) f({ code: 'full' }); if (!opened) reject(new Error('full')); return; }
        // drop everyone else so we don't act on stale state, then retry with backoff
        tries++; if (tries > 12) { setStatus('offline'); for (const f of errs) f({ code: 'upstream_error', message: 'closed' }); if (!opened) reject(new Error('ws')); return; }
        setStatus('reconnecting'); for (const k of [...peers.keys()]) if (k !== me) peers.delete(k); emit(); setTimeout(open, Math.min(8000, 600 * Math.pow(1.6, tries)));
      };
      ws.onerror = () => { };
    };
    open();
    setTimeout(() => { if (!opened) { dead = true; try { ws.close(); } catch (e) { } reject(new Error('timeout')); } }, 15000);
  });
}

export async function connect(code, onChange) {
  NET.code = code;
  try {
    NET.status = 'connecting'; onChange && onChange();
    let room = null;
    if (window.claude && typeof window.claude.use === 'function') { const lobby = await window.claude.use('room'); if (lobby) room = await lobby.join(('crew-' + code).slice(0, 48)); }
    else if (location.protocol.startsWith('http')) room = await wsRoom(code);
    if (!room) { NET.status = 'solo'; onChange && onChange(); return false; }
    NET.room = room;
    if ('onStatus' in room) room.onStatus = st => { NET.status = st; if (NET.onStatus) NET.onStatus(st); };
    room.onPeers(ch => {
      const before = new Map(NET.peers.filter(p => !p.sameTab && p.presence && p.presence.p).map(p => [p.peer, p.presence.p.n || 'Crew']));
      NET.peers = ch.peers; const me = ch.peers.find(p => p.sameTab); if (me) NET.me = me.peer; elect();
      if (NET.status !== 'reconnecting') NET.status = 'online';
      const now = new Map(ch.peers.filter(p => !p.sameTab && p.presence && p.presence.p).map(p => [p.peer, p.presence.p.n || 'Crew']));
      if (NET.onCrew && NET.status === 'online') { for (const [id, n] of now) if (!before.has(id)) NET.onCrew('join', n, id); for (const [id, n] of before) if (!now.has(id)) NET.onCrew('leave', n, id); }
      onChange && onChange();
    },
      e => { NET.room = null; NET.status = e && e.code === 'full' ? 'full' : 'offline'; NET.host = true; NET.hostId = NET.me; if (NET.onStatus) NET.onStatus(NET.status); onChange && onChange(); });
    return true;
  } catch (e) { NET.room = null; NET.status = 'solo'; onChange && onChange(); return false; }
}

export function elect() {
  if (NET.cap) { NET.hostId = NET.me; NET.host = true; return; } // captain of this save always hosts it
  const c = NET.peers.filter(p => p.kind === 'viewer' && p.presence && p.presence.p && p.presence.p.since);
  // the crew's captain (whose save slot owns this crew code) hosts whenever they're aboard
  c.sort((a, b) => ((b.presence.p.cap ? 1 : 0) - (a.presence.p.cap ? 1 : 0)) || (a.presence.p.since - b.presence.p.since) || (a.peer < b.peer ? -1 : 1));
  NET.hostId = c.length ? c[0].peer : NET.me;
  NET.host = NET.hostId === NET.me || !NET.room;
}

let lastSend = 0, lastW = 0;
export function publish(p, w) {
  if (!NET.room) return;
  const now = performance.now();
  const patch = {};
  if (now - lastSend > 45) { patch.p = p; lastSend = now; }
  if (w && now - lastW > 70) { patch.w = w; lastW = now; }
  else if (!w && NET.lastHadW) { patch.w = null; }
  NET.lastHadW = !!w;
  if (Object.keys(patch).length) NET.room.presence(patch).catch(() => { });
}

// others aboard (excluding me), with sane presence
export function others() {
  if (!NET.room) return [];
  return NET.peers.filter(p => !p.sameTab && p.kind === 'viewer' && p.presence && p.presence.p);
}
export function hostWorld() {
  if (!NET.room || NET.host) return null;
  const h = NET.peers.find(p => p.peer === NET.hostId);
  return h && h.presence && h.presence.w ? h.presence.w : null;
}
