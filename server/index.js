import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from '../docs/engine/room.js';
import { loadWords } from '../docs/engine/brawl.js';
import { newCode } from '../docs/engine/util.js';

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
loadWords(await readFile(path.join(PUBLIC, 'engine', 'words.txt'), 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.txt': 'text/plain; charset=utf-8' };
const rooms = new Map();

// The address phones on the same wifi can reach. Skips VPN / Docker style adapters.
export function lanAddress() {
  const found = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      let score = 0;
      if (/^(192\.168\.|10\.)/.test(a.address)) score += 2;
      if (/^(en|eth|wl|wi-?fi|ethernet)/i.test(name)) score += 2;
      if (/docker|veth|vmnet|virtual|vbox|utun|tun|tap|bridge|br-|wsl|vethernet|tailscale/i.test(name)) score -= 5;
      found.push({ address: a.address, score });
    }
  }
  return found.sort((a, b) => b.score - a.score)[0]?.address || 'localhost';
}

const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    if (p === '/tv') p = '/tv.html';
    const file = path.normalize(path.join(PUBLIC, p));
    if (!file.startsWith(PUBLIC + path.sep)) throw new Error('outside');
    let body = await readFile(file);
    // Tells the page to use this server's socket rather than browser-to-browser.
    if (file.endsWith('.html')) body = String(body).replace('<html ', '<html data-server ');
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': file.endsWith('.woff2') ? 'max-age=86400' : 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  }
});

function joinInfo(origin, code) {
  let base = process.env.PUBLIC_URL;
  if (!base) {
    let u;
    try { u = new URL(origin); } catch { u = new URL(`http://localhost:${PORT}`); }
    if (['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) u.hostname = lanAddress();
    base = u.origin;
  }
  base = base.replace(/\/$/, '');
  const url = `${base}/?c=${code}`;
  return { t: 'join', base: base.replace(/^https?:\/\//, ''), url };
}

const wss = new WebSocketServer({ server, maxPayload: 512 * 1024 });
wss.on('connection', (ws) => {
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => ws.room?.leave(ws));
  ws.on('message', async (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try {
      if (m.t === 'ping') return ws.send('{"t":"pong"}');
      if (m.t === 'host') {
        if (ws.room) return;
        let room = rooms.get(m.code);
        if (!room || room.hostKey !== m.key) {
          if (rooms.size >= 200) return;
          let code;
          do code = newCode(); while (rooms.has(code));
          room = new Room(code);
          rooms.set(room.code, room);
        }
        ws.room = room;
        ws.isTv = true;
        room.tvs.add(ws);
        ws.send(JSON.stringify({ t: 'hosting', code: room.code, key: room.hostKey }));
        ws.send(JSON.stringify(joinInfo(m.origin, room.code)));
        ws.send(JSON.stringify(room.view(null)));
        return;
      }
      if (m.t === 'join') {
        if (ws.isTv) return;
        const code = String(m.code || '').toUpperCase();
        // At home there's normally one party on, so a missing code still works.
        const room = rooms.get(code) || (!code && rooms.size === 1 ? [...rooms.values()][0] : null);
        const r = room ? room.join(ws, m) : { error: 'noroom' };
        if (r.error) ws.send(JSON.stringify({ t: 'error', error: r.error }));
        return;
      }
      if (ws.room && (ws.isTv || ws.player)) ws.room.message(ws.isTv ? null : ws.player, m);
    } catch (e) {
      console.error('message failed', m.t, e);
    }
  });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
  for (const [code, r] of rooms) {
    const empty = !r.tvs.size && !r.activePlayers().length;
    if (empty && Date.now() - r.touched > 3 * 3600e3) { r.destroy(); rooms.delete(code); }
  }
}, 10000);

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${PORT} is busy. Try: PORT=3001 npm start`);
  else console.error(e);
  process.exit(1);
});
server.listen(PORT, () => {
  console.log(`\n  🎄 MERRY MAYHEM is running!\n\n  1. On this laptop open   http://localhost:${PORT}/tv\n  2. Phones scan the QR code (same wifi), or go to http://${lanAddress()}:${PORT}\n`);
});
