import { connect, critter, h, $, COLORS, CRITTERS, GAMES, ICON, store, drawPad, paint, paintMonster, PART_H } from './shared.js';
import { phoneSocket, hasServer } from './transport.js';

const app = $('#app');
const urlCode = (new URLSearchParams(location.search).get('c') || '').toUpperCase();
const saved = store.get('seat') || {};
let seat = !urlCode || saved.code === urlCode ? saved : {};
let S = null, me = null, key = '', endAt = 0, joining = null, error = '', avatar = store.get('avatar') || { kind: Math.floor(Math.random() * 12), face: null };
let gallery = null, voted = null;
let ui = {}; // state of the screen that's showing

const net = connect({
  makeSocket: phoneSocket,
  hello: () => joining || (seat.token ? { t: 'join', code: seat.code, token: seat.token, name: seat.name, avatar } : null),
  onStatus(on, why) {
    if (why === 'replaced') { $('#offmsg').textContent = 'This player is open in another tab.'; $('#offline h2').textContent = 'Moved!'; }
    $('#offline').hidden = on || !(seat.token || why);
  },
  onMessage(m) {
    if (m.t === 'you') { me = m.id; seat = { code: m.code, token: m.token, name: joining?.name || seat.name }; joining = null; store.set('seat', seat); }
    if (m.t === 'error' || m.t === 'kicked') {
      const quiet = !joining && m.error;
      joining = null; seat = {}; store.set('seat', seat); S = null; key = '';
      error = quiet ? '' : m.error === 'offline' ? "Can't get online. Check your connection and try again." : m.error === 'noroom' ? "Can't find that party. Check the code on the TV." : m.error === 'needname' ? 'Pop your name in first' : m.error || 'You were removed. Join again?';
      showJoin();
    }
    if (m.t === 'state') { S = m; render(); }
    if (m.t === 'gallery') { gallery = m; key = ''; render(); }
    if (m.t === 'dice' && ui.text) { ui.text.value = m.text; ui.text.dispatchEvent(new Event('input')); }
    if (m.t === 'check') ui.onCheck?.(m);
    if (m.t === 'played') ui.onPlayed?.(m);
    if (m.t === 'fx' && m.kind === 'robbed') { toast(`${who(m.by).name} stole ${m.count} tile${m.count > 1 ? 's' : ''}!`); buzz([40, 40, 40]); }
    if (m.t === 'fx' && m.kind === 'plow') toast('Snowplow! Your points are safe.');
  },
});
const buzz = (p) => navigator.vibrate?.(p);
const who = (id) => S.players.find((p) => p.id === id) || { name: 'Someone', color: 0, avatar: {} };
const isVip = () => S.vip === me;
let toastT;
function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }
const PAINTS = ['#2b1650', '#ff3b4e', '#ff9d2e', '#ffd02e', '#35b85a', '#2f8fff', '#8f5bf0', '#ff7fc4', '#8a5230', '#ffcfa3', '#9aa6b8', '#c4122f', '#a8e05f', '#8fdcff', '#15756e', '#ffffff'];

/* ---------- joining ---------- */
function showJoin() {
  const name = $('#name')?.value ?? store.get('name') ?? '', code = $('#code')?.value ?? urlCode;
  app.className = ''; ui = {};
  app.innerHTML = `<h1>Merry Mayhem</h1>${error ? `<div class="err">${h(error)}</div>` : ''}
<input id="name" maxlength="12" placeholder="Your name" aria-label="Your name" autocomplete="off" value="${h(name)}">
${urlCode ? `<input id="code" type="hidden" value="${h(code)}">` : `<input id="code" maxlength="4" placeholder="Code on the TV" aria-label="Party code" autocomplete="off" autocapitalize="characters" value="${h(code)}">`}
<h2>Who are you?</h2><div class="picker">${CRITTERS.map((n, i) => `<button data-k="${i}" aria-label="${n}" aria-pressed="${avatar.kind === i}">${critter({ kind: i }, i % 10)}</button>`).join('')}</div>
<button class="btn" id="doodle" style="width:100%">${avatar.face ? 'Change my drawn face' : 'Draw my own face'}</button>${avatar.face ? '<button class="btn" id="noface" style="width:100%">Use the normal face</button>' : ''}<button class="btn go" id="join">Join the party!</button>${urlCode ? '' : `<a class="tvlink" href="${hasServer ? 'tv' : 'tv.html'}">Is this the big screen? Start a party here</a>`}`;
  const keep = () => { store.set('avatar', avatar); showJoin(); };
  app.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { avatar.kind = Number(b.dataset.k); store.set('avatar', avatar); app.querySelectorAll('[data-k]').forEach((x) => x.setAttribute('aria-pressed', x === b)); }; });
  $('#doodle').onclick = () => { const n = $('#name').value, c = $('#code').value; store.set('name', n); faceEditor(() => { store.set('avatar', avatar); showJoin(); if (!urlCode) $('#code').value = c; }); };
  if ($('#noface')) $('#noface').onclick = () => { avatar.face = null; keep(); };
  $('#join').onclick = () => {
    const n = $('#name').value.trim();
    if (!n) { error = 'Pop your name in first'; showJoin(); $('#name').focus(); return; }
    store.set('name', n); error = '';
    joining = { t: 'join', code: $('#code').value.trim().toUpperCase(), name: n, avatar };
    $('#join').disabled = true; $('#join').textContent = 'Joining...';
    net.join(joining);
  };
}
function faceEditor(done) {
  app.innerHTML = `<h1>Draw your face!</h1><canvas class="sketch pad" width="800" height="800"></canvas>${paintKit()}<button class="btn go" id="ok">That's me!</button>`;
  const pad = drawPad($('canvas'), { strokes: avatar.face || [] });
  pad.width = 34; wireKit(pad, 34);
  $('#ok').onclick = () => { avatar.face = pad.strokes.length ? pad.strokes : null; done(); };
}
const SIZES = [14, 34, 90];
const paintKit = () => `<div class="paints">${PAINTS.map((c) => `<button style="background:${c}" data-c="${c}" aria-label="Colour ${c}"></button>`).join('')}</div><div class="kit">${SIZES.map((w, i) => `<button class="btn" data-w="${w}" aria-label="Brush ${i + 1}"><i style="width:${8 + i * 9}px;height:${8 + i * 9}px"></i></button>`).join('')}<button class="btn" data-undo>Undo</button><button class="btn" data-clear>Clear</button></div>`;
function wireKit(pad, w = 14) {
  pad.width = w;
  const sync = () => {
    app.querySelectorAll('[data-c]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.c === pad.color));
    app.querySelectorAll('[data-w]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.w) === pad.width));
  };
  app.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { pad.color = b.dataset.c; sync(); }; });
  app.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => { pad.width = Number(b.dataset.w); sync(); }; });
  $('[data-undo]').onclick = pad.undo; $('[data-clear]').onclick = pad.clear; sync();
}

/* ---------- screens ---------- */
function revealPad(title, text, label) {
  const g = S.game;
  app.innerHTML = `<div class="grow"><h1>${title}</h1><div class="box">${text}</div></div><div class="reacts">${['😂', '❤️', '🤯', '👏', '💩'].map((e) => `<button>${e}</button>`).join('')}</div>${label ? `<button class="btn go" id="next" style="min-height:110px">${label}</button>` : ''}`;
  app.querySelectorAll('.reacts button').forEach((b) => { b.onclick = () => { net.send({ t: 'react', emoji: b.textContent }); buzz(15); }; });
  if (label) $('#next').onclick = () => net.send({ t: 'next', at: `${g.book}:${g.page}` });
}
const myFace = (cls = '') => { const p = who(me); return critter(p.avatar, p.color, cls); };
const poke = () => { const b = $('.me'); if (b) b.onclick = () => { net.send({ t: 'poke' }); buzz(20); const c = $('.critter', b); c.classList.remove('jump'); c.getBoundingClientRect(); c.classList.add('jump'); }; };
const waiting = (title, text) => { app.innerHTML = `<div class="grow"><button class="me" aria-label="Jump">${myFace()}</button><div class="box"><h2>${title}</h2><p>${text}</p></div></div>`; poke(); };
const bar = '<div class="bar"><div class="track"><i></i></div><b></b></div>';

const SCREENS = {
  lobby() {
    const on = S.players.filter((p) => p.on).length;
    const seg = (label, k, opts) => `<div class="seg"><span>${label}</span>${opts.map(([v, t]) => `<button class="btn" data-set="${k}" data-v="${v}" aria-pressed="${String(S.settings[k]) === String(v)}">${t}</button>`).join('')}</div>`;
    app.innerHTML = `<div class="grow"><button class="me" aria-label="Jump" ${isVip() ? 'style="width:130px"' : ''}>${myFace()}</button><h1>${h(who(me).name)}, you're in!</h1>${isVip() ? '' : `<div class="box"><p>Tap your character to jump on the TV.<br>${h(who(S.vip).name)} is picking the game.</p></div>`}</div>
${isVip() ? `<h2>You're in charge! Pick a game</h2>${Object.entries(GAMES).map(([k, g]) => `<button class="game" data-pick="${k}" ${on < g.min ? 'disabled' : ''}>${ICON[k]}<div><h3>${g.title}</h3><p>${on < g.min ? `Needs ${g.min} players` : g.blurb}</p></div></button>`).join('')}<div class="box" style="display:grid;gap:8px">${seg('Drawing timer', 'speed', [['chill', 'Chill'], ['normal', 'Normal'], ['speedy', 'Fast']])}${seg('Word Brawl', 'minutes', [[3, '3 min'], [5, '5 min'], [8, '8 min']])}</div>` : ''}`;
    poke();
    app.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => net.send({ t: 'pick', game: b.dataset.pick }); });
    app.querySelectorAll('[data-set]').forEach((b) => { b.onclick = () => net.send({ t: 'settings', [b.dataset.set]: b.dataset.set === 'minutes' ? Number(b.dataset.v) : b.dataset.v }); });
  },
  intro() {
    if (!isVip()) { waiting(GAMES[S.pick].title, 'Look at the TV to see how to play.'); return; }
    app.innerHTML = `<div class="grow"><div style="width:200px">${ICON[S.pick]}</div><h1>${GAMES[S.pick].title}</h1><div class="box">Is everyone ready?</div></div><button class="btn go" id="go">Let's go!</button><button class="btn" id="back">Pick something else</button>`;
    $('#go').onclick = () => net.send({ t: 'go' }); $('#back').onclick = () => net.send({ t: 'lobby' });
  },
  watch() { waiting('Watch the TV!', "You'll be in the next game."); },
  sent() {
    app.innerHTML = `${bar}<div class="grow"><button class="me" aria-label="Jump">${myFace('dance')}</button><div class="box"><h2>Sent!</h2><p>Waiting for the slowpokes.</p></div></div><button class="btn" id="edit">Wait, let me fix it</button>`;
    poke(); $('#edit').onclick = () => net.send({ t: 'unsubmit', step: S.game.step });
  },
  write() {
    const g = S.game, guess = g.type === 'guess';
    app.innerHTML = `${bar}${guess ? '<h1>What is this?!</h1><canvas class="sketch" width="800" height="800"></canvas>' : '<h1>Write something silly to draw</h1>'}<textarea rows="${guess ? 2 : 3}" maxlength="90" enterkeyhint="done" aria-label="${guess ? 'Your guess' : 'Your prompt'}" placeholder="${guess ? 'I think it is...' : 'Grandpa breakdancing'}"></textarea>${guess ? '' : '<button class="btn" id="dice" style="width:100%">Give me an idea</button>'}<button class="btn go" id="send">Send it!</button>`;
    app.classList.toggle('guess', guess);
    if (guess) paint($('canvas'), g.prev?.strokes);
    ui.text = $('textarea'); ui.text.value = g.draft || '';
    const b = $('#send'), sync = () => { b.disabled = !ui.text.value.trim(); };
    let t; ui.text.oninput = () => { sync(); clearTimeout(t); t = setTimeout(() => { if (ui.step === S.game?.step) net.send({ t: 'draft', step: ui.step, value: ui.text?.value ?? '' }); }, 500); };
    ui.text.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!b.disabled) b.click(); } };
    const step = g.step; ui.step = step;
    ui.submit = () => { clearTimeout(t); net.send({ t: 'submit', step, value: ui.text.value }); };
    b.onclick = ui.submit; sync();
    if ($('#dice')) $('#dice').onclick = () => net.send({ t: 'dice' });
  },
  draw() {
    const g = S.game, step = g.step;
    app.innerHTML = `${bar}<div class="box prompt">${h(g.prev?.text)}</div><canvas class="sketch pad" width="1000" height="1000"></canvas>${paintKit()}<button class="btn go" id="send">Done!</button>`;
    const pad = drawPad($('canvas'), { strokes: g.draft || [], onChange: (s) => net.send({ t: 'draft', step, value: s }) });
    wireKit(pad);
    ui.submit = () => net.send({ t: 'submit', step, value: pad.current() });
    $('#send').onclick = ui.submit;
  },
  part() {
    const g = S.game, step = g.step;
    const tip = ['Run the neck off the bottom edge', 'Join on at the top, run the waist off the bottom', 'Join on at the top and add feet!'][step];
    app.innerHTML = `${bar}<div class="box prompt">Draw ${['a HEAD', 'a BODY with arms', 'some LEGS'][step]}<small>${tip}</small></div><div class="bench">${step ? '<canvas class="sliver" width="1000" height="90"></canvas>' : ''}<canvas class="pad" width="1000" height="${PART_H}"></canvas>${step < 2 ? `<div class="join ${step ? 'wide' : ''}"></div>` : ''}</div>${paintKit()}<button class="btn go" id="send">Done!</button>`;
    if (step) paint($('.sliver'), g.above, Infinity, PART_H - 90);
    const pad = drawPad($('.pad'), { strokes: g.draft || [], onChange: (s) => net.send({ t: 'draft', step, value: s }) });
    wireKit(pad, 34);
    ui.submit = () => net.send({ t: 'submit', step, value: pad.current() });
    $('#send').onclick = ui.submit;
  },
  name() {
    const g = S.game, step = g.step;
    app.innerHTML = `${bar}<h1>You found a monster!</h1><canvas class="monster" width="600" height="1260"></canvas><input maxlength="28" enterkeyhint="done" autocomplete="off" aria-label="Monster's name" placeholder="Give it a name"><div class="row"><button class="btn" id="dice">Idea</button><button class="btn go" id="send" style="flex:2">Name it!</button></div>`;
    paintMonster($('canvas'), g.parts);
    ui.text = $('input'); ui.text.value = g.draft || '';
    const b = $('#send'), sync = () => { b.disabled = !ui.text.value.trim(); };
    let t; ui.text.oninput = () => { sync(); clearTimeout(t); t = setTimeout(() => net.send({ t: 'draft', step, value: ui.text?.value ?? '' }), 500); };
    ui.text.onkeydown = (e) => { if (e.key === 'Enter' && !b.disabled) b.click(); };
    ui.submit = () => { clearTimeout(t); net.send({ t: 'submit', step, value: ui.text.value }); };
    b.onclick = ui.submit; sync(); $('#dice').onclick = () => net.send({ t: 'dice' });
  },
  freveal() {
    const g = S.game, named = g.driver === me, part = g.authors.slice(0, 3).indexOf(me);
    const label = ['Show the head', 'Show the body', 'Show the legs', "It's alive!", 'Next monster'][g.page + 1];
    revealPad(named ? 'You named this one!' : 'Who made THIS?', named ? 'Tap to bring it to life.' : part >= 0 ? `You drew the ${['head', 'body', 'legs'][part]}. Act natural.` : 'Look at the TV and react!', named || isVip() ? label : null);
  },
  fvote() {
    const g = S.game;
    if (gallery?.id !== g.id) { waiting('One moment...', 'Rounding up the monsters.'); net.send({ t: 'gallery' }); return; }
    voted = g.vote;
    app.innerHTML = `${bar}<h1>Pick your favourite</h1><div class="ballot">${gallery.monsters.map((m, i) => `<button data-b="${i}"><canvas width="300" height="630"></canvas><span>${h(m.name)}</span></button>`).join('')}</div>`;
    const mark = () => app.querySelectorAll('[data-b]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.b) === voted));
    app.querySelectorAll('[data-b]').forEach((b, i) => { paintMonster($('canvas', b), gallery.monsters[i].parts); b.onclick = () => { voted = i; mark(); buzz(20); net.send({ t: 'vote', book: i }); toast('Voted! You can still change it.'); }; });
    mark();
  },
  reveal() {
    const g = S.game, mine = g.owner === me, drives = mine || isVip();
    const label = g.page < 0 ? 'Open the story' : g.page >= g.total ? 'Next story' : g.page === g.total - 1 ? 'The big finish' : 'Next page';
    revealPad(mine ? 'This is YOUR story!' : `${h(who(g.owner).name)}'s story`, g.author === me ? 'You made this one. Own it.' : drives ? 'Read it out loud, then tap.' : 'Look at the TV and react!', drives ? label : null);
  },
  done() {
    const g = S.game; let extra = g.name === 'franken' ? 'Look at the TV for the family portrait!' : 'Look at the TV for the awards!';
    if (g.name === 'brawl') { const i = g.scores.findIndex((s) => s.id === me); if (i >= 0) extra = i ? `You came number ${i + 1} with ${g.scores[i].score} point${g.scores[i].score === 1 ? '' : 's'}.` : `You WON with ${g.scores[0].score} points!`; }
    app.innerHTML = `<div class="grow"><button class="me" aria-label="Jump">${myFace('dance')}</button><div class="box"><h2>That's a wrap!</h2><p>${extra}</p></div></div>${isVip() ? '<button class="btn go" id="again">Play again</button><button class="btn" id="lob" style="width:100%">Pick another game</button>' : `<p>${h(who(S.vip).name)} picks what's next</p>`}`;
    poke();
    if (isVip()) { $('#again').onclick = () => net.send({ t: 'again' }); $('#lob').onclick = () => net.send({ t: 'lobby' }); }
  },
  brawl() { buildBrawl(); },
};

/* ---------- word brawl controller ---------- */
function buildBrawl() {
  const n = S.game.size;
  const mine = COLORS[who(me).color];
  app.style.setProperty('--mine', mine);
  app.innerHTML = `<div class="top"><span class="mine" id="score"></span><span id="time"></span><button class="btn" id="zoom" style="min-height:38px;padding:0 14px;font-size:16px;box-shadow:none;border-width:3px">Zoom</button></div>
<div class="view"><div class="grid" style="--n:${n}">${'<div class="sq"></div>'.repeat(n * n)}</div></div><div class="verdict" role="status"></div><div class="rack"></div>
<div class="acts"><button class="btn" id="mix">Shuffle</button><button class="btn" id="swap">Swap all</button><button class="btn" id="undo">Undo</button><button class="btn go" id="play" disabled>Play!</button></div><div class="ice" hidden>${ICON.freeze}<h1>You're frozen!</h1><p>Glare at the person who did it.</p></div>`;
  const view = $('.view'), grid = $('.grid'), sq = [...grid.children], verdict = $('.verdict');
  let pend = [], cur = null, down = false, order = [], zoomed = false, seq = 0, last = null, sending = false;
  const at = (i) => S.game.letters[i] !== '.';
  const busy = (i) => at(i) || pend.some((p) => p.i === i);
  const next = (i, d = down) => (d ? (i + n < n * n ? i + n : null) : i % n < n - 1 ? i + 1 : null);
  const free = (i) => { while (i !== null && busy(i)) i = next(i); return i; };
  const fitCell = () => Math.max(12, Math.floor((Math.min(view.clientWidth, Math.max(view.clientHeight, view.clientWidth * 0.8)) - 4 - n) / n));
  const zoom = (on, i) => {
    zoomed = on;
    grid.style.setProperty('--cell', `${on ? Math.max(40, fitCell()) : fitCell()}px`);
    $('#zoom').textContent = on ? 'See all' : 'Zoom in';
    if (on && i != null) { const s = sq[i]; view.scrollTo(s.offsetLeft - grid.offsetLeft - view.clientWidth / 2 + 20, s.offsetTop - grid.offsetTop - view.clientHeight / 2 + 20); }
  };
  const cells = () => pend.map((p) => ({ id: p.id, x: p.i % n, y: Math.floor(p.i / n) }));
  const check = () => {
    last = null; seq++;
    if (pend.length) net.send({ t: 'check', seq, cells: cells() });
    paintAll();
  };
  const sig = [];
  function paintAll() {
    const g = S.game;
    sq.forEach((el, i) => {
      const p = pend.find((x) => x.i === i), l = g.letters[i], o = g.owners[i], pw = g.power[i], isCur = cur === i && !p;
      const k = [p?.l, l, o, pw, isCur && down, isCur, p && last?.ok].join();
      if (sig[i] === k) return;
      sig[i] = k;
      el.className = `sq ${l !== '.' ? 't' : ''} ${o >= 0 && g.order[o] === me ? 'mine' : ''} ${p ? 'pend' : ''} ${isCur ? 'cur' : ''} ${isCur && down ? 'down' : ''}`;
      el.style.setProperty('--col', o >= 0 ? COLORS[who(g.order[o]).color] : '#fff');
      el.style.setProperty('--ok', p && last?.ok ? '#1f9e46' : '#7a5cff');
      if (p) el.textContent = p.l; else if (l !== '.') el.textContent = l; else el.innerHTML = pw ? ICON[pw] : '';
    });
    const rack = g.rack || [];
    order = [...order.filter((id) => rack.some((t) => t.id === id)), ...rack.filter((t) => !order.includes(t.id)).map((t) => t.id)];
    $('.rack').innerHTML = order.map((id) => `<button data-id="${id}" class="${pend.some((p) => p.id === id) ? 'used' : ''}">${rack.find((t) => t.id === id).l}</button>`).join('');
    $('#play').disabled = !last?.ok || sending; $('#play').textContent = last?.ok ? `Play +${last.gain}` : 'Play!';
    $('#undo').disabled = !pend.length;
    verdict.textContent = last ? (last.ok ? last.words.join(', ') : last.reason) : pend.length ? '...' : cur === null ? 'Tap a square to start' : 'Tap letters. Tap the square again to turn.';
    const i = g.scores.findIndex((s) => s.id === me);
    $('#score').textContent = i < 0 ? '' : `#${i + 1}  ·  ${g.scores[i].score} pts`;
  }
  grid.onclick = (e) => {
    const i = sq.indexOf(e.target.closest('.sq')); if (i < 0) return;
    const p = pend.findIndex((x) => x.i === i);
    if (p >= 0) { pend.splice(p, 1); cur = i; check(); return; }
    if (at(i)) { // tapping a word jumps to the gap after it; again flips direction
      if (ui.lastWord === i) down = !down;
      ui.lastWord = i; cur = free(i);
    } else { if (cur === i) down = !down; cur = i; ui.lastWord = null; }
    paintAll(); if (!zoomed) zoom(true, i);
  };
  $('.rack').onclick = (e) => {
    const id = Number(e.target.closest('button')?.dataset.id); if (!id) return;
    const p = pend.findIndex((x) => x.id === id);
    if (p >= 0) { cur = pend[p].i; pend.splice(p, 1); check(); return; }
    if (cur === null) { toast('Tap a square on the board first'); return; }
    const i = free(cur); if (i === null) { toast('No room there'); return; }
    pend.push({ id, i, l: S.game.rack.find((t) => t.id === id).l });
    cur = free(i); buzz(10); check();
  };
  $('#undo').onclick = () => { const p = pend.pop(); if (p) { cur = p.i; check(); } };
  $('#mix').onclick = () => { order.sort(() => Math.random() - 0.5); paintAll(); };
  $('#swap').onclick = () => { pend = []; check(); net.send({ t: 'swap' }); };
  $('#zoom').onclick = () => zoom(!zoomed, cur ?? Math.floor(n * n / 2));
  $('#play').onclick = () => { if (last?.ok && net.send({ t: 'play', cells: cells() })) { sending = true; paintAll(); setTimeout(() => { sending = false; }, 1500); } };
  ui.onCheck = (m) => { if (m.seq === seq && pend.length) { last = m; paintAll(); } };
  ui.onPlayed = (m) => {
    sending = false;
    if (m.ok) { pend = []; last = null; cur = null; toast(`${m.word}! +${m.gain}`); buzz(60); } else { toast(m.reason); buzz([60, 40, 60]); check(); }
    paintAll();
  };
  ui.update = () => {
    const g = S.game, before = pend.length;
    // Squares can be taken, or the rack swapped, while you're still thinking.
    pend = pend.filter((p) => !at(p.i) && g.rack?.some((t) => t.id === p.id));
    if (cur !== null && at(cur)) cur = free(cur);
    if (before !== pend.length && !sending) toast('Someone beat you to that spot!');
    const sw = $('#swap'); clearTimeout(ui.sw); sw.disabled = g.swapFor > 0; if (g.swapFor) ui.sw = setTimeout(() => { sw.disabled = false; }, g.swapFor);
    const ice = $('.ice'); clearTimeout(ui.ice); ice.hidden = !g.frozenFor; if (g.frozenFor) ui.ice = setTimeout(() => { ice.hidden = true; }, g.frozenFor);
    if (pend.length) check(); else { last = null; paintAll(); }
  };
  zoom(false); ui.onresize = () => zoom(zoomed, cur);
}
addEventListener('resize', () => ui.onresize?.());

/* ---------- routing ---------- */
function render() {
  if (!me) return;
  document.body.dataset.theme = S.settings.theme;
  const g = S.game; let name = S.phase, k = '';
  if (S.phase === 'game') {
    if (g.stage === 'done') name = 'done';
    else if (g.name === 'brawl') name = g.rack ? 'brawl' : 'watch';
    else if (g.stage === 'vote') name = g.order.includes(me) ? 'fvote' : 'watch';
    else if (g.stage === 'reveal') { name = g.name === 'franken' ? 'freveal' : 'reveal'; k = `${g.book}:${g.page}`; }
    else if (!g.order.includes(me)) name = 'watch';
    else { name = g.submitted ? 'sent' : { draw: 'draw', part: 'part', name: 'name' }[g.type] || 'write'; k = g.step; }
  }
  if (name === 'lobby') k = JSON.stringify([S.settings, S.players.map((p) => [p.on, p.name]), who(me).avatar]);
  k = [name, k, isVip(), S.pick].join('|');
  endAt = g?.remaining ? Date.now() + g.remaining : 0;
  if (k !== key) { key = k; ui = {}; app.className = name; app.scrollTop = 0; $('#toast').classList.remove('on'); SCREENS[name](); }
  ui.update?.();
}
setInterval(() => {
  if (!S?.game || !endAt) return;
  const ms = Math.max(0, endAt - Date.now()), s = Math.ceil(ms / 1000), b = $('.bar'), t = $('#time');
  if (b) { $('i', b).style.transform = `scaleX(${ms / S.game.duration})`; $('b', b).textContent = s; b.classList.toggle('late', s <= 10); }
  if (t) t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  if (!ms && ui.submit) { const f = ui.submit; ui.submit = null; f(); } // time's up: send what we've got
}, 200);
$('#leave').onclick = () => { store.set('seat', {}); location.reload(); };
// Keeps the phone awake while playing (browsers only allow this on https).
const stayAwake = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };
document.addEventListener('visibilitychange', stayAwake); document.addEventListener('pointerdown', stayAwake, { once: true });
if (!seat.token) showJoin(); else app.innerHTML = '<div class="grow"><h1>Finding the party...</h1></div>';
