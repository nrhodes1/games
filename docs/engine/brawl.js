// Word War: everyone plays crossword words on one shared board at once.
// Every tile in a word you make turns your colour, including other people's,
// and is worth its letter value for as long as it stays yours.
import { VALUES, POWERS, PICKPOCKET } from './letters.js';
// The word list is loaded by whoever runs the engine (Node or the TV's browser).
export const DICT = new Set();
export function loadWords(text) { for (const w of text.split('\n')) if (w) DICT.add(w.trim()); }

const WEIGHTS = { A: 9, B: 2, C: 3, D: 4, E: 12, F: 2, G: 3, H: 3, I: 8, J: 1, K: 2, L: 4, M: 3, N: 6, O: 8, P: 3, R: 6, S: 6, T: 7, U: 4, V: 1, W: 2, X: 1, Y: 2, Z: 1 };
const BAG = Object.entries(WEIGHTS).flatMap(([l, n]) => Array(n).fill(l)); // no Q: it only causes tears
const isVowel = (l) => 'AEIOU'.includes(l);
const RACK = 7;
const SEEDS = ['JOLLY', 'MERRY', 'SANTA', 'TINSEL', 'CAROL', 'SNOW', 'GIFT', 'ELVES', 'COOKIE', 'SLEIGH', 'TURKEY', 'STAR'];
const ODD_SEEDS = ['WHALE', 'SNORE', 'DREAM', 'PILLOW', 'CACTUS', 'CLOCK', 'MOON', 'TOOTH', 'NOSE', 'TEAPOT', 'WOBBLE', 'BURP'];
const COUNTDOWN = 4000;
const FREEZE = 7000;
const SWAP_COOLDOWN = 6000;
const PLOW_ROWS = 5;
const PLOW_AT = 0.36; // crosswords get cramped well before the board is full
const POWER_BAG = Object.entries(POWERS).flatMap(([k, p]) => Array(p.weight).fill(k));
const rnd = (n) => Math.floor(Math.random() * n);

export const boardSize = (players) => (players <= 3 ? 17 : players <= 5 ? 19 : 21);

export class Brawl {
  static min = 1;

  constructor(room) {
    this.room = room;
    this.seeds = room.xmas ? SEEDS : ODD_SEEDS;
    this.order = [];
    this.stats = new Map();
    this.tileId = 0;
    const players = room.activePlayers();
    this.size = boardSize(players.length);
    this.board = Array(this.size * this.size).fill(null); // {l, o: playerId|null, lock?: true}
    this.power = new Map(); // index -> a key of POWERS
    players.forEach((p) => this.addPlayer(p));
    this.seed();
    this.scatterPower(Math.round(this.size * 1.4));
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
    const rows = n >= 21 ? [2, 7, 13, 18] : [2, Math.floor(n / 2), n - 3];
    const words = [...this.seeds].sort(() => Math.random() - 0.5);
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
    for (let tries = 0; count > 0 && tries < 500; tries++) {
      const i = rnd(this.board.length);
      if (this.board[i] || this.power.has(i)) continue;
      this.power.set(i, POWER_BAG[rnd(POWER_BAG.length)]);
      count--;
    }
  }

  // Shared by the live preview and the real play. Changes nothing.
  evaluate(pid, cells) {
    const s = this.stats.get(pid);
    const bad = (reason) => ({ ok: false, reason });
    if (!s || !Array.isArray(cells) || !cells.length || cells.length > RACK) return bad('Place some letters');
    const placed = new Map();
    const used = new Set();
    for (const c of cells) {
      const tile = s.rack.find((t) => t.id === c?.id);
      if (!tile || used.has(tile.id)) return bad("You don't have those letters");
      if (![c.x, c.y].every((n) => Number.isInteger(n) && n >= 0 && n < this.size)) return bad('Off the board');
      const i = c.y * this.size + c.x;
      if (this.board[i] || placed.has(i)) return bad('Someone took that spot');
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
    if (![...placed.keys()].every((i) => main.idx.includes(i))) return bad('No gaps');
    const words = [main, ...cells.map((c) => (flat ? run(c.x, c.y, 0, 1) : run(c.x, c.y, 1, 0)))]
      .filter((r) => r.word.length > 1);
    const touched = new Set(words.flatMap((w) => w.idx));
    if (![...touched].some((i) => this.board[i])) return bad('Connect to a word');
    const wrong = words.find((w) => !DICT.has(w.word.toLowerCase()));
    if (wrong) return bad(`${wrong.word} isn't a word`);

    const mine = new Set(touched); // the word itself, which is all a shield covers
    const powers = [...placed.keys()].filter((i) => this.power.has(i)).map((i) => ({ i, kind: this.power.get(i) }));
    const n = this.size;
    let times = 1;
    for (const { i, kind } of powers) {
      const px = i % n, py = Math.floor(i / n);
      if (kind === 'double') times *= 2;
      if (kind === 'bomb') {
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (this.at(px + dx, py + dy)) touched.add((py + dy) * n + px + dx);
      }
    }
    // Shielded tiles can be built on but never taken.
    for (const i of touched) if (this.board[i]?.lock && this.board[i].o !== pid) { touched.delete(i); mine.delete(i); }
    const longest = words.reduce((a, w) => (w.word.length > a.length ? w.word : a), '');
    const fresh = [...touched].filter((i) => this.board[i]?.o !== pid);
    const tiles = fresh.reduce((sum, i) => sum + VALUES[placed.get(i) || this.board[i].l], 0);
    const bonus = tiles * (times - 1) + Math.max(0, longest.length - 4) * 3 + (placed.size === RACK ? 20 : 0);
    return {
      ok: true, words: words.map((w) => w.word), longest, gain: tiles + bonus, bonus, placed, touched: [...touched], powers,
      stolen: fresh.filter((i) => this.board[i]?.o), shielded: powers.some((p) => p.kind === 'shield') ? [...mine] : [],
    };
  }

  message(player, m) {
    if (!player || this.stage !== 'play') return;
    const s = this.stats.get(player.id);
    const now = Date.now();
    if (!s) return;
    if (m.t === 'check') {
      const r = this.evaluate(player.id, m.cells);
      player.send({ t: 'check', seq: m.seq, ok: r.ok, reason: r.reason, gain: r.gain, words: r.words, powers: r.powers?.map((p) => p.kind) });
      return;
    }
    if (now < this.startsAt) {
      if (m.t === 'play') player.send({ t: 'played', ok: false, reason: 'Not started yet' });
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
    for (const i of r.shielded) this.board[i].lock = true;
    const used = new Set(cells.map((c) => c.id));
    s.rack = s.rack.filter((t) => !used.has(t.id));
    this.refill(s);
    s.bonus += r.bonus;
    s.words++;
    s.steals += r.stolen.length;
    if (r.longest.length > s.longest.length) s.longest = r.longest;

    const rival = () => this.scores().find((x) => x.id !== player.id); // best-placed
    let frozen = null, picked = null;
    const pockets = r.powers.filter((p) => p.kind === 'thief').length;
    if (pockets) {
      const v = rival();
      const points = Math.min(PICKPOCKET * pockets, Math.max(0, v?.score || 0));
      if (points) { this.stats.get(v.id).bonus -= points; s.bonus += points; r.gain += points; picked = { id: v.id, points }; }
    }
    if (r.powers.some((p) => p.kind === 'freeze')) {
      frozen = rival()?.id || null;
      if (frozen) this.stats.get(frozen).frozenUntil = Date.now() + FREEZE;
    }
    player.send({ t: 'played', ok: true, gain: r.gain, word: r.longest });
    this.scatterPower(r.powers.length); // used squares pop up somewhere else
    this.log = [{ who: player.id, word: r.longest, gain: r.gain, stole: r.stolen.length }, ...this.log].slice(0, 5);
    this.room.fx({
      kind: 'word', who: player.id, word: r.longest, gain: r.gain, cells: r.touched,
      placed: [...r.placed.keys()], powers: r.powers, victims, frozen, picked,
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
      if (o) this.stats.get(o).banked += VALUES[this.board[i].l];
      this.board[i] = null;
    }
    const w = this.seeds[rnd(this.seeds.length)];
    this.putNeutral(w, Math.floor((n - w.length) / 2), top + Math.floor(PLOW_ROWS / 2));
    this.scatterPower(4);
    this.room.fx({ kind: 'plow', top, rows: PLOW_ROWS });
  }

  scores() {
    const land = {};
    for (const c of this.board) if (c?.o) land[c.o] = (land[c.o] || 0) + VALUES[c.l];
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
      locks: this.board.flatMap((c, i) => (c?.lock ? [i] : [])),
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
