import { connect, critter, h, $, COLORS, setColors, ICON, GAMES, tile, paint, replay, paintMonster, replayMonster } from './shared.js';
import { setScene, yawn, THEMES } from './scenes.js';
import * as snd from './sound.js';
import { POWERS } from './engine/letters.js';
import { tvSocket } from './transport.js';
import { toString as qrSvg } from './vendor/qrcode.js';

const screen = $('#screen'), floatEl = $('#float');
let askTheme = new URLSearchParams(location.search).get('theme'); // tv.html?theme=yawn starts in that theme. Cleared before sending, as the reply can arrive inside send()
let S = null, join = null, key = '', endAt = 0, startAt = 0, gallery = null, trouble = '', muted = false, lastTick = 0, spoken = '';
const mem = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v); } catch { return null; } };

const net = connect({
  makeSocket: tvSocket,
  hello: () => ({ t: 'host', code: mem('code'), key: mem('key'), origin: location.origin }),
  onMessage(m) {
    if (m.t === 'hosting') { mem('code', m.code); mem('key', m.key); }
    if (m.t === 'join') {
      join = m; makeQr();
    }
    if (m.t === 'trouble') { trouble = m.text; if (S) render(); }
    if (m.t === 'state') { S = m; render(); if (askTheme) { const theme = askTheme; askTheme = null; net.send({ t: 'settings', theme }); } }
    if (m.t === 'gallery') { gallery = m; key = ''; render(); }
    if (m.t === 'fx') effect(m);
  },
});
// The link carries the theme so phones look right before they've joined.
function makeQr() {
  const m = join, url = m.url + (odd() ? `${m.url.includes('?') ? '&' : '?'}theme=yawn` : '');
  qrSvg(url, { type: 'svg', margin: 1, color: { dark: odd() ? '#1c0a06' : '#2b1650', light: '#ffffff' } }).then((svg) => { m.qr = svg; if (S) { key = ''; render(); } });
}
const who = (id) => S.players.find((p) => p.id === id) || { name: 'Someone', color: 0, avatar: {} };
const face = (id, cls) => { const p = who(id); return critter(p.avatar, p.color, cls); };
const col = (id) => COLORS[who(id).color];
const TICK = '<i class="tick"><svg viewBox="0 0 40 40"><path d="M10 21l7 8 13-17" fill="none" stroke="#2b1650" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg></i>';
const CROWN = '<svg class="crown" viewBox="0 0 60 40"><path d="M6 36L3 9l15 11L30 3l12 17L57 9l-3 27z" fill="#ffd02e" stroke="#2b1650" stroke-width="4" stroke-linejoin="round"/></svg>';

const odd = () => S?.settings.theme === 'yawn';

/* In The Big Yawn, whatever is on screen gets dragged towards the mouth as it breathes in. */
let drawn = [], drawnFor = '', lastB = 0, breaths = 0;
function onBreath(b, t) {
  const calm = !S || ['lobby', 'intro'].includes(S.phase) || S.game?.stage === 'done';
  const mark = `${key}|${S?.players.length}`;
  if (drawnFor !== mark) {
    drawnFor = mark;
    drawn = [...screen.querySelectorAll('.logo span, .joinbox, .card, .hintbar, .pal, .step, .award, .place, .hero, .play h1, .clock:not(.small)')].map((el) => {
      const r = el.getBoundingClientRect(), s = innerWidth / 1920;
      const dx = innerWidth / 2 - (r.left + r.width / 2), dy = innerHeight * 0.8 - (r.top + r.height / 2), far = Math.hypot(dx, dy) / s;
      return { el, dx: dx / s, dy: dy / s, k: (el.matches('.joinbox, .step') ? 0.045 : 0.11) * Math.exp(-far / 1400), lag: far / 5200 };
    });
  }
  for (const q of drawn) {
    const k = b * q.k;
    q.el.style.translate = `${(q.dx * k).toFixed(1)}px ${(q.dy * k).toFixed(1)}px`;
    q.el.style.rotate = `${(Math.sign(q.dx) * k * 60).toFixed(2)}deg`;
    q.el.style.scale = `${(1 - Math.abs(k) * 0.5).toFixed(3)} ${(1 + k * 0.9).toFixed(3)}`;
  }
  if (calm && lastB < 0.04 && b >= 0.04 && b - lastB < 0.1) snd.sfx('inhale');
  if (calm && lastB > 0 && b <= 0 && ++breaths % 2) snd.sfx('raspberry');
  lastB = b;
}

function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  $('#stage').style.transform = `scale(${s}) translate(-50%,-50%)`;
}
addEventListener('resize', () => { fit(); drawnFor = ''; }); fit();

/* Adds and removes characters without restarting everyone else's animation. */
function crowd(el, ids, extra = () => '') {
  const middle = ids[Math.ceil(ids.length / 2) - 1];
  const have = new Map([...el.children].map((n) => [n.dataset.id, n]));
  for (const id of ids) {
    const p = who(id), sig = `${p.name}|${p.color}|${JSON.stringify(p.avatar)}`;
    let n = have.get(id);
    have.delete(id);
    if (!n || n.dataset.sig !== sig) {
      const d = document.createElement('div');
      d.dataset.id = id; d.dataset.sig = sig;
      d.innerHTML = `${TICK}${face(id)}<span class="tag">${h(p.name)}</span>`;
      if (n) n.replaceWith(d); else el.append(d);
      n = d;
    }
    n.className = `pal ${p.on === false ? 'off' : ''} ${id === middle ? 'edge' : ''} ${extra(id)}`;
    const isVip = S.vip === id, c = $('.crown', n);
    if (isVip && !c) n.insertAdjacentHTML('afterbegin', CROWN);
    if (!isVip) c?.remove();
  }
  have.forEach((n) => n.remove());
}

const SCREENS = {
  lobby: {
    build() {
      screen.innerHTML = `<div class="logo">${[...(odd() ? 'MAYHEM' : 'MERRY MAYHEM')].map((c, i) => (c === ' ' ? '<i class="gap"></i>' : `<span class="big display" style="animation-delay:${i * 0.09}s">${c}</span>`)).join('')}</div>
<div class="joinbox panel"><div class="qr">${join?.qr || ''}</div><div><h2>Scan to join!</h2><p>or go to<br><b>${h(join?.base || '')}</b></p><div class="code display">${h(S.code)}</div></div></div>
<div class="cards">${Object.entries(GAMES).map(([k, g]) => `<button class="card" data-pick="${k}">${ICON[k]}<h3>${g.title}</h3><p>${g.blurb}</p></button>`).join('')}</div>
<div class="hintbar panel"></div><div class="crowd"></div>`;
      screen.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => net.send({ t: 'pick', game: b.dataset.pick }); });
      $('.crowd', screen).onclick = (e) => {
        const id = e.target.closest('.pal')?.dataset.id;
        if (id && confirm(`Remove ${who(id).name} from the game?`)) net.send({ t: 'remove', id });
      };
    },
    update() {
      const on = S.players.filter((p) => p.on).length;
      $('.hintbar').textContent = trouble || (!on ? 'Scan the code to join' : on < 3 ? `${3 - on} more to play all the games` : `${who(S.vip).name} is picking a game`);
      screen.querySelectorAll('[data-pick]').forEach((b) => { b.disabled = on < GAMES[b.dataset.pick].min; });
      crowd($('.crowd'), S.players.map((p) => p.id));
    },
  },
  intro: {
    build() {
      const g = GAMES[S.pick];
      screen.innerHTML = `<div class="center"><div class="hero">${ICON[S.pick]}</div><h1 class="big">${g.title}</h1><div class="steps">${g.steps.map((s, i) => `<div class="step panel" style="animation-delay:${0.4 + i * 0.7}s"><b>${i + 1}</b>${s}</div>`).join('')}</div>${S.pick === 'brawl' ? `<div class="legend panel">${Object.entries(POWERS).map(([k, p]) => `<span>${ICON[k]}${p.does}</span>`).join('')}</div>` : ''}<div class="hintbar panel" style="position:static;transform:none"></div></div>`;
      g.steps.forEach((_, i) => setTimeout(() => S.phase === 'intro' && snd.sfx('pop'), 400 + i * 700));
    },
    update() { $('.hintbar').textContent = `${who(S.vip).name} will start when everyone's ready`; },
  },
  play: {
    build() {
      const g = S.game;
      const t = { write: 'Write something silly!', draw: 'Draw it!', guess: 'What is THAT?!', name: 'Name that monster!', part: `Draw ${['a head', 'a body', 'some legs'][g.step]}` }[g.type];
      screen.innerHTML = `<div class="center"><h1 class="big">${t}</h1><div class="clock"><span></span></div><div class="hintbar panel" style="position:static;transform:none">Round ${g.step + 1} of ${g.steps}</div></div><div class="crowd"></div>`;
      snd.sfx('go');
    },
    update() { crowd($('.crowd'), S.game.order, (id) => (S.game.done.includes(id) ? 'done' : '')); },
  },
  reveal: {
    build() { screen.innerHTML = `<div class="head"><span class="panel"></span></div><div class="pages"></div>`; },
    update() {
      const g = S.game, pages = $('.pages');
      const owner = h(who(g.owner).name);
      $('.head span').innerHTML = `<b>${owner}</b>'s story, ${g.book + 1} of ${g.books}`;
      const mark = `${g.book}:${g.page}`;
      if (pages.dataset.mark === mark) return;
      pages.dataset.mark = mark;
      if (g.page < 0) {
        pages.innerHTML = `<div class="center cover">${face(g.owner, 'dance')}<h1 class="big">${owner}'s story</h1></div>`;
        snd.sfx('go');
        return;
      }
      if (g.page >= g.total) { this.recap(pages, g); return; }
      if (g.page === 0 || pages.querySelector('.cover, .recap')) pages.innerHTML = '';
      // Rebuilds what's missing, so a refreshed TV picks up mid-story.
      g.pages.forEach((p, i) => {
        if (pages.querySelector(`[data-i="${i}"]`)) return;
        const n = document.createElement('div');
        n.dataset.i = i;
        n.className = `page fresh ${p.type}`;
        const by = `<div class="by">${face(p.author)}<span class="tag">${h(who(p.author).name)} ${p.type === 'draw' ? 'drew this' : i ? 'guessed' : 'wrote'}</span></div>`;
        n.innerHTML = p.type === 'draw' ? `<div class="paper"><canvas width="900" height="900"></canvas></div>${by}` : `<div class="paper bubble ${p.text.length > 45 ? 'long' : ''}">${h(p.text)}</div>${by}`;
        pages.append(n);
        if (p.type === 'draw') { if (i === g.page) setTimeout(() => replay($('canvas', n), p.strokes), 500); else paint($('canvas', n), p.strokes); }
        n.getBoundingClientRect();
      });
      [...pages.children].forEach((n) => {
        const i = Number(n.dataset.i), p = g.pages[i];
        n.className = `page ${p.type} ${g.page === 0 ? 'solo' : ''} ${i === g.page ? 'now' : i === g.page - 1 ? 'prev' : 'gone'}`;
      });
      snd.sfx('whoosh');
      const cur = g.pages[g.page];
      if (cur.type === 'text' && spoken !== mark) { spoken = mark; setTimeout(() => snd.say(cur.text), 600); }
    },
    recap(el, g) {
      const first = g.pages[0], last = g.pages.at(-1);
      el.innerHTML = `<div class="recap"><h1 class="big">And that's how...</h1><div class="versus"><div class="panel"><small>Started as</small>${h(first.text)}</div><svg class="arrow" viewBox="0 0 110 80"><path d="M6 28h56V6l42 34-42 34V52H6z" fill="#ffd02e" stroke="#2b1650" stroke-width="6" stroke-linejoin="round"/></svg><div class="panel"><small>Ended as</small>${h(last.text)}</div></div><div class="strip">${g.pages.map((p, i) => `<div class="mini" style="animation-delay:${i * 0.12}s"><div class="paper ${p.type === 'draw' ? 'art' : ''}">${p.type === 'draw' ? `<canvas width="456" height="456" data-i="${i}"></canvas>` : h(p.text)}</div>${h(who(p.author).name)}</div>`).join('')}</div></div>`;
      el.querySelectorAll('canvas').forEach((c) => paint(c, g.pages[c.dataset.i].strokes));
      confetti(70); snd.sfx('fanfare');
    },
  },
  freveal: {
    build() { screen.innerHTML = '<div class="head"><span class="panel"></span></div><div class="lab"></div>'; },
    update() {
      const g = S.game, lab = $('.lab'), mark = `${g.book}:${g.page}`;
      $('.head span').textContent = `Monster ${g.book + 1} of ${g.books}`;
      if (lab.dataset.mark === mark) return;
      lab.dataset.mark = mark;
      if (lab.dataset.book !== String(g.book)) {
        lab.dataset.book = g.book;
        lab.innerHTML = `<div class="slab"><canvas width="860" height="1806"></canvas>${[0, 1, 2].map((k) => `<div class="shut">${k ? '' : ICON.franken}<b>?</b></div>`).join('')}</div>${[0, 1, 2].map((k) => `<div class="maker m${k}">${face(g.authors[k])}<span class="tag">${h(who(g.authors[k]).name)} drew ${['the head', 'the body', 'the legs'][k]}</span></div>`).join('')}<div class="plate"></div>`;
      }
      const cv = $('canvas', lab), shown = Math.min(g.page, 2);
      lab.querySelectorAll('.shut').forEach((n, k) => n.classList.toggle('open', k <= shown));
      lab.querySelectorAll('.maker').forEach((n, k) => n.classList.toggle('on', k <= shown));
      if (g.page < 0) { snd.sfx('go'); return; }
      if (g.page < 3) { snd.sfx('whoosh'); setTimeout(() => cv.isConnected && replayMonster(cv, g.parts), 350); return; }
      paintMonster(cv, g.parts);
      lab.classList.add('alive');
      $('.plate').innerHTML = `<small>It's alive!</small><h1 class="big">${h(g.title)}</h1><div class="by">${face(g.driver, 'dance')}<span class="tag">named by ${h(who(g.driver).name)}</span></div>`;
      temp('flash', '', 900); snd.sfx('thunder'); yawn.kick('flicker');
      if (spoken !== `f${mark}`) { spoken = `f${mark}`; setTimeout(() => snd.say(`It's alive! ${g.title}!`), 900); }
    },
  },
  fvote: {
    build() {
      if (!ownGallery()) return;
      screen.innerHTML = `<div class="votetop"><h1 class="big">Vote for the best one</h1><div class="clock small"><span></span></div></div>${lineup()}<div class="crowd"></div>`;
      fillLineup(); snd.sfx('go');
    },
    update() { const c = $('.crowd'); if (c) crowd(c, S.game.order, (id) => (S.game.done.includes(id) ? 'done' : '')); },
  },
  fdone: {
    build() {
      if (!ownGallery()) return;
      const v = S.game.votes, top = Math.max(...v), win = v.map((x, i) => i).filter((i) => top && v[i] === top);
      const title = !win.length ? 'What a family!' : win.length > 1 ? "It's a tie!" : `${h(gallery.monsters[win[0]].name)} wins!`;
      screen.innerHTML = `<div class="votetop"><h1 class="big">${title}</h1></div>${lineup(v, win)}<div class="hintbar panel portrait">${win.length === 1 ? `Made by ${gallery.monsters[win[0]].authors.slice(0, 3).map((id) => h(who(id).name)).join(', ')}` : 'All the monsters'}</div>`;
      fillLineup(); confetti(180); snd.sfx('fanfare');
    },
    update() {},
  },
  teledone: {
    build() {
      const a = S.game.awards, top = a.totals[0];
      const cards = [];
      if (a.drawing) cards.push(`<div class="award panel"><h3>Best masterpiece</h3><canvas width="660" height="660"></canvas><span>by <b>${h(who(a.drawing.author).name)}</b></span></div>`);
      if (top?.likes) cards.push(`<div class="award panel" style="background:var(--b);animation-delay:.3s"><h3>Star of the show</h3>${face(top.id, 'dance')}<b style="font-size:54px">${h(who(top.id).name)}</b><span>${top.likes} reaction${top.likes === 1 ? '' : 's'}</span></div>`);
      if (a.text) cards.push(`<div class="award panel" style="animation-delay:.6s"><h3>Funniest words</h3><q>${h(a.text.text)}</q><span>by <b>${h(who(a.text.author).name)}</b></span></div>`);
      screen.innerHTML = `<div class="center"><h1 class="big">What a masterpiece!</h1><div class="awards">${cards.join('') || `<div class="award panel"><h3>Thanks for playing</h3>${face(S.game.order[0], 'dance')}</div>`}</div></div>`;
      if (a.drawing) paint($('.award canvas'), a.drawing.strokes);
      confetti(160); snd.sfx('fanfare');
    },
    update() {},
  },
  brawl: {
    build() {
      const n = S.game.size;
      screen.innerHTML = `<div class="arena" style="--n:${n};grid-template:repeat(${n},1fr)/repeat(${n},1fr)">${'<div class="cell"></div>'.repeat(n * n)}</div><div class="side"><div class="time panel"></div><div class="board"></div><div class="feed panel"></div></div>`;
      this.cells = [...$('.arena').children];
      this.sig = [];
      if (S.game.startsIn > 1500) shout('Get ready!');
    },
    update() {
      const g = S.game, locks = new Set(g.locks);
      this.cells.forEach((c, i) => {
        const l = g.letters[i], o = g.owners[i], pw = g.power[i];
        const sig = l + o + (pw || '') + locks.has(i);
        if (this.sig[i] === sig) return;
        this.sig[i] = sig;
        c.classList.toggle('tilex', l !== '.');
        c.classList.toggle('lock', locks.has(i));
        c.style.setProperty('--col', o >= 0 ? col(g.order[o]) : '#fff');
        if (l !== '.') c.innerHTML = tile(l); else c.innerHTML = pw ? ICON[pw] : '';
      });
      const b = $('.board'), step = Math.min(98, 700 / g.scores.length);
      g.scores.forEach((s, i) => {
        let n = b.querySelector(`[data-id="${s.id}"]`);
        if (!n) {
          n = document.createElement('div'); n.className = 'rank'; n.dataset.id = s.id; n.style.background = col(s.id);
          n.innerHTML = `${face(s.id)}<span>${h(who(s.id).name)}</span><b></b>`; b.append(n);
        }
        n.style.height = `${step - 14}px`;
        n.style.transform = `translateY(${i * step}px)`; $('b', n).textContent = s.score;
      });
      $('.feed').innerHTML = g.log.slice(0, 3).map((l) => `<div>${h(who(l.who).name)}: ${h(l.word)} +${l.gain}${l.stole ? ` (stole ${l.stole})` : ''}</div>`).join('') || '<div>Tap a square on your phone,</div><div>then tap letters to spell a word</div>';
    },
  },
  brawldone: {
    build() {
      const s = S.game.scores, by = (f) => [...s].sort((a, b) => f(b) - f(a))[0];
      const order = [s[1], s[0], s[2]].filter(Boolean);
      const thief = by((x) => x.steals), long = by((x) => x.longest.length), busy = by((x) => x.words);
      screen.innerHTML = `<div class="center"><h1 class="big">${h(who(s[0].id).name)} wins!</h1><div class="row"><div class="podium">${order.map((x) => { const r = s.indexOf(x); return `<div class="place" style="animation-delay:${[1.2, 0.7, 0.2][r]}s">${r ? '' : CROWN.replace('class="crown"', 'width="110"')}${face(x.id, r ? '' : 'dance')}<div class="block" style="background:${col(x.id)};height:${[420, 310, 230][r]}px">${x.score}<small>${h(who(x.id).name)}</small></div></div>`; }).join('')}</div><div class="sidebits">${long.longest ? `<div class="panel">Longest word<b>${h(long.longest)}, ${h(who(long.id).name)}</b></div>` : ''}${thief.steals ? `<div class="panel">Biggest thief<b>${h(who(thief.id).name)}, ${thief.steals} tiles</b></div>` : ''}${busy.words ? `<div class="panel">Busiest brain<b>${h(who(busy.id).name)}, ${busy.words} words</b></div>` : ''}${s.length > 3 ? `<div class="panel">${s.slice(3).map((x, i) => `${i + 4}. ${h(who(x.id).name)} ${x.score}`).join('<br>')}</div>` : ''}</div></div></div>`;
      confetti(200); snd.sfx('fanfare');
    },
    update() {},
  },
};

// Asks for the finished monsters if this screen doesn't have them yet.
function ownGallery() {
  if (gallery?.id === S.game.id) return true;
  screen.innerHTML = ''; net.send({ t: 'gallery' });
  return false;
}
const lineup = (votes, win = []) => `<div class="lineup" style="--k:${gallery.monsters.length}">${gallery.monsters.map((m, i) => `<div class="mon ${win.includes(i) ? 'win' : ''}" style="animation-delay:${i * 0.1}s">${win.includes(i) ? CROWN : ''}<canvas width="440" height="924" style="animation-delay:${-i * 0.23}s"></canvas><b>${h(m.name)}</b>${votes ? `<i>${votes[i]} vote${votes[i] === 1 ? '' : 's'}</i>` : ''}</div>`).join('')}</div>`;
const fillLineup = () => screen.querySelectorAll('.mon canvas').forEach((c, i) => paintMonster(c, gallery.monsters[i].parts));

function currentScreen() {
  if (S.phase !== 'game') return S.phase;
  const g = S.game;
  if (g.name === 'brawl') return g.stage === 'done' ? 'brawldone' : 'brawl';
  if (g.name === 'franken') return { play: 'play', reveal: 'freveal', vote: 'fvote', done: 'fdone' }[g.stage];
  return { play: 'play', reveal: 'reveal', done: 'teledone' }[g.stage];
}
function render() {
  if (document.body.dataset.theme !== S.settings.theme) { setColors(S.settings.theme); drawn = []; drawnFor = ''; setScene($('#scene'), S.settings.theme, onBreath); if (join) makeQr(); }
  const g = S.game, name = currentScreen();
  endAt = g?.remaining ? Date.now() + g.remaining : 0;
  startAt = g?.startsIn ? Date.now() + g.startsIn : 0;
  const k = `${name}|${S.phase === 'intro' ? S.pick : ''}|${g?.step ?? ''}|${g?.size ?? ''}|${S.settings.theme}`;
  if (k !== key) {
    key = k; lastTick = 0;
    screen.className = name === 'intro' && S.pick === 'brawl' ? 'intro brawlintro' : name;
    SCREENS[name].build();
    tools();
  }
  SCREENS[name].update();
  yawn.mood({ hurry: endAt ? undefined : false, playing: S.phase === 'game' && g.stage !== 'done' });
  if (odd()) snd.music({ lobby: 'wonk', intro: 'creep', play: g?.name === 'franken' ? 'king' : 'creep', fvote: 'king', fdone: 'wonk', brawl: 'creep', brawldone: 'wonk', teledone: 'wonk' }[name] || null);
  else snd.music({ lobby: 'jingle', intro: 'halls', play: S.game?.name === 'franken' ? 'king' : 'halls', fvote: 'king', fdone: 'jingle', brawl: 'halls', brawldone: 'jingle', teledone: 'jingle' }[name] || null);
}

setInterval(() => {
  if (!S?.game || !endAt) return;
  const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  const wait = Math.ceil((startAt - Date.now()) / 1000);
  const changed = left !== lastTick;
  lastTick = left;
  const c = $('.clock');
  if (c) {
    $('span', c).textContent = left;
    c.style.setProperty('--t', Math.max(0, (endAt - Date.now()) / S.game.duration));
    c.classList.toggle('hurry', left <= 10);
  }
  const t = $('.time');
  if (t) {
    if (wait > 0) { if (changed && wait <= 3) { shout(wait); snd.sfx('tick'); } t.textContent = 'Ready?'; return; }
    if (startAt) { startAt = 0; shout('WAR!'); snd.sfx('go'); }
    t.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    t.classList.toggle('hurry', left <= 20);
    if (changed && left === 60) shout('One minute!');
  }
  if (changed && left <= 10 && left > 0) snd.sfx('tick');
  if (changed) yawn.mood({ hurry: left <= (t ? 20 : 10), playing: true });
}, 100);

function temp(cls, html, ms, style = '') {
  const n = document.createElement('div');
  n.className = cls; n.innerHTML = html; n.style.cssText = style;
  floatEl.append(n); setTimeout(() => n.remove(), ms);
  return n;
}
function shout(text) { temp('shout big', h(text), 1900); }
function confetti(n) {
  yawn.kick('gulp');
  for (let i = 0; i < n; i++) temp('conf', '', 6000, `left:${Math.random() * 100}%;background:${COLORS[i % 9]};--dx:${(Math.random() - 0.5) * 500}px;animation-duration:${2.2 + Math.random() * 3}s;animation-delay:${Math.random() * 0.6}s`);
}
const PLOW = `<svg viewBox="0 0 260 170"><g stroke="#2b1650" stroke-width="6" stroke-linejoin="round"><path d="M92 20h70v60H92z" fill="#a5e6ff"/><path d="M20 66h160v62H20z" fill="#ffb01f"/><path d="M198 40q44 50 40 96h-56q26-40 16-96z" fill="#ff3b4e"/><circle cx="58" cy="132" r="28" fill="#4a3478"/><circle cx="144" cy="132" r="28" fill="#4a3478"/><circle cx="58" cy="132" r="10" fill="#fff"/><circle cx="144" cy="132" r="10" fill="#fff"/><rect x="112" y="4" width="26" height="16" rx="6" fill="#ff3b4e"/></g></svg>`;

const GOBBLE = `<svg viewBox="0 0 300 230"><g stroke="#1c0a06" stroke-width="6" stroke-linejoin="round"><ellipse cx="150" cy="116" rx="112" ry="76" fill="#3a0808"/><g class="jaw low"><path d="M66 130h168l-6 28H72z" fill="#f0dfb0"/><path d="M96 130v28M124 130v28M152 130v28M180 130v28M206 130v28"/><path d="M14 118q22 26 60 26h152q38 0 60-26-16 96-136 98Q32 214 14 118z" fill="#b32a1c"/><path d="M60 178q80 34 150 6" fill="none" stroke="#f08a6c" stroke-width="10" stroke-linecap="round"/></g><g class="jaw"><path d="M66 104h168l-8-32H74z" fill="#f0dfb0"/><path d="M96 104V72M124 104V72M152 104V72M180 104V72M206 104V72"/><path d="M14 116Q36 30 118 26q22 0 32 16 10-16 32-16 82 4 104 90-24-26-60-26H74q-36 0-60 26z" fill="#b32a1c"/><path d="M148 26Q96-4 60 22 34 36 14 14q2 44 56 42 50-2 78-30zM152 26q52-30 88-4 26 14 46-8-2 44-56 42-50-2-78-30z" fill="#2a140b"/></g></g></svg>`;

function effect(m) {
  if (m.kind === 'joined') { snd.sfx(odd() ? 'gulp' : 'boing'); yawn.kick('gulp'); }
  if (m.kind === 'react') yawn.kick('look');
  if (m.kind === 'poke') {
    const c = screen.querySelector(`[data-id="${m.who}"] .critter`);
    if (c) { c.classList.remove('jump'); c.getBoundingClientRect(); c.classList.add('jump'); setTimeout(() => c.classList.remove('jump'), 700); snd.sfx('boing'); }
  }
  if (m.kind === 'react') { temp('reactfly', `${h(m.emoji)}<small>${h(who(m.from).name)}</small>`, 2800, `left:${5 + Math.random() * 85}%`); snd.sfx('pop'); }
  const arena = $('.arena');
  if (!arena) return;
  const n = S.game.size, cell = 1040 / n;
  if (m.kind === 'word') {
    // Fires just before the new state lands, so animate once it has.
    setTimeout(() => {
      const cells = SCREENS.brawl.cells;
      m.cells.forEach((i, j) => setTimeout(() => { const c = cells[i]; c.classList.remove('zap'); c.getBoundingClientRect(); c.classList.add('zap'); }, j * 40));
    }, 30);
    const mid = m.placed[Math.floor(m.placed.length / 2)];
    temp('plus', `${h(m.word)} +${m.gain}${m.powers.length ? `<small>${m.powers.map((p) => `${POWERS[p.kind].name}!`).join(' ')}</small>` : ''}`, m.powers.length ? 2600 : 1700, `animation-duration:${m.powers.length ? 2.6 : 1.7}s;left:${Math.max(240, 30 + ((mid % n) + 0.5) * cell)}px;top:${Math.max(210, 20 + Math.floor(mid / n) * cell)}px;color:${col(m.who)}`);
    const kinds = m.powers.map((p) => p.kind);
    if (kinds.includes('bomb')) { snd.sfx('boom'); yawn.kick('flicker'); arena.classList.add('shake'); setTimeout(() => arena.classList.remove('shake'), 800); }
    else if (kinds.includes('double') || kinds.includes('shield')) snd.sfx('go');
    else snd.sfx(m.picked || Object.keys(m.victims).length ? 'steal' : 'ding');
    if (m.frozen) {
      snd.sfx('freeze');
      const r = document.querySelector(`.rank[data-id="${m.frozen}"]`);
      r?.classList.add('iced'); setTimeout(() => r?.classList.remove('iced'), 7000);
    }
  }
  if (m.kind === 'plow' && odd()) {
    snd.sfx('gulp'); setTimeout(() => snd.sfx('raspberry'), 1500); shout('Big gulp!'); yawn.kick('gulp');
    temp('gobble', GOBBLE, 2600, `top:${20 + (m.top + m.rows / 2) * cell - 170}px`);
  } else if (m.kind === 'plow') {
    snd.sfx('plow'); shout('Snowplow!');
    temp('plow', PLOW, 2400, `top:${20 + (m.top + m.rows / 2) * cell - 130}px`);
  }
}

function tools() {
  const t = $('#tools');
  t.innerHTML = `${S.phase === 'lobby' ? Object.entries(THEMES).map(([k, v]) => `<button data-theme="${k}" aria-pressed="${S.settings.theme === k}">${v}</button>`).join('') : `${['play', 'vote'].includes(S.game?.stage) ? '<button data-a="skip">Skip</button>' : ''}<button data-a="lobby">Back to lobby</button>`}<button data-a="mute">${muted ? 'Sound on' : 'Mute'}</button><button data-a="full">Full screen</button>`;
}
$('#tools').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.theme) { net.send({ t: 'settings', theme: b.dataset.theme }); $('#tools').querySelectorAll('[data-theme]').forEach((x) => x.setAttribute('aria-pressed', x === b)); }
  if (b.dataset.a === 'skip') net.send({ t: 'skip' });
  if (b.dataset.a === 'lobby' && confirm('End this game and go back to the lobby?')) net.send({ t: 'lobby' });
  if (b.dataset.a === 'mute') { muted = !muted; snd.setMuted(muted); tools(); }
  if (b.dataset.a === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); }
  b.blur();
};
addEventListener('keydown', (e) => {
  if (e.key === ' ' && S?.game?.stage === 'reveal' && document.activeElement === document.body) net.send({ t: 'next', at: `${S.game.book}:${S.game.page}` });
});
let idle; const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 3500); };
addEventListener('mousemove', wake); wake();
$('#begin').onclick = () => {
  snd.unlock(); snd.setMuted(muted); snd.music(null); $('#gate').remove(); if (S) render(); snd.sfx('fanfare');
  navigator.wakeLock?.request('screen').catch(() => {});
};
