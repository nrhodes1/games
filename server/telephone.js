// Doodle Telephone: write -> draw -> guess -> draw -> guess ...
// Every player starts a book; books rotate one seat per step.
import { cleanStrokes, cleanText } from './util.js';

const SPEEDS = {
  chill: { write: 90, draw: 150, guess: 75 },
  normal: { write: 60, draw: 90, guess: 45 },
  speedy: { write: 35, draw: 50, guess: 25 },
};
const GRACE = 2500; // lets phones auto-submit at zero before the server steps in
const REACTIONS = ['😂', '❤️', '🤯', '👏', '💩'];
const NO_TEXT = ['(stared silently into space)', '(was busy eating a mince pie)', '(blamed the wifi)'];

// Always finish on a written guess, so an even group skips the last hop.
export const stepCount = (n) => (n % 2 ? n : n - 1);
export const stepType = (s) => (s === 0 ? 'write' : s % 2 ? 'draw' : 'guess');

export class Telephone {
  static min = 3;

  constructor(room) {
    this.room = room;
    this.order = room.activePlayers().map((p) => p.id);
    this.steps = stepCount(this.order.length);
    this.books = this.order.map((owner) => ({ owner, pages: [] }));
    this.stage = 'play';
    this.step = -1;
    this.nextStep();
  }

  // Which book is the player in this seat holding right now?
  bookFor(pid) {
    const seat = this.order.indexOf(pid);
    if (seat < 0) return null;
    const n = this.order.length;
    return this.books[(((seat - this.step) % n) + n) % n];
  }

  nextStep() {
    clearTimeout(this.timer);
    this.step++;
    this.drafts = new Map();
    this.done = new Set();
    if (this.step >= this.steps) {
      this.stage = 'reveal';
      this.deadline = null;
      this.bookIdx = 0;
      this.pageIdx = -1; // -1 = cover, pages.length = recap
      return;
    }
    this.type = stepType(this.step);
    const secs = (SPEEDS[this.room.settings.speed] || SPEEDS.normal)[this.type];
    this.duration = secs * 1000;
    this.deadline = Date.now() + this.duration;
    this.timer = setTimeout(() => this.finishStep(), this.duration + GRACE);
  }

  finishStep() {
    for (const pid of this.order) {
      const draft = this.drafts.get(pid);
      const page = { type: this.type === 'draw' ? 'draw' : 'text', author: pid, likes: 0 };
      if (page.type === 'draw') page.strokes = draft || [];
      else if (draft) page.text = draft;
      else if (this.step === 0) page.text = this.room.randomPrompt();
      else page.text = NO_TEXT[Math.floor(Math.random() * NO_TEXT.length)];
      this.bookFor(pid).pages.push(page);
    }
    this.nextStep();
    this.room.broadcast();
  }

  message(player, m) {
    const pid = player?.id;
    if (this.stage === 'play' && this.order.includes(pid)) {
      // The step number stops a late submit landing on the next page.
      if (m.step !== this.step) return;
      if (m.t === 'draft' || m.t === 'submit') {
        this.drafts.set(pid, this.type === 'draw' ? cleanStrokes(m.value) : cleanText(m.value, 90));
      }
      if (m.t === 'submit') this.done.add(pid);
      else if (m.t === 'unsubmit') this.done.delete(pid);
      else return;
      if (this.done.size === this.order.length) this.finishStep();
      else this.room.broadcast();
      return;
    }
    if (this.stage !== 'reveal') return;
    if (m.t === 'react' && REACTIONS.includes(m.emoji) && player) {
      const page = this.books[this.bookIdx].pages[this.pageIdx];
      if (page && page.author !== pid) page.likes++;
      this.room.fx({ kind: 'react', emoji: m.emoji, from: pid });
    }
    if (m.t === 'next') {
      const isDriver = !player || this.room.isVip(player) || this.books[this.bookIdx].owner === pid;
      // `at` ignores double taps and two people pressing at once.
      if (!isDriver || m.at !== `${this.bookIdx}:${this.pageIdx}`) return;
      this.pageIdx++;
      if (this.pageIdx > this.books[this.bookIdx].pages.length) {
        this.bookIdx++;
        this.pageIdx = -1;
        if (this.bookIdx >= this.books.length) this.stage = 'done';
      }
      this.room.broadcast();
    }
  }

  // The host's "skip the wait" button.
  skip() {
    if (this.stage === 'play') this.finishStep();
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
    const v = {
      name: 'telephone', stage: this.stage, step: this.step, steps: this.steps,
      type: this.type, order: this.order, done: [...this.done],
      remaining: this.deadline ? Math.max(0, this.deadline - Date.now()) : null,
      duration: this.duration,
    };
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

  destroy() { clearTimeout(this.timer); }
}
