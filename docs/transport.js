// How screens talk to each other. Two ways, same game code:
//  - Served by `npm start`: everyone uses a WebSocket to the laptop.
//  - Hosted as plain files (GitHub Pages): the TV's browser tab runs the game
//    and phones connect straight to it over WebRTC. PeerJS's free public broker
//    only introduces them to each other.
import { newCode } from './engine/util.js';

export const hasServer = document.documentElement.hasAttribute('data-server');
const webSocket = () => new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
const peerId = (code) => `merry-mayhem-party-${code.toLowerCase()}`;
const peerOptions = () => globalThis.PEER_OPTIONS || {}; // lets tests use their own broker
const loadPeer = () => import('./vendor/peerjs.js').then((m) => m.Peer);

/* ---------- phone ---------- */
export function phoneSocket(hello) {
  if (hasServer) return webSocket();
  if (!hello?.code) return null;
  const sock = { readyState: 0 };
  let peer, conn, timer;
  const finish = (code = 1006, error) => {
    if (sock.readyState === 3) return;
    // Someone typing a code needs to hear why. A phone finding its way back just retries.
    if (error && !hello.token) sock.onmessage?.({ data: JSON.stringify({ t: 'error', error }) });
    sock.readyState = 3;
    clearTimeout(timer); peer?.destroy();
    sock.onclose?.({ code });
  };
  sock.send = (s) => conn?.send(s);
  sock.close = () => finish(1000);
  timer = setTimeout(() => finish(1006, 'offline'), 15000);
  loadPeer().then((Peer) => {
    if (sock.readyState === 3) return;
    peer = new Peer(peerOptions());
    peer.on('open', () => {
      conn = peer.connect(peerId(hello.code), { reliable: true });
      conn.on('open', () => { clearTimeout(timer); sock.readyState = 1; sock.onopen?.(); });
      conn.on('data', (d) => {
        if (d === 'replaced') { finish(4000); return; }
        sock.onmessage?.({ data: d });
      });
      conn.on('close', () => finish());
      conn.on('error', () => finish(1006, 'offline'));
    });
    peer.on('error', (e) => {
      if (sock.readyState === 1 && ['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) return; // only the broker went away
      finish(1006, e.type === 'peer-unavailable' ? 'noroom' : 'offline');
    });
  }).catch(() => finish(1006, 'offline'));
  return sock;
}

/* ---------- TV ---------- */
export function tvSocket() {
  if (hasServer) return webSocket();
  const sock = { readyState: 0 };
  const toTv = (m) => sock.onmessage?.({ data: typeof m === 'string' ? m : JSON.stringify(m) });
  const tv = { readyState: 1, send: toTv };
  let room, peer, stopped = false;
  const begin = (async () => {
    const [{ Room }, { loadWords }, words] = await Promise.all([
      import('./engine/room.js'), import('./engine/brawl.js'), fetch(new URL('./engine/words.txt', import.meta.url)).then((r) => { if (!r.ok) throw new Error('words'); return r.text(); }),
    ]);
    loadWords(words);
    return (code) => new Room(code);
  })();

  function announce() {
    toTv({ t: 'hosting', code: room.code, key: room.hostKey });
    const url = new URL('./', location.href);
    const base = (url.host + url.pathname).replace(/\/$/, '');
    url.search = `?c=${room.code}`;
    toTv({ t: 'join', base, url: url.href });
    toTv(room.view(null));
  }

  const clients = new Set();
  function accept(conn) {
    const ws = { readyState: 0, heard: Date.now() };
    ws.send = (s) => { try { conn.send(s); } catch { /* closing */ } };
    ws.drop = () => {
      if (ws.readyState === 3) return;
      ws.readyState = 3; clients.delete(ws); ws.room?.leave(ws); conn.close();
    };
    // Room only closes a phone when the same player opens another tab.
    ws.close = () => { ws.send('replaced'); setTimeout(ws.drop, 500); };
    conn.on('open', () => { ws.readyState = 1; clients.add(ws); });
    conn.on('close', ws.drop);
    conn.on('error', ws.drop);
    conn.on('data', (raw) => {
      ws.heard = Date.now();
      if (typeof raw !== 'string' || raw.length > 512 * 1024) return;
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      try {
        if (m.t === 'ping') ws.send('{"t":"pong"}');
        else if (m.t === 'join') { const r = room.join(ws, m); if (r.error) ws.send(JSON.stringify({ t: 'error', error: r.error })); }
        else if (ws.player) room.message(ws.player, m);
      } catch (e) { console.error('message failed', m.t, e); }
    });
  }
  setInterval(() => { for (const ws of clients) if (Date.now() - ws.heard > 14000) ws.drop(); }, 3000);

  async function openParty(code, wanted, tries = 0) {
    const Peer = await loadPeer();
    if (stopped) return;
    peer = new Peer(peerId(code), peerOptions());
    peer.on('open', () => { toTv({ t: 'trouble', text: '' }); });
    peer.on('connection', accept);
    // Phones already here are unaffected if the broker drops; new ones need it back.
    peer.on('disconnected', () => { if (!stopped && !peer.destroyed) setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 3000); });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') {
        // After a refresh the broker holds our old name for a moment, so wait for it.
        peer.destroy();
        if (wanted && tries < 8) setTimeout(() => openParty(code, true, tries + 1), 1500);
        else { room.code = newCode(); announce(); openParty(room.code, false); }
        return;
      }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
        toTv({ t: 'trouble', text: "Can't reach the internet, so new phones can't join. Retrying..." });
        if (peer.destroyed) setTimeout(() => openParty(room.code, true), 4000);
      }
    });
  }

  sock.send = (raw) => {
    const m = JSON.parse(raw);
    if (m.t === 'ping') { toTv('{"t":"pong"}'); return; }
    if (m.t !== 'host') { room.message(null, m); return; }
    const again = /^[A-Z]{4}$/.test(m.code || '');
    room.code = again ? m.code : newCode();
    room.tvs.add(tv);
    announce();
    openParty(room.code, again);
  };
  sock.close = () => {};
  begin.then((make) => { room = make(''); sock.readyState = 1; sock.onopen?.(); })
    .catch(() => { sock.readyState = 3; sock.onclose?.({ code: 1006 }); });

  addEventListener('pagehide', () => { stopped = true; peer?.destroy(); });
  // The game lives in this tab, so a stray refresh would end it.
  addEventListener('beforeunload', (e) => { if (room?.phase === 'game') { e.preventDefault(); e.returnValue = ''; } });
  return sock;
}
