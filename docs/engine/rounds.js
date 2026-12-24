// Shared by the pass-it-along games: everyone holds one book per step, and
// books move one seat along when everybody has submitted or time runs out.
const GRACE = 2500; // lets phones auto-submit at zero before the server steps in
export const REACTIONS = ['😂', '❤️', '🤯', '👏', '💩'];
export const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Rounds {
  constructor(room) {
    this.room = room;
    this.order = room.activePlayers().map((p) => p.id);
    this.books = this.order.map((owner) => ({ owner, pages: [] }));
    this.stage = 'play';
    this.step = -1;
    this.deadline = null;
  }

  offset() { return this.step; } // how many seats the books have moved

  // Which book is the player in this seat holding right now?
  bookFor(pid) {
    const seat = this.order.indexOf(pid);
    if (seat < 0) return null;
    const n = this.order.length;
    return this.books[(((seat - this.offset()) % n) + n) % n];
  }

  startClock(seconds, done) {
    clearTimeout(this.timer);
    this.duration = seconds * 1000;
    this.deadline = Date.now() + this.duration;
    this.timer = setTimeout(done, this.duration + GRACE);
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
      this.pageIdx = -1; // -1 = cover
      return;
    }
    this.type = this.typeOf(this.step);
    this.startClock(this.seconds(), () => this.finishStep());
  }

  finishStep() {
    for (const pid of this.order) this.bookFor(pid).pages.push(this.makePage(pid, this.drafts.get(pid)));
    this.nextStep();
    this.room.broadcast();
  }

  playMessage(pid, m) {
    // The step number stops a late submit landing on the next page.
    if (!this.order.includes(pid) || m.step !== this.step) return;
    if (m.t === 'draft' || m.t === 'submit') this.drafts.set(pid, this.clean(m.value));
    if (m.t === 'submit') this.done.add(pid);
    else if (m.t === 'unsubmit') this.done.delete(pid);
    else return;
    if (this.done.size === this.order.length) this.finishStep();
    else this.room.broadcast();
  }

  // Reveal: `at` ignores double taps and two people pressing at once.
  mayAdvance(player, m, driver) {
    return (!player || this.room.isVip(player) || driver === player.id) && m.at === `${this.bookIdx}:${this.pageIdx}`;
  }

  baseView() {
    return {
      stage: this.stage, step: this.step, steps: this.steps, type: this.type, order: this.order, done: [...this.done],
      remaining: this.deadline ? Math.max(0, this.deadline - Date.now()) : null, duration: this.duration,
    };
  }

  skip() { if (this.stage === 'play') this.finishStep(); }
  destroy() { clearTimeout(this.timer); }
}
