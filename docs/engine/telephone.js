// Doodle Telephone: write -> draw -> guess -> draw -> guess ...
// Every player starts a book. There are as many draw + guess rounds as players,
// so everyone draws once in every book, ending with their own.
import { Rounds, REACTIONS, pick } from './rounds.js';
import { cleanStrokes, cleanText } from './util.js';

const SPEEDS = {
  chill: { write: 90, draw: 150, guess: 75 },
  normal: { write: 60, draw: 90, guess: 45 },
  speedy: { write: 35, draw: 50, guess: 25 },
};
const NO_TEXT = ['(stared silently into space)', '(was busy eating a mince pie)', '(blamed the wifi)'];

export const stepCount = (n) => 1 + n * 2;
export const stepType = (s) => (s === 0 ? 'write' : s % 2 ? 'draw' : 'guess');

// How many seats along from the owner each step's player sits. Drawers go round in
// order. Guessers are never the owner (they know the answer) or whoever just drew it,
// and preferably not the next drawer or someone who has only just seen the book.
export function seating(n) {
  const seats = [0], used = Array(n).fill(0);
  for (let r = 1; r <= n; r++) {
    const drawer = r % n, next = r < n ? (r + 1) % n : -1;
    const cost = (s) => used[s] * 3 + (s === next ? 20 : 0) + (seats.slice(-2).includes(s) ? 8 : 0);
    let best = 0;
    for (let s = 1; s < n; s++) if (s !== drawer && (!best || cost(s) < cost(best))) best = s;
    used[best]++;
    seats.push(drawer, best);
  }
  return seats;
}

export class Telephone extends Rounds {
  static min = 3;

  constructor(room) {
    super(room);
    this.steps = stepCount(this.order.length);
    this.seats = seating(this.order.length);
    this.nextStep();
  }

  offset() { return this.seats[this.step]; }
  typeOf(step) { return stepType(step); }
  seconds() { return (SPEEDS[this.room.settings.speed] || SPEEDS.normal)[this.type]; }
  clean(v) { return this.type === 'draw' ? cleanStrokes(v) : cleanText(v, 90); }
  idea() { return this.room.randomPrompt(); }

  makePage(pid, draft) {
    if (this.type === 'draw') return { type: 'draw', author: pid, likes: 0, strokes: draft || [] };
    return { type: 'text', author: pid, likes: 0, text: draft || (this.step === 0 ? this.room.randomPrompt() : pick(NO_TEXT).replace('a mince pie', this.room.xmas ? 'a mince pie' : 'a sandwich')) };
  }

  message(player, m) {
    const pid = player?.id;
    if (this.stage === 'play') { this.playMessage(pid, m); return; }
    if (this.stage !== 'reveal') return;
    if (m.t === 'react' && REACTIONS.includes(m.emoji) && player) {
      const page = this.books[this.bookIdx].pages[this.pageIdx];
      if (page && page.author !== pid) page.likes++;
      this.room.fx({ kind: 'react', emoji: m.emoji, from: pid });
    }
    if (m.t === 'next' && this.mayAdvance(player, m, this.books[this.bookIdx].owner)) {
      this.pageIdx++;
      if (this.pageIdx > this.books[this.bookIdx].pages.length) { // one extra page for the recap
        this.bookIdx++;
        this.pageIdx = -1;
        if (this.bookIdx >= this.books.length) this.stage = 'done';
      }
      this.room.broadcast();
    }
  }

  awards() {
    const pages = this.books.flatMap((b) => b.pages);
    const best = (type) =>
      pages.filter((p) => p.type === type && p.likes > 0).sort((a, b) => b.likes - a.likes)[0] || null;
    const totals = this.order
      .map((id) => ({ id, likes: pages.filter((p) => p.author === id).reduce((s, p) => s + p.likes, 0) }))
      .sort((a, b) => b.likes - a.likes);
    return { drawing: best('draw'), text: best('text'), totals };
  }

  view(player) {
    const v = { name: 'telephone', ...this.baseView() };
    if (this.stage === 'play' && player && this.order.includes(player.id)) {
      const prev = this.bookFor(player.id).pages.at(-1);
      v.prev = prev ? { type: prev.type, text: prev.text, strokes: prev.strokes } : null;
      v.draft = this.drafts.get(player.id) ?? null;
      v.submitted = this.done.has(player.id);
    }
    if (this.stage === 'reveal') {
      const b = this.books[this.bookIdx];
      v.book = this.bookIdx;
      v.books = this.books.length;
      v.page = this.pageIdx;
      v.total = b.pages.length;
      v.owner = b.owner;
      if (!player) v.pages = b.pages.slice(0, Math.max(0, this.pageIdx + 1));
      else v.author = b.pages[this.pageIdx]?.author;
    }
    if (this.stage === 'done') v.awards = this.awards();
    return v;
  }
}
