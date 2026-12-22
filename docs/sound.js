// All sound is synthesised, so there is nothing to download.
let ctx, master, musicBus, timer = null, muted = false, song = null;
export function unlock() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.2; musicBus.connect(master);
  }
  ctx.resume();
}
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; if (m) window.speechSynthesis?.cancel(); }
function tone(f, at, len, { type = 'triangle', vol = 0.3, to, bus, wobble } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  if (wobble) { // like a musical saw
    const v = ctx.createOscillator(), d = ctx.createGain();
    v.frequency.value = 6; d.gain.value = f * 0.017; v.connect(d).connect(o.frequency); v.start(at); v.stop(at + len + 0.02);
    o.frequency.setValueAtTime(f * 0.94, at); o.frequency.linearRampToValueAtTime(f, at + 0.07);
  }
  o.connect(g).connect(bus || master); o.start(at); o.stop(at + len + 0.02);
}
function noise(at, len, { vol = 0.2, freq = 1200, to, bus, swell } = {}) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (swell ? Math.sin(i / d.length * Math.PI) : 1 - i / d.length);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, at);
  if (to) f.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.value = vol; s.connect(f).connect(g).connect(bus || master); s.start(at);
}
const N = (n) => 440 * 2 ** ((n - 69) / 12);
const FX = {
  pop: (t) => tone(300, t, 0.12, { to: 900, type: 'sine' }),
  boing: (t) => { tone(180, t, 0.35, { to: 520, type: 'sine', vol: 0.4 }); tone(520, t + 0.12, 0.25, { to: 240, type: 'sine' }); },
  whoosh: (t) => noise(t, 0.4, { freq: 400, to: 3000, vol: 0.5 }),
  ding: (t) => [76, 83, 88].forEach((n, i) => tone(N(n), t + i * 0.07, 0.4)),
  steal: (t) => [72, 67, 60].forEach((n, i) => tone(N(n), t + i * 0.09, 0.2, { type: 'square', vol: 0.12 })),
  boom: (t) => { noise(t, 0.7, { freq: 300, to: 60, vol: 1.4 }); tone(120, t, 0.6, { to: 35, type: 'sine', vol: 0.7 }); },
  freeze: (t) => [96, 93, 98, 91, 100].forEach((n, i) => tone(N(n), t + i * 0.06, 0.5, { type: 'sine', vol: 0.18 })),
  tick: (t) => tone(1100, t, 0.05, { type: 'square', vol: 0.1 }),
  go: (t) => [60, 64, 67, 72].forEach((n) => tone(N(n), t, 0.7, { type: 'sawtooth', vol: 0.1 })),
  plow: (t) => { noise(t, 2.2, { freq: 200, to: 700, vol: 0.9 }); tone(392, t, 0.5, { type: 'square', vol: 0.1 }); tone(392, t + 0.7, 0.5, { type: 'square', vol: 0.1 }); },
  inhale: (t) => noise(t, 3.6, { freq: 240, to: 900, vol: 0.22, swell: true }),
  raspberry: (t) => { for (let i = 0; i < 26; i++) { tone(78 - i * 0.9 + Math.random() * 14, t + i * 0.045, 0.06, { type: 'sawtooth', vol: 0.1 * (1 - i / 30) }); } noise(t, 1.2, { freq: 500, to: 180, vol: 0.2 }); },
  gulp: (t) => { tone(420, t, 0.16, { to: 110, type: 'sine', vol: 0.6 }); tone(90, t + 0.17, 0.22, { to: 300, type: 'sine', vol: 0.5 }); },
  thunder: (t) => { noise(t, 0.15, { freq: 5000, vol: 1.2 }); noise(t + 0.08, 1.6, { freq: 260, to: 50, vol: 1.8 }); tone(90, t + 0.08, 1.2, { to: 30, type: 'sine', vol: 0.6 }); },
  fanfare: (t) => [[60, 0], [60, 0.15], [60, 0.3], [64, 0.45], [67, 0.7], [64, 0.95], [72, 1.15]].forEach(([n, d]) => { tone(N(n), t + d, 0.4, { type: 'sawtooth', vol: 0.13 }); tone(N(n + 7), t + d, 0.4, { vol: 0.12 }); }),
};
export function sfx(name) { if (ctx && !muted) FX[name]?.(ctx.currentTime + 0.01); }

// Traditional carols: [midi note, beats]; chords are one root per bar of 4.
const SONGS = {
  jingle: { bpm: 168, tune: [[64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, .5], [64, 4], [65, 1], [65, 1], [65, 1.5], [65, .5], [65, 1], [64, 1], [64, 1], [64, .5], [64, .5], [64, 1], [62, 1], [62, 1], [64, 1], [62, 2], [67, 2], [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, .5], [64, 4], [65, 1], [65, 1], [65, 1.5], [65, .5], [65, 1], [64, 1], [64, 1], [64, .5], [64, .5], [67, 1], [67, 1], [65, 1], [62, 1], [60, 4]], bass: [48, 48, 48, 48, 53, 48, 50, 43, 48, 48, 48, 48, 53, 48, 43, 48] },
  // Grieg, In the Hall of the Mountain King
  king: { bpm: 144, tune: [57, 59, 60, 62, 64, 60, [64, 1], 63, 59, [63, 1], 62, 58, [62, 1], 57, 59, 60, 62, 64, 60, 64, 69, 67, 64, 60, 64, [67, 2]].map((n) => (Array.isArray(n) ? n : [n, 0.5])), bass: [45, 45, 45, 48] },
  // Two wonky ones of our own for The Big Yawn
  wonk: { bpm: 132, voice: 'wobble', tune: [[57, 1.5], [60, .5], [64, 1], [63, 1], [64, 1.5], [60, .5], [57, 2], [56, 1.5], [59, .5], [62, 1], [61, 1], [62, 1.5], [59, .5], [56, 2], [57, 1], [64, 1], [69, 1.5], [68, .5], [67, 1], [66, 1], [65, 2], [64, .5], [65, .5], [64, .5], [62, .5], [60, 1], [59, 1], [57, 3], [null, 1]], bass: [45, 45, 40, 40, 45, 41, 40, 45] },
  creep: { bpm: 152, voice: 'wobble', tune: [[50, .5], [null, .5], [53, .5], [null, .5], [57, .5], [56, .5], [57, 1], [58, .5], [57, .5], [55, .5], [53, .5], [52, 1], [null, 1], [49, .5], [null, .5], [52, .5], [null, .5], [55, .5], [54, .5], [55, 1], [57, .5], [55, .5], [53, .5], [52, .5], [50, 1], [null, 1], [62, 1.5], [61, .5], [60, 1], [59, 1], [58, 1.5], [57, .5], [55, 2], [53, .5], [55, .5], [57, .5], [58, .5], [57, 1], [49, 1], [50, 3], [null, 1]], bass: [38, 43, 45, 38, 38, 43, 45, 38] },
  halls: { bpm: 176, tune: [[67, 1.5], [65, .5], [64, 1], [62, 1], [60, 1], [62, 1], [64, 1], [60, 1], [62, .5], [64, .5], [65, .5], [62, .5], [64, 1.5], [62, .5], [60, 1], [59, 1], [60, 2], [67, 1.5], [65, .5], [64, 1], [62, 1], [60, 1], [62, 1], [64, 1], [60, 1], [62, .5], [64, .5], [65, .5], [62, .5], [64, 1.5], [62, .5], [60, 1], [59, 1], [60, 2], [62, 1.5], [64, .5], [65, 1], [62, 1], [64, 1.5], [65, .5], [67, 1], [62, 1], [64, .5], [66, .5], [67, 1], [69, .5], [71, .5], [72, 1], [71, 1], [69, 1], [67, 2], [67, 1.5], [65, .5], [64, 1], [62, 1], [60, 1], [62, 1], [64, 1], [60, 1], [69, .5], [69, .5], [69, .5], [69, .5], [67, 1.5], [65, .5], [64, 1], [62, 1], [60, 2]], bass: [48, 48, 43, 48, 48, 48, 43, 48, 43, 48, 43, 43, 48, 48, 53, 48] },
};
export function music(name) {
  if (name === song) return;
  song = name; clearInterval(timer); timer = null;
  if (!ctx || !name) return;
  const s = SONGS[name], beat = 60 / s.bpm;
  const total = s.tune.reduce((n, x) => n + x[1], 0);
  let at = ctx.currentTime + 0.1;
  const queue = [];
  const fill = () => {
    let t = 0;
    for (const [n, b] of s.tune) { if (n) queue.push([at + t * beat, () => N(n + 12), b * beat * 0.9, s.voice ? 'sine' : 'triangle', 0.5, s.voice]); t += b; }
    for (let b = 0; b < total; b++) {
      const root = s.bass[Math.floor(b / 4)] ?? 48;
      queue.push([at + b * beat, () => N(b % 2 ? root + 12 : root), beat * 0.6, 'square', 0.16]);
      queue.push([at + (b + 0.5) * beat, null]);
    }
    queue.sort((a, b) => a[0] - b[0]);
    at += total * beat;
  };
  timer = setInterval(() => {
    if (at < ctx.currentTime) at = ctx.currentTime + 0.1;
    if (queue.length < 40) fill();
    while (queue.length && queue[0][0] < ctx.currentTime + 0.4) {
      const [t, f, len, type, vol, wobble] = queue.shift();
      if (t < ctx.currentTime - 0.05) continue; // tab was asleep
      if (f) tone(f(), t, len, { type, vol, wobble, bus: musicBus });
      else noise(t, 0.05, { freq: s.voice ? 1900 : 7000, vol: 0.5, bus: musicBus }); // woodblock, or sleigh bells
    }
  }, 120);
}
export function duck(on) { if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.06 : 0.2, ctx.currentTime, 0.2); }
export function say(text) {
  if (muted || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.95; u.pitch = 0.8 + Math.random() * 0.7;
  duck(true); u.onend = u.onerror = () => duck(false);
  speechSynthesis.speak(u);
}
