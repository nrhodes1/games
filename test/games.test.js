import test from 'node:test';
import assert from 'node:assert/strict';
import { Telephone, stepType } from '../docs/engine/telephone.js';
import { readFileSync } from 'node:fs';
import { Brawl, loadWords } from '../docs/engine/brawl.js';
import { Room } from '../docs/engine/room.js';
import { cleanStrokes } from '../docs/engine/util.js';

loadWords(readFileSync(new URL('../docs/engine/words.txt', import.meta.url), 'utf8'));

const STROKE = [{ c: '#ff0000', w: 10, p: [1, 1, 50, 50] }];
function party(n) {
  const room = new Room('TEST');
  for (let i = 0; i < n; i++) room.join({ readyState: 1, sent: [], send(s) { this.sent.push(JSON.parse(s)); }, close() {} }, { name: `P${i}`, avatar: { face: STROKE } });
  return room;
}

for (const n of [3, 4, 5, 6, 7, 8, 10]) {
  test(`telephone with ${n}: everyone draws once in every book, ends on a guess`, () => {
    const room = party(n);
    room.pickGame('telephone'); room.start();
    const g = room.game;
    while (g.stage === 'play') {
      const step = g.step;
      for (const p of room.players) {
        const v = g.view(p);
        if (step) assert.equal(v.prev.type, stepType(step) === 'draw' ? 'text' : 'draw');
        g.message(p, { t: 'submit', step, value: g.type === 'draw' ? STROKE : `${p.id}-${step}` });
      }
    }
    assert.equal(g.stage, 'reveal');
    for (const b of g.books) {
      assert.equal(b.pages[0].author, b.owner);
      const draws = b.pages.filter((p) => p.type === 'draw').map((p) => p.author), guesses = b.pages.filter((p) => p.type === 'text').slice(1).map((p) => p.author);
      assert.equal(draws.length, n); assert.equal(new Set(draws).size, n); assert.equal(draws.at(-1), b.owner);
      assert.equal(guesses.length, n); assert.ok(!guesses.includes(b.owner));
      if (n > 3) b.pages.forEach((p, i) => i && assert.notEqual(p.author, b.pages[i - 1].author));
      assert.equal(b.pages.at(-1).type, 'text');
    }
    let guard = 0;
    while (g.stage === 'reveal' && guard++ < 300) g.message(null, { t: 'next', at: `${g.bookIdx}:${g.pageIdx}` });
    assert.equal(g.stage, 'done');
    room.destroy();
  });
}

test('telephone survives people who never submit, and ignores late submits', () => {
  const room = party(7); room.pickGame('telephone'); room.start();
  const g = room.game;
  g.skip();
  g.message(room.players[0], { t: 'submit', step: 0, value: 'late' });
  assert.equal(g.done.size, 0);
  while (g.stage === 'play') g.skip();
  assert.ok(g.books.every((b) => b.pages.length === 15 && b.pages[0].text));
  room.destroy();
});

test('double taps only advance the story once', () => {
  const room = party(3); room.pickGame('telephone'); room.start();
  const g = room.game; while (g.stage === 'play') g.skip();
  g.message(null, { t: 'next', at: '0:-1' }); g.message(null, { t: 'next', at: '0:-1' });
  assert.equal(g.pageIdx, 0); room.destroy();
});

function brawl() {
  const room = party(2); room.pickGame('brawl'); room.start();
  const g = room.game; g.startsAt = 0;
  g.board.fill(null); g.power.clear();
  g.putNeutral('CAT', 5, 5);
  const rack = (p, s) => { const st = g.stats.get(p.id); st.rack = [...s].map((l, i) => ({ id: i + 1, l })); };
  return { room, g, rack, a: room.players[0], b: room.players[1] };
}

test('word war: extending a word steals it', () => {
  const { room, g, rack, a, b } = brawl();
  rack(a, 'SXXXXXX'); g.message(a, { t: 'play', cells: [{ id: 1, x: 8, y: 5 }] });
  assert.equal(g.scores()[0].id, a.id); assert.equal(g.scores()[0].score, 6); // C3 A1 T1 S1
  rack(b, 'SOXXXXX'); // SO down through the S? -> "CATS" untouched, use SO
  g.message(b, { t: 'play', cells: [{ id: 2, x: 8, y: 6 }] });
  assert.equal(g.at(8, 5).o, b.id); assert.equal(g.at(7, 5).o, a.id);
  assert.equal(g.stats.get(b.id).steals, 1); room.destroy();
});

test('word war: rejects bad plays', () => {
  const { room, g, rack, a } = brawl();
  rack(a, 'SXTOAEI');
  const no = (cells, re) => assert.match(g.evaluate(a.id, cells).reason, re);
  no([], /Place/); no([{ id: 1, x: 5, y: 5 }], /took that/); no([{ id: 2, x: 8, y: 5 }], /CATX/);
  no([{ id: 3, x: 0, y: 0 }, { id: 4, x: 1, y: 0 }], /Connect/); no([{ id: 1, x: 8, y: 5 }, { id: 4, x: 10, y: 5 }], /gaps/);
  no([{ id: 1, x: 8, y: 5 }, { id: 4, x: 9, y: 6 }], /line/); no([{ id: 99, x: 8, y: 5 }], /don't have/); no([{ id: 1, x: 8.5, y: 5 }], /Off/); no([null], /don't have/);
  no([{ id: 1, x: 8, y: 5 }, { id: 1, x: 9, y: 5 }], /don't have/);
  room.destroy();
});

test('word war: bomb grabs neighbours, freeze hits a rival, plow keeps points', () => {
  const { room, g, rack, a, b } = brawl();
  g.board[7 * g.size + 9] = { l: 'Z', o: b.id };
  g.power.set(5 * g.size + 8, 'bomb');
  rack(a, 'SEEEAAT'); g.message(a, { t: 'play', cells: [{ id: 1, x: 8, y: 5 }] });
  assert.equal(g.at(9, 7).o, a.id);
  g.board.forEach((c, i) => { if (!c && i % 2) g.board[i] = { l: 'E', o: b.id }; });
  const before = Object.fromEntries(g.scores().map((s) => [s.id, s.score]));
  g.maybePlow();
  assert.deepEqual(Object.fromEntries(g.scores().map((s) => [s.id, s.score])), before);
  assert.ok(g.board.filter(Boolean).length < g.board.length * 0.45);
  room.destroy();
});

test('word war: power squares do what they say', () => {
  const play = (kind, before) => {
    const w = brawl(), { g, rack, a, b } = w;
    g.board[1 * g.size + 8] = { l: 'Z', o: b.id }; // same column as the S, far away
    g.power.set(5 * g.size + 8, kind);
    before?.(w);
    rack(a, 'SEEEAAT');
    const cells = [{ id: 1, x: 8, y: 5 }];
    g.scatterPower = () => {};
    g.message(a, { t: 'play', cells });
    const score = (p) => g.scores().find((s) => s.id === p.id).score;
    const out = { ...w, mine: score(a), theirs: score(b) };
    w.room.destroy();
    return out;
  };
  assert.equal(play('double').mine, 12);
  const t = play('thief'); assert.equal(t.mine, 16); assert.equal(t.theirs, 0);
  const f = play('freeze'); assert.ok(f.g.stats.get(f.b.id).frozenUntil > Date.now());
  const s = play('shield'); assert.equal(s.g.view(null).locks.length, 4);
  // The rival can build off a shielded word but not take it.
  s.g.stage = 'play'; s.rack(s.b, 'OXXXXXX');
  s.g.message(s.b, { t: 'play', cells: [{ id: 1, x: 8, y: 6 }] });
  assert.equal(s.g.at(8, 6).o, s.b.id); assert.equal(s.g.at(8, 5).o, s.a.id);
});

test('racks stay playable', () => {
  const { room, g, a } = brawl(); const s = g.stats.get(a.id);
  for (let i = 0; i < 500; i++) { s.rack = []; g.refill(s); const v = s.rack.filter((t) => 'AEIOU'.includes(t.l)).length; assert.ok(v >= 2 && v <= 4, String(v)); }
  room.destroy();
});

test('reconnecting keeps your seat; same name reclaims an empty one', () => {
  const room = party(3), p = room.players[1];
  room.leave(p.ws); assert.equal(p.ws, null);
  const ws = { readyState: 1, send() {}, close() {} };
  room.join(ws, { name: 'p1' }); assert.equal(room.players.length, 3); assert.equal(room.players[1].ws, ws);
});

test('hostile strokes are cleaned', () => {
  assert.deepEqual(cleanStrokes([{ c: '"><script>', w: 1, p: [1, 2] }, null, { c: '#ffffff', w: 1e9, p: ['x', 9999, 3] }]), [{ c: '#ffffff', w: 200, p: [0, 1050] }]);
});

for (const n of [3, 4, 7, 10]) {
  test(`franken with ${n}: three artists per monster, slivers only, vote decides`, () => {
    const room = party(n); room.pickGame('franken'); room.start();
    const g = room.game;
    const high = { c: '#ff0000', w: 10, p: [10, 10, 20, 20] }, low = { c: '#00ff00', w: 10, p: [500, 300, 500, 690] };
    while (g.stage === 'play') {
      const step = g.step;
      for (const p of room.players) {
        const v = g.view(p);
        if (step === 1 || step === 2) assert.deepEqual(v.above, [low]);
        if (step === 3) assert.equal(v.parts.length, 3);
        g.message(p, { t: 'submit', step, value: step < 3 ? [high, low] : `M${p.id}` });
      }
    }
    for (const b of g.books) assert.equal(new Set(b.pages.map((p) => p.author)).size, Math.min(4, n));
    assert.equal(g.view(null).title, undefined); // name stays secret until the end
    let guard = 0;
    while (g.stage === 'reveal' && guard++ < 100) g.message(null, { t: 'next', at: `${g.bookIdx}:${g.pageIdx}` });
    assert.equal(guard, n * 5);
    g.message(room.players[0], { t: 'vote', book: 99 }); assert.equal(g.votes.size, 0);
    g.message(room.players[0], { t: 'vote', book: 0 }); g.message(room.players[0], { t: 'vote', book: 1 });
    assert.equal(g.votes.size, 1);
    for (const p of room.players) g.message(p, { t: 'vote', book: 1 });
    assert.equal(g.stage, 'done'); assert.equal(g.view(null).votes[1], n);
    room.destroy();
  });
}

test('franken fills in for people who draw nothing', () => {
  const room = party(3); room.pickGame('franken'); room.start();
  while (room.game.stage === 'play') room.game.skip();
  assert.ok(room.game.books.every((b) => b.pages.slice(0, 3).every((p) => p.strokes.length) && b.pages[3].text));
  room.destroy();
});

test('nobody gets in without drawing themselves', () => {
  const room = party(1), ws = () => ({ readyState: 1, send() {}, close() {} });
  assert.match(room.join(ws(), { name: 'Blank' }).error, /Draw/);
  assert.match(room.join(ws(), { name: 'Blank', avatar: { face: [] } }).error, /Draw/);
  assert.equal(room.players.length, 1);
});

test('The Deep Sleep theme keeps Christmas out of the prompts and the board', () => {
  const room = party(3);
  room.changeSettings({ theme: 'dream' });
  assert.equal(room.settings.theme, 'dream');
  for (let i = 0; i < 500; i++) assert.doesNotMatch(room.randomPrompt(), /santa|christmas|elf|elves|snow|reindeer|present/i);
  room.pickGame('brawl'); room.start();
  assert.ok(room.game.seeds.includes('WHALE') && !room.game.seeds.includes('SANTA'));
  room.toLobby();
});
