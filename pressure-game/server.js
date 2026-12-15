// Pressure — static file server + co-op relay (WebSocket). Run: npm install && npm start
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const ROOT = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p === '/health') { res.writeHead(200); return res.end('ok'); }
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// Each crew code is a room. Every player publishes their "presence" (position, seat, inputs);
// the host player's presence also carries the world state. The server just relays it.
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2 * 1024 * 1024, perMessageDeflate: false });
const rooms = new Map();
let nextId = 1;

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, 'http://x');
  const room = (url.searchParams.get('room') || 'main').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40) || 'main';
  if (!rooms.has(room)) rooms.set(room, new Map());
  const R = rooms.get(room);
  if (R.size >= 8) { ws.close(1013, 'Room full'); return; }
  const id = (nextId++).toString(36) + Math.random().toString(36).slice(2, 7);
  const me = { ws, presence: {} };
  R.set(id, me);
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  ws.send(JSON.stringify({ t: 'hello', id, peers: [...R].filter(([k]) => k !== id).map(([k, v]) => ({ id: k, presence: v.presence })) }));
  ws.on('message', buf => {
    let m; try { m = JSON.parse(buf); } catch { return; }
    if (m.t !== 'p' || !m.presence || typeof m.presence !== 'object') return;
    for (const k of Object.keys(m.presence)) { if (m.presence[k] === null) delete me.presence[k]; else me.presence[k] = m.presence[k]; }
    const out = JSON.stringify({ t: 'p', id, presence: me.presence });
    for (const [k, v] of R) if (k !== id && v.ws.readyState === 1) v.ws.send(out);
  });
  ws.on('close', () => {
    R.delete(id);
    const out = JSON.stringify({ t: 'leave', id });
    for (const v of R.values()) if (v.ws.readyState === 1) v.ws.send(out);
    if (!R.size) rooms.delete(room);
  });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 30000);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Pressure running on port ' + PORT));
