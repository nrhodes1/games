// Pretend family members, so you can try the games on your own.
//   npm run bots -- CODE [how many] [http://localhost:3000]
import WebSocket from 'ws';
import { readFileSync } from 'node:fs';
import { DICT, loadWords } from '../docs/engine/brawl.js';
import { stockPart } from '../docs/engine/franken.js';
loadWords(readFileSync(new URL('../docs/engine/words.txt', import.meta.url), 'utf8'));
const [code, count = '6', base = 'http://localhost:3000'] = process.argv.slice(2);
if (!code) { console.log('Usage: npm run bots -- CODE [how many] [url]'); process.exit(1); }
const NAMES = ['Nana', 'Grandpa', 'Auntie Jo', 'Uncle Bob', 'Mum', 'Cousin Max', 'Dad', 'Baby Sue', 'Gran'];
const LINES = ['A wobbly potato in love', 'Is that... Uncle Bob?', 'A cheese having a bad day', 'Santa doing his taxes', 'Two eggs arguing', 'A very sad octopus', 'The moon with legs', 'A horse on wheels'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const words = [...DICT].filter((w) => w.length >= 3 && w.length <= 6);
const ring = (cx, cy, r, c, w, a0 = 0, a1 = 6.4) => ({ c, w, p: Array.from({ length: 26 }, (_, i) => { const a = a0 + (a1 - a0) * i / 25; return [cx + Math.cos(a) * r * (1 + Math.sin(a * 3) * 0.06), cy + Math.sin(a) * r]; }).flat() });
function doodle() {
  const c = pick(['#ff3b4e', '#2f8fff', '#35b85a', '#ff9d2e', '#8f5bf0']), x = 420 + Math.random() * 160;
  return [ring(x, 420, 230, c, 60), ring(x, 420, 170, c, 160), ring(x - 90, 360, 34, '#ffffff', 60), ring(x + 90, 360, 34, '#ffffff', 60), ring(x - 84, 366, 8, '#2b1650', 24), ring(x + 84, 366, 8, '#2b1650', 24), ring(x, 450, 90, '#2b1650', 18, 0.3, 2.8),
    { c: '#2b1650', w: 22, p: [x - 80, 660, x - 130, 880, x - 190, 890] }, { c: '#2b1650', w: 22, p: [x + 80, 660, x + 130, 880, x + 190, 880] }, { c, w: 40, p: [x - 220, 440, 120, 300 + Math.random() * 300] }, { c, w: 40, p: [x + 220, 440, 880, 300 + Math.random() * 300] }, { c: '#35b85a', w: 14, p: [40, 900, 300, 890, 600, 905, 960, 895] }];
}
// Finds any word that crosses one letter already on the board.
function findPlay(g) {
  const n = g.size, at = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? '.' : g.letters[y * n + x]);
  const start = Math.floor(Math.random() * words.length);
  for (let k = 0; k < 9000; k++) {
    const w = words[(start + k * 7) % words.length].toUpperCase();
    for (let i = 0; i < w.length; i++) {
      const rack = [...g.rack]; let ok = true; const ids = [];
      for (let j = 0; j < w.length && ok; j++) { if (j === i) continue; const r = rack.findIndex((t) => t.l === w[j]); if (r < 0) ok = false; else ids[j] = rack.splice(r, 1)[0].id; }
      if (!ok) continue;
      for (let q = 0; q < n * n; q++) {
        if (g.letters[q] !== w[i]) continue;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          const x0 = (q % n) - dx * i, y0 = Math.floor(q / n) - dy * i, xe = x0 + dx * (w.length - 1), ye = y0 + dy * (w.length - 1);
          if (x0 < 0 || y0 < 0 || xe >= n || ye >= n || at(x0 - dx, y0 - dy) !== '.' || at(xe + dx, ye + dy) !== '.') continue;
          let fine = true; const cells = [];
          for (let j = 0; j < w.length && fine; j++) {
            if (j === i) continue;
            const x = x0 + dx * j, y = y0 + dy * j;
            if (at(x, y) !== '.' || at(x + dy, y + dx) !== '.' || at(x - dy, y - dx) !== '.') fine = false;
            cells.push({ id: ids[j], x, y });
          }
          if (fine) return cells;
        }
      }
    }
  }
  return null;
}
for (let b = 0; b < Math.min(9, Number(count)); b++) {
  setTimeout(() => {
    const ws = new WebSocket(base.replace(/^http/, 'ws'));
    let S = null, me, did = '';
    const send = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
    ws.on('open', () => send({ t: 'join', code: code.toUpperCase(), name: NAMES[b], avatar: { kind: (b * 5 + 1) % 12 } }));
    ws.on('close', () => { console.log(`${NAMES[b]} left`); });
    ws.on('error', (e) => console.log(e.message));
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'error') console.log(NAMES[b], m.error);
      if (m.t === 'you') me = m.id;
      if (m.t !== 'state') return;
      S = m; const g = m.game;
      if ((g?.name === 'telephone' || g?.name === 'franken') && g.stage === 'play' && !g.submitted && did !== g.step) {
        did = g.step;
        setTimeout(() => send({ t: 'submit', step: g.step, value: g.type === 'draw' ? doodle() : g.type === 'part' ? stockPart(g.step) : g.type === 'name' ? pick(['Nobby Two-Socks', 'Gerald', 'Baroness Splat', 'Uncle Bob on a good day', 'Tiny Kevin']) : pick(LINES) }), 1500 + Math.random() * 5000);
      }
      if (g?.stage === 'vote' && did !== 'v') { did = 'v'; setTimeout(() => send({ t: 'vote', book: Math.floor(Math.random() * g.order.length) }), 2500 + Math.random() * 3000); }
      if (!g) did = '';
    });
    setInterval(() => { if (S?.game?.stage === 'reveal' && Math.random() < 0.25) send({ t: 'react', emoji: pick(['😂', '❤️', '🤯', '👏', '💩']) }); if (S?.phase === 'lobby' && Math.random() < 0.1) send({ t: 'poke' }); }, 1000);
    const think = () => { const g = S?.game; if (g?.name === 'brawl' && g.stage === 'play' && g.rack) { const c = findPlay(g); send(c ? { t: 'play', cells: c } : { t: 'swap' }); } setTimeout(think, 6000 + Math.random() * 12000); };
    setTimeout(think, 5000);
  }, b * 400);
}
