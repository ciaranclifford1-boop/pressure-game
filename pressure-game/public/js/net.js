// Co-op over the artifact "room" capability. Presence only: each player publishes their own
// state; the host (earliest aboard) also publishes the world. Works solo when no room is available.
export const NET = { room: null, me: 'local', host: true, hostId: 'local', peers: [], since: Date.now(), status: 'solo', code: '', cap: 0 };

// When hosted on our own server: a WebSocket relay that offers the same calls as the artifact room.
function wsRoom(code) {
  return new Promise((resolve, reject) => {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws?room=${encodeURIComponent(code)}`);
    let me = null, mine = {}; const peers = new Map(), hs = [], errs = [];
    const emit = () => { const arr = [...peers.values()].map(p => ({ peer: p.peer, presence: p.presence, isMe: p.peer === me, sameTab: p.peer === me, kind: 'viewer', guest: false })); for (const h of hs) h({ peers: arr, joined: [], left: [], updated: [] }); };
    const api = {
      presence: async patch => { mine = { ...mine }; for (const k in patch) { if (patch[k] === null) delete mine[k]; else mine[k] = patch[k]; } if (me) peers.set(me, { peer: me, presence: mine }); if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'p', presence: patch })); emit(); },
      onPeers: (h, err) => { hs.push(h); if (err) errs.push(err); setTimeout(emit, 0); return () => { }; },
      peers: () => [...peers.values()],
    };
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'hello') { me = m.id; for (const p of m.peers) peers.set(p.id, { peer: p.id, presence: p.presence }); peers.set(me, { peer: me, presence: mine }); emit(); resolve(api); }
      else if (m.t === 'p') { peers.set(m.id, { peer: m.id, presence: m.presence }); emit(); }
      else if (m.t === 'leave') { peers.delete(m.id); emit(); }
    };
    ws.onerror = () => reject(new Error('ws'));
    ws.onclose = () => { for (const f of errs) f({ code: 'upstream_error', message: 'closed' }); };
    setTimeout(() => { if (!me) { try { ws.close(); } catch (e) { } reject(new Error('timeout')); } }, 8000);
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
    room.onPeers(ch => { NET.peers = ch.peers; const me = ch.peers.find(p => p.sameTab); if (me) NET.me = me.peer; elect(); NET.status = 'online'; onChange && onChange(); },
      e => { NET.room = null; NET.status = 'solo'; NET.host = true; NET.hostId = NET.me; onChange && onChange(); });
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
