// Franken Family: head -> body -> legs, each drawn by someone who only sees a
// sliver of the part above. A fourth person names the result, then everyone votes.
import { randomBytes } from 'node:crypto';
import { Rounds, REACTIONS, pick } from './rounds.js';
import { cleanStrokes, cleanText } from './util.js';

const SPEEDS = { chill: { part: 120, name: 60, vote: 60 }, normal: { part: 75, name: 40, vote: 40 }, speedy: { part: 45, name: 25, vote: 25 } };
const PARTS = 3;
const SLIVER = 610; // only strokes reaching below this line are sent to the next player

const FIRST = ['Sir', 'Auntie', 'Baby', 'Professor', 'Captain', 'Lady', 'Big', 'Uncle', 'Princess', 'Lord'];
const LAST = ['Wobblebottom', 'Von Noodle', 'Crumpet', 'McSquish', 'Gravypants', 'Sproutface', 'Snortington', 'Biscuit', 'Fuzzknuckle', 'Pudding'];

// Also stands in for anyone who draws nothing, so no monster is left headless.
export function stockPart(k, c = pick(['#ff3b4e', '#2f8fff', '#35b85a', '#ff9d2e', '#8f5bf0', '#ff7fc4'])) {
  const ink = '#2b1650', white = '#ffffff';
  const ring = (x, y, r, col, w) => ({ c: col, w, p: Array.from({ length: 25 }, (_, i) => [x + Math.cos(i * 0.262) * r, y + Math.sin(i * 0.262) * r]).flat() });
  if (k === 0) return [{ c, w: 180, p: [500, 480, 500, 760] }, ring(500, 330, 130, c, 200), ring(500, 330, 40, c, 120), ring(430, 290, 20, white, 50), ring(570, 290, 20, white, 50), ring(436, 296, 6, ink, 22), ring(564, 296, 6, ink, 22), { c: ink, w: 18, p: [410, 420, 450, 455, 500, 465, 550, 455, 590, 420] }];
  if (k === 1) return [{ c, w: 180, p: [500, -40, 500, 120] }, { c, w: 200, p: [420, 180, 580, 180, 580, 700, 420, 700, 420, 180] }, { c, w: 200, p: [500, 200, 500, 740] }, { c, w: 60, p: [360, 200, 180, 330, 90, 200 + Math.random() * 300] }, { c, w: 60, p: [640, 200, 820, 330, 910, 200 + Math.random() * 300] }, ...[220, 360, 500].map((y) => ring(500, y, 8, ink, 26))];
  return [{ c, w: 200, p: [420, -40, 580, -40, 580, 60, 420, 60] }, { c, w: 80, p: [410, 80, 380, 560] }, { c, w: 80, p: [590, 80, 620, 560] }, { c: ink, w: 90, p: [380, 600, 270, 610] }, { c: ink, w: 90, p: [620, 600, 730, 610] }];
}

export class Franken extends Rounds {
  static min = 3;

  constructor(room) {
    super(room);
    this.id = randomBytes(4).toString('hex');
    this.steps = PARTS + 1;
    this.votes = new Map(); // voter -> book index
    this.nextStep();
  }

  typeOf(step) { return step < PARTS ? 'part' : 'name'; }
  limits() { return SPEEDS[this.room.settings.speed] || SPEEDS.normal; }
  seconds() { return this.limits()[this.type]; }
  clean(v) { return this.type === 'part' ? cleanStrokes(v) : cleanText(v, 28); }
  idea() { return `${pick(FIRST)} ${pick(LAST)}`; }

  makePage(pid, draft) {
    if (this.type === 'part') return { author: pid, strokes: draft?.length ? draft : stockPart(this.step) };
    return { author: pid, text: draft || this.idea() };
  }

  monster(b) {
    return { parts: b.pages.slice(0, PARTS).map((p) => p.strokes), name: b.pages[PARTS]?.text, authors: b.pages.map((p) => p.author) };
  }

  message(player, m) {
    const pid = player?.id;
    // Finished monsters are big, so screens fetch the set once instead of on every update.
    if (m.t === 'gallery') {
      if (this.stage !== 'vote' && this.stage !== 'done') return;
      const msg = { t: 'gallery', id: this.id, monsters: this.books.map((b) => this.monster(b)) };
      if (player) player.send(msg); else this.room.toTv(msg);
      return;
    }
    if (this.stage === 'play') { this.playMessage(pid, m); return; }
    if (this.stage === 'vote') {
      if (m.t !== 'vote' || !this.order.includes(pid) || !this.books[m.book]) return;
      this.votes.set(pid, m.book);
      if (this.votes.size === this.order.length) this.finishVote();
      else this.room.broadcast();
      return;
    }
    if (this.stage !== 'reveal') return;
    if (m.t === 'react' && player && REACTIONS.includes(m.emoji)) this.room.fx({ kind: 'react', emoji: m.emoji, from: pid });
    if (m.t === 'next' && this.mayAdvance(player, m, this.books[this.bookIdx].pages[PARTS].author)) {
      this.pageIdx++;
      if (this.pageIdx > PARTS) {
        this.bookIdx++;
        this.pageIdx = -1;
        if (this.bookIdx >= this.books.length) {
          this.stage = 'vote';
          this.startClock(this.limits().vote, () => this.finishVote());
        }
      }
      this.room.broadcast();
    }
  }

  finishVote() {
    clearTimeout(this.timer);
    this.deadline = null;
    this.stage = 'done';
    this.room.broadcast();
  }

  skip() {
    if (this.stage === 'vote') this.finishVote();
    else super.skip();
  }

  view(player) {
    const v = { name: 'franken', id: this.id, ...this.baseView() };
    if (this.stage === 'play' && player && this.order.includes(player.id)) {
      const pages = this.bookFor(player.id).pages;
      if (this.type === 'name') v.parts = pages.map((p) => p.strokes);
      else if (this.step) v.above = pages.at(-1).strokes.filter((s) => s.p.some((n, i) => i % 2 && n + s.w / 2 >= SLIVER));
      v.draft = this.drafts.get(player.id) ?? null;
      v.submitted = this.done.has(player.id);
    }
    if (this.stage === 'reveal') {
      const m = this.monster(this.books[this.bookIdx]);
      Object.assign(v, { book: this.bookIdx, books: this.books.length, page: this.pageIdx, driver: m.authors[PARTS], authors: m.authors });
      if (!player) {
        v.parts = m.parts.slice(0, this.pageIdx + 1);
        if (this.pageIdx >= PARTS) v.title = m.name;
      }
    }
    if (this.stage === 'vote') {
      v.done = [...this.votes.keys()];
      if (player) v.vote = this.votes.get(player.id) ?? null;
    }
    if (this.stage === 'done') {
      v.votes = this.books.map((_, i) => [...this.votes.values()].filter((x) => x === i).length);
    }
    return v;
  }
}
