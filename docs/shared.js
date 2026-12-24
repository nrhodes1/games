// Bits used by both the TV and the phones.
const BRIGHT = ['#ff6f61', '#4fb3ff', '#ffd02e', '#5bd66b', '#b893ff', '#ff9d2e', '#ff8fcf', '#2fd6c8', '#d3a06f', '#b9c4d6'];
const DEEP = ['#ff6a55', '#5b8cff', '#ffc83d', '#58cf7c', '#b07be8', '#ff9438', '#ff8fb8', '#2fc4c0', '#d19a63', '#c3cbe0'];
export const COLORS = [...BRIGHT]; // player colours; the theme decides which set
export const setColors = (theme) => COLORS.splice(0, COLORS.length, ...(theme === 'dream' ? DEEP : BRIGHT));
import { VALUES } from './engine/letters.js';
export const tile = (l) => `${l}<small>${VALUES[l]}</small>`;
export const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const $ = (sel, root = document) => root.querySelector(sel);
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private tab */ } },
};

// Connection that keeps reconnecting: phones drop off whenever they lock.
// `makeSocket(hello)` returns something WebSocket-shaped (see transport.js).
export function connect({ makeSocket, hello, onMessage, onStatus }) {
  let ws, tries = 0, dead = false, timer, lastHeard = 0;
  const open = () => {
    clearTimeout(timer);
    if (dead) return;
    ws = makeSocket(hello());
    if (!ws) return; // nothing to connect to yet; join() tries again
    const mine = ws;
    ws.onopen = () => {
      tries = 0; lastHeard = Date.now(); onStatus?.(true);
      const m = hello(); if (m) mine.send(JSON.stringify(m));
    };
    ws.onmessage = (e) => { lastHeard = Date.now(); const m = JSON.parse(e.data); if (m.t !== 'pong') onMessage(m); };
    ws.onclose = (e) => {
      if (mine !== ws) return;
      if (e.code === 4000) { dead = true; onStatus?.(false, 'replaced'); return; }
      onStatus?.(false);
      timer = setTimeout(open, Math.min(4000, 300 * 2 ** tries++));
    };
  };
  const send = (m) => { if (ws?.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; };
  setInterval(() => {
    if (ws?.readyState !== 1) return;
    if (Date.now() - lastHeard > 12000) { const old = ws; ws = null; old.close(); onStatus?.(false); open(); return; }
    send({ t: 'ping' });
  }, 4000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !dead && ws?.readyState !== 1 && ws?.readyState !== 0) open();
  });
  open();
  return {
    send,
    join: (m) => { if (!send(m) && ws?.readyState !== 0) { tries = 0; open(); } },
  };
}

/* ---------- drawings ---------- */
function drawStroke(ctx, s, upto = s.p.length) {
  const p = s.p;
  ctx.strokeStyle = ctx.fillStyle = s.c;
  ctx.lineWidth = s.w; ctx.lineCap = ctx.lineJoin = 'round';
  if (upto <= 2 || p.length === 2) {
    ctx.beginPath(); ctx.arc(p[0], p[1], s.w / 2, 0, 7); ctx.fill(); return;
  }
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  let i = 2;
  for (; i + 3 < upto; i += 2) ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
  ctx.lineTo(p[i], p[i + 1]); ctx.stroke();
}
function paintStrokes(ctx, strokes, count = Infinity) {
  for (const s of strokes || []) {
    if (count <= 0) break;
    drawStroke(ctx, s, Math.max(2, Math.floor(Math.min(s.p.length, count) / 2) * 2)); // whole points; count may be Infinity
    count -= s.p.length;
  }
}
function wipe(canvas, top = 0) {
  const ctx = canvas.getContext('2d'), k = canvas.width / 1000;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k, 0, 0, k, 0, -top * k);
  return ctx;
}
// Drawings are always 1000 units wide. `top` scrolls down to show just a strip.
export function paint(canvas, strokes, count, top) { paintStrokes(wipe(canvas, top), strokes, count); }

// Monsters are three 1000x700 parts stacked up.
export const PART_H = 700;
export function paintMonster(canvas, parts, lastCount = Infinity) {
  const ctx = wipe(canvas);
  parts.forEach((strokes, k) => {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, k * PART_H, 1000, PART_H); ctx.clip();
    ctx.translate(0, k * PART_H);
    paintStrokes(ctx, strokes, k === parts.length - 1 ? lastCount : Infinity);
    ctx.restore();
  });
}
// Re-draws a picture stroke by stroke, like watching over their shoulder.
function animate(canvas, strokes, ms, draw) {
  const total = (strokes || []).reduce((n, s) => n + s.p.length, 0);
  const t0 = performance.now();
  const tick = (t) => {
    if (!canvas.isConnected) return;
    const k = Math.min(1, Math.max(0, (t - t0) / ms));
    draw(k >= 1 ? Infinity : total * k);
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
export const replay = (canvas, strokes, ms = 2600) => animate(canvas, strokes, ms, (n) => paint(canvas, strokes, n));
export const replayMonster = (canvas, parts, ms = 1800) => animate(canvas, parts.at(-1), ms, (n) => paintMonster(canvas, parts, n));
export function drawPad(canvas, { strokes = [], onChange }) {
  const pad = { strokes: [...strokes], color: '#2b1650', width: 14 };
  let cur = null, pid = null;
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    const k = 1000 / canvas.clientWidth;
    return [Math.round((e.clientX - r.left - canvas.clientLeft) * k), Math.round((e.clientY - r.top - canvas.clientTop) * k)];
  };
  const redraw = () => paint(canvas, cur ? [...pad.strokes, cur] : pad.strokes);
  canvas.addEventListener('pointerdown', (e) => {
    if (pid !== null) return; // ignore palms and second fingers
    e.preventDefault(); pid = e.pointerId;
    try { canvas.setPointerCapture(pid); } catch { /* synthetic event */ }
    cur = { c: pad.color, w: pad.width, p: pos(e) }; redraw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid || !cur) return;
    const many = e.getCoalescedEvents?.() || [];
    for (const ev of many.length ? many : [e]) {
      const [x, y] = pos(ev), n = cur.p.length;
      if (Math.hypot(x - cur.p[n - 2], y - cur.p[n - 1]) > 5) cur.p.push(x, y);
    }
    redraw();
  });
  const end = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    if (cur) pad.strokes.push(cur);
    cur = null; redraw(); onChange?.(pad.strokes);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  pad.undo = () => { pad.strokes.pop(); redraw(); onChange?.(pad.strokes); };
  pad.clear = () => { pad.strokes = []; redraw(); onChange?.(pad.strokes); };
  pad.current = () => (cur ? [...pad.strokes, cur] : pad.strokes);
  redraw();
  return pad;
}
const strokesSvg = (strokes) => strokes.map((s) => {
  const p = s.p.length === 2 ? [...s.p, s.p[0] + 1, s.p[1]] : s.p;
  return `<polyline points="${p.join(' ')}" fill="none" stroke="${h(s.c)}" stroke-width="${Number(s.w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}).join('');

/* ---------- characters: whatever the player drew, plus arms and legs in their colour ---------- */
const O = 'stroke="#2b1650" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"';
export function critter(avatar, color, cls = '') {
  const col = COLORS[color] || COLORS[0];
  const arm = (side, d) => [['#2b1650', 18], [col, 9]].map(([c, w]) => `<path class="arm ${side}" d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`).join('');
  return `<svg class="critter ${cls}" viewBox="0 -4 140 160" aria-hidden="true"><ellipse cx="70" cy="149" rx="40" ry="6" fill="#2b1650" opacity=".18"/><g class="bob">
${arm('l', 'M22 94Q4 96 6 76')}${arm('r', 'M118 94q18 2 16-18')}
<g fill="${col}" ${O}><ellipse cx="50" cy="142" rx="15" ry="9"/><ellipse cx="90" cy="142" rx="15" ry="9"/><rect x="12" y="20" width="116" height="116" rx="26"/></g>
<g class="shade" fill="none" stroke-linecap="round"><path d="M22 58V42q0-13 13-13h52" stroke="#fff4d0" stroke-width="5" opacity=".75"/><path d="M122 62v48q0 20-20 20H42" stroke="#1c0a06" stroke-width="7" opacity=".28"/></g>
<rect x="21" y="29" width="98" height="98" rx="18" fill="#fff" stroke="#2b1650" stroke-width="3"/><svg x="22" y="30" width="96" height="96" viewBox="0 0 1000 1000">${strokesSvg(avatar?.face || [])}</svg></g></svg>`;
}
// Avatars go out with every update, so drop points too close together to notice.
export function slim(strokes, max = 5000) {
  for (let gap = 8; ; gap *= 1.5) {
    const out = strokes.map((s) => {
      const p = s.p.slice(0, 2);
      for (let i = 2; i < s.p.length; i += 2) {
        if (i === s.p.length - 2 || Math.hypot(s.p[i] - p.at(-2), s.p[i + 1] - p.at(-1)) >= gap) p.push(s.p[i], s.p[i + 1]);
      }
      return { ...s, p };
    });
    if (gap > 200 || out.reduce((n, s) => n + s.p.length, 0) <= max) return out;
  }
}

/* ---------- power-up and game art ---------- */
export const ICON = {
  bomb: `<svg viewBox="0 0 40 40"><path d="M25 13q3-9 10-6" fill="none" stroke="#a8683c" stroke-width="3"/><circle cx="35" cy="7" r="4" fill="#ff9d2e" stroke="#ff3b4e" stroke-width="2"/><circle cx="18" cy="23" r="13" fill="#4a3478" stroke="#2b1650" stroke-width="2.500"/><path d="M11 21q1-6 6-7" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`,
  freeze: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="#c8f1ff" stroke="#2b1650" stroke-width="2.500"/><path d="M20 8v24M9.600 14l20.800 12M30.400 14L9.600 26" stroke="#2b8fe0" stroke-width="3.500" stroke-linecap="round"/></svg>`,
  double: `<svg viewBox="0 0 40 40"><rect x="3" y="3" width="34" height="34" rx="9" fill="#8fd4ff" stroke="#2b1650" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><text x="20" y="28" text-anchor="middle" font-family="Baloo" font-weight="800" font-size="23" fill="#2b1650">x2</text></svg>`,
  shield: `<svg viewBox="0 0 40 40"><path d="M20 3l14 5v11c0 9-6 15-14 18C12 34 6 28 6 19V8z" fill="#5bd66b" stroke="#2b1650" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><path d="M13 19l5 6 9-11" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  thief: `<svg viewBox="0 0 40 40"><circle cx="20" cy="21" r="16" fill="#ffcfa3" stroke="#2b1650" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><path d="M4 17q16-7 32 0v8q-8 5-13-1h-6q-5 6-13 1z" fill="#2b1650"/><ellipse cx="13" cy="21" rx="4" ry="3" fill="#fff"/><ellipse cx="27" cy="21" rx="4" ry="3" fill="#fff"/><path d="M14 31q7 4 12-2" fill="none" stroke="#2b1650" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  telephone: `<svg viewBox="0 0 220 170"><g ${O}><rect x="16" y="24" width="112" height="96" rx="8" fill="#fff" transform="rotate(-7 72 72)"/><path d="M42 92q14-52 32-20t34-26" fill="none" stroke="#ff6f61" stroke-width="9"/><circle cx="50" cy="54" r="9" fill="#ffd02e"/><path d="M104 62h84a14 14 0 0 1 14 14v42a14 14 0 0 1-14 14h-30l-22 24 2-24h-34a14 14 0 0 1-14-14V76a14 14 0 0 1 14-14z" fill="#4fb3ff"/><path d="M134 82q12-14 24 0 6 12-10 18v5M148 117v1" fill="none" stroke="#fff" stroke-width="9"/></g></svg>`,
  franken: `<svg viewBox="0 0 220 170"><g ${O}><path d="M74 62l-34-30M146 62l34-30" stroke-width="14"/><path d="M82 118v36H64M138 118v36h18" fill="none" stroke-width="14"/><rect x="66" y="84" width="88" height="42" rx="10" fill="#4fb3ff"/><path d="M84 96l10 18M104 96l10 18M124 96l10 18" stroke="#fff"/><rect x="60" y="14" width="100" height="72" rx="14" fill="#5bd66b"/><path d="M58 34V16q0-8 10-8h84q10 0 10 8v18l-14-10-12 12-14-12-12 12-14-12-12 12-12-12z" fill="#4a3478"/><circle cx="90" cy="50" r="13" fill="#fff"/><circle cx="130" cy="50" r="9" fill="#fff"/><circle cx="92" cy="52" r="4"/><circle cx="129" cy="51" r="3"/><path d="M88 72q22 12 44-2M98 70v8M112 72v8" fill="none"/><path d="M52 62h10M158 62h10" stroke-width="12"/></g></svg>`,
  brawl: `<svg viewBox="0 0 220 170"><g font-family="Baloo" font-weight="800" font-size="46" text-anchor="middle" ${O}><g transform="rotate(-12 60 70)"><rect x="26" y="34" width="68" height="68" rx="12" fill="#ff6f61"/><text x="60" y="84" fill="#2b1650" stroke="none">W</text></g><g transform="rotate(7 114 90)"><rect x="80" y="56" width="68" height="68" rx="12" fill="#ffd02e"/><text x="114" y="106" fill="#2b1650" stroke="none">O</text></g><g transform="rotate(-5 166 66)"><rect x="134" y="28" width="68" height="68" rx="12" fill="#5bd66b"/><text x="168" y="78" fill="#2b1650" stroke="none">W</text></g><path d="M20 130l16-8M200 124l-18-10M112 14V30M52 16l8 12" stroke-width="8"/></g></svg>`,
};
export const GAMES = {
  telephone: { title: 'Doodle Telephone', min: 3, blurb: 'Telephone, but with drawings', steps: ['Write something to draw', 'The next person draws it', 'The next person guesses what it is', 'See what it turned into'] },
  franken: { title: 'Franken Family', min: 3, blurb: 'Draw monsters together', steps: ['Draw a head', 'Pass it on for the body, then the legs', 'Name the monster', 'Vote for the best one'] },
  brawl: { title: 'Word War', min: 1, blurb: 'Everyone plays at the same time', steps: ['Tap a square, then tap your letters', 'Connect to a word on the board', 'Every tile in your word becomes yours', 'Most points wins'] },
};
