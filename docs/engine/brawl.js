// Word Brawl: everyone plays crossword words on one shared board at once.
// Every tile in a word you make turns your colour, including other people's.
// The word list is loaded by whoever runs the engine (Node or the TV's browser).
export const DICT = new Set();
export function loadWords(text) { for (const w of text.split('\n')) if (w) DICT.add(w.trim()); }

const WEIGHTS = { A: 9, B: 2, C: 3, D: 4, E: 12, F: 2, G: 3, H: 3, I: 8, J: 1, K: 2, L: 4, M: 3, N: 6, O: 8, P: 3, R: 6, S: 6, T: 7, U: 4, V: 1, W: 2, X: 1, Y: 2, Z: 1 };
const BAG = Object.entries(WEIGHTS).flatMap(([l, n]) => Array(n).fill(l)); // no Q: it only causes tears
const isVowel = (l) => 'AEIOU'.includes(l);
const RACK = 7;
const SEEDS = ['JOLLY', 'MERRY', 'SANTA', 'TINSEL', 'CAROL', 'SNOW', 'GIFT', 'ELVES', 'COOKIE', 'SLEIGH', 'TURKEY', 'STAR'];
const COUNTDOWN = 4000;
const FREEZE = 7000;
const SWAP_COOLDOWN = 6000;
const PLOW_ROWS = 5;
const PLOW_AT = 0.36; // crosswords get cramped well before the board is full
const rnd = (n) => Math.floor(Math.random() * n);

export const boardSize = (players) => (players <= 3 ? 15 : players <= 5 ? 17 : 19);

export class Brawl {
  static min = 1;

  constructor(room) {
    this.room = room;
    this.order = [];
    this.stats = new Map();
    this.tileId = 0;
    const players = room.activePlayers();
    this.size = boardSize(players.length);
    this.board = Array(this.size * this.size).fill(null); // {l, o: playerId|null}
    this.power = new Map(); // index -> star | bomb | freeze
    players.forEach((p) => this.addPlayer(p));
    this.seed();
    this.scatterPower(Math.round(this.size * 1.1));
    this.stage = 'play';
    this.startsAt = Date.now() + COUNTDOWN;
    this.duration = Math.min(15, Math.max(1, room.settings.minutes || 5)) * 60000;
    this.deadline = this.startsAt + this.duration;
    this.timer = setTimeout(() => this.finish(), this.deadline - Date.now());
    this.log = [];
  }

  addPlayer(p) {
    if (this.stats.has(p.id)) return;
    this.order.push(p.id);
    const s = { rack: [], bonus: 0, banked: 0, words: 0, steals: 0, longest: '', frozenUntil: 0, swapAt: 0 };
    this.stats.set(p.id, s);
    this.refill(s);
  }

  refill(s) {
    while (s.rack.length < RACK) {
      const vowels = s.rack.filter((t) => isVowel(t.l)).length;
      const left = RACK - s.rack.length;
      let l;
      do l = BAG[rnd(BAG.length)];
      while ((vowels >= 4 && isVowel(l)) || (left <= 2 - vowels && !isVowel(l)) || s.rack.filter((t) => t.l === l).length >= 2);
      s.rack.push({ id: ++this.tileId, l });
    }
  }

  at(x, y) {
    return x < 0 || y < 0 || x >= this.size || y >= this.size ? null : this.board[y * this.size + x];
  }

  seed() {
    // Spread neutral words out so nobody has to queue for the middle.
    const n = this.size;
    const rows = n >= 17 ? [2, Math.floor(n / 2), n - 3] : [3, n - 4];
    const words = [...SEEDS].sort(() => Math.random() - 0.5);
    rows.forEach((y, i) => {
      const w = words[i];
      const lanes = [Math.floor((n - w.length) / 2), 2, n - w.length - 2];
      this.putNeutral(w, lanes[i % 3], y);
    });
  }

  putNeutral(word, x, y) {
    [...word].forEach((l, i) => {
      this.board[y * this.size + x + i] = { l, o: null };
      this.power.delete(y * this.size + x + i);
    });
  }

  scatterPower(count) {
    const kinds = ['star', 'star', 'star', 'bomb', 'bomb', 'freeze'];
    for (let tries = 0; count > 0 && tries < 500; tries++) {
      const i = rnd(this.board.length);
      if (this.board[i] || this.power.has(i)) continue;
      this.power.set(i, kinds[rnd(kinds.length)]);
      count--;
    }
  }

  // Pure check, shared by the live preview and the real play.
  evaluate(pid, cells) {
    const s = this.stats.get(pid);
    const bad = (reason) => ({ ok: false, reason });
    if (!s || !Array.isArray(cells) || !cells.length || cells.length > RACK) return bad('Place some letters');
    const placed = new Map();
    const used = new Set();
    for (const c of cells) {
      const tile = s.rack.find((t) => t.id === c?.id);
      if (!tile || used.has(tile.id)) return bad('Those letters have gone');
      if (![c.x, c.y].every((n) => Number.isInteger(n) && n >= 0 && n < this.size)) return bad('Off the board');
      const i = c.y * this.size + c.x;
      if (this.board[i] || placed.has(i)) return bad('Someone beat you to that spot!');
      used.add(tile.id);
      placed.set(i, tile.l);
    }
    const letter = (x, y) =>
      x < 0 || y < 0 || x >= this.size || y >= this.size ? null
        : placed.get(y * this.size + x) || this.board[y * this.size + x]?.l || null;
    const run = (x, y, dx, dy) => {
      while (letter(x - dx, y - dy)) { x -= dx; y -= dy; }
      const idx = [];
      let word = '';
      for (; letter(x, y); x += dx, y += dy) { word += letter(x, y); idx.push(y * this.size + x); }
      return { word, idx };
    };
    const { x: x0, y: y0 } = cells[0];
    const flat = cells.every((c) => c.y === y0);
    if (!flat && !cells.every((c) => c.x === x0)) return bad('Keep it in one line');
    const main = flat ? run(x0, y0, 1, 0) : run(x0, y0, 0, 1);
    if (![...placed.keys()].every((i) => main.idx.includes(i))) return bad('No gaps allowed');
    const words = [main, ...cells.map((c) => (flat ? run(c.x, c.y, 0, 1) : run(c.x, c.y, 1, 0)))]
      .filter((r) => r.word.length > 1);
    const touched = new Set(words.flatMap((w) => w.idx));
    if (![...touched].some((i) => this.board[i])) return bad('Join onto a word on the board');
    const wrong = words.find((w) => !DICT.has(w.word.toLowerCase()));
    if (wrong) return bad(`${wrong.word} isn't a word`);

    // Bombs also grab every tile next to them.
    const powers = [...placed.keys()].filter((i) => this.power.has(i)).map((i) => ({ i, kind: this.power.get(i) }));
    for (const { i, kind } of powers) {
      if (kind !== 'bomb') continue;
      const bx = i % this.size, by = Math.floor(i / this.size);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (this.at(bx + dx, by + dy)) touched.add((by + dy) * this.size + bx + dx);
    }
    const longest = words.reduce((a, w) => (w.word.length > a.length ? w.word : a), '');
    const bonus = Math.max(0, longest.length - 4) * 2 + (placed.size === RACK ? 10 : 0)
      + powers.filter((p) => p.kind === 'star').length * 5;
    const fresh = [...touched].filter((i) => this.board[i]?.o !== pid);
    const stolen = fresh.filter((i) => this.board[i]?.o);
    return { ok: true, words: words.map((w) => w.word), longest, gain: fresh.length + bonus, bonus, placed, touched: [...touched], stolen, powers };
  }

  message(player, m) {
    if (!player || this.stage !== 'play') return;
    const s = this.stats.get(player.id);
    const now = Date.now();
    if (!s) return;
    if (m.t === 'check') {
      const r = this.evaluate(player.id, m.cells);
      player.send({ t: 'check', seq: m.seq, ok: r.ok, reason: r.reason, gain: r.gain, words: r.words });
      return;
    }
    if (now < this.startsAt) {
      if (m.t === 'play') player.send({ t: 'played', ok: false, reason: 'Wait for the word BRAWL!' });
      return;
    }
    if (now < s.frozenUntil) return;
    if (m.t === 'swap' && now >= s.swapAt) {
      s.rack = [];
      s.swapAt = now + SWAP_COOLDOWN;
      this.refill(s);
      this.room.sendTo(player);
    }
    if (m.t === 'play') this.play(player, s, m.cells);
  }

  play(player, s, cells) {
    const r = this.evaluate(player.id, cells);
    if (!r.ok) {
      player.send({ t: 'played', ok: false, reason: r.reason });
      return;
    }
    const victims = {};
    for (const i of r.stolen) victims[this.board[i].o] = (victims[this.board[i].o] || 0) + 1;
    for (const [i, l] of r.placed) { this.board[i] = { l, o: player.id }; this.power.delete(i); }
    for (const i of r.touched) this.board[i].o = player.id;
    const used = new Set(cells.map((c) => c.id));
    s.rack = s.rack.filter((t) => !used.has(t.id));
    this.refill(s);
    s.bonus += r.bonus;
    s.words++;
    s.steals += r.stolen.length;
    if (r.longest.length > s.longest.length) s.longest = r.longest;

    let frozen = null;
    if (r.powers.some((p) => p.kind === 'freeze')) {
      frozen = this.scores().find((x) => x.id !== player.id)?.id || null; // best-placed rival
      if (frozen) this.stats.get(frozen).frozenUntil = Date.now() + FREEZE;
    }
    player.send({ t: 'played', ok: true, gain: r.gain, word: r.longest });
    this.log = [{ who: player.id, word: r.longest, gain: r.gain, stole: r.stolen.length }, ...this.log].slice(0, 5);
    this.room.fx({
      kind: 'word', who: player.id, word: r.longest, gain: r.gain, cells: r.touched,
      placed: [...r.placed.keys()], powers: r.powers, victims, frozen,
    });
    this.maybePlow();
    this.room.broadcast();
  }

  // When it gets crowded a snowplow clears the busiest rows. Owned tiles are
  // banked as points first, so nobody loses anything.
  maybePlow() {
    const n = this.size;
    if (this.board.filter(Boolean).length < PLOW_AT * n * n) return;
    let best = 0, top = 0;
    for (let y = 0; y + PLOW_ROWS <= n; y++) {
      const c = this.board.slice(y * n, (y + PLOW_ROWS) * n).filter(Boolean).length;
      if (c > best) { best = c; top = y; }
    }
    for (let i = top * n; i < (top + PLOW_ROWS) * n; i++) {
      const o = this.board[i]?.o;
      if (o) this.stats.get(o).banked++;
      this.board[i] = null;
    }
    const w = SEEDS[rnd(SEEDS.length)];
    this.putNeutral(w, Math.floor((n - w.length) / 2), top + Math.floor(PLOW_ROWS / 2));
    this.scatterPower(4);
    this.room.fx({ kind: 'plow', top, rows: PLOW_ROWS });
  }

  scores() {
    const land = {};
    for (const c of this.board) if (c?.o) land[c.o] = (land[c.o] || 0) + 1;
    return this.order.map((id) => {
      const s = this.stats.get(id);
      return { id, score: (land[id] || 0) + s.bonus + s.banked, land: land[id] || 0, words: s.words, steals: s.steals, longest: s.longest };
    }).sort((a, b) => b.score - a.score);
  }

  finish() {
    clearTimeout(this.timer);
    this.stage = 'done';
    this.room.broadcast();
  }

  skip() { if (this.stage === 'play') this.finish(); }

  view(player) {
    const now = Date.now();
    const v = {
      name: 'brawl', stage: this.stage, size: this.size, order: this.order,
      letters: this.board.map((c) => c?.l || '.').join(''),
      owners: this.board.map((c) => (c?.o ? this.order.indexOf(c.o) : -1)),
      power: Object.fromEntries(this.power),
      scores: this.scores(), duration: this.duration,
      startsIn: Math.max(0, this.startsAt - now),
      remaining: this.stage === 'play' ? Math.max(0, this.deadline - now) : 0,
      frozen: this.order.filter((id) => this.stats.get(id).frozenUntil > now),
      log: this.log,
    };
    const s = player && this.stats.get(player.id);
    if (s) {
      v.rack = s.rack;
      v.frozenFor = Math.max(0, s.frozenUntil - now);
      v.swapFor = Math.max(0, s.swapAt - now);
    }
    return v;
  }

  destroy() { clearTimeout(this.timer); }
}
