import { Telephone } from './telephone.js';
import { Brawl } from './brawl.js';
import { Franken } from './franken.js';
import { PROMPTS } from './prompts.js';
import { cleanStrokes, cleanText, randomId } from './util.js';

const GAMES = { telephone: Telephone, franken: Franken, brawl: Brawl };
const THEMES = ['toytown', 'disco', 'candy'];
const COLORS = 10;
const CRITTERS = 12;
export const MAX_PLAYERS = 10;
const key = () => randomId(12);

export class Room {
  constructor(code) {
    this.code = code;
    this.hostKey = key();
    this.tvs = new Set();
    this.players = [];
    this.settings = { speed: 'normal', minutes: 5, theme: 'toytown' };
    this.phase = 'lobby'; // lobby | intro | game
    this.game = null;
    this.pick = null;
    this.touched = Date.now();
    this.nextId = 1;
  }

  activePlayers() { return this.players.filter((p) => p.ws); }
  vip() { return this.players.find((p) => p.ws) || null; }
  isVip(p) { return this.vip() === p; }
  randomPrompt() { return PROMPTS[Math.floor(Math.random() * PROMPTS.length)]; }

  cleanAvatar(a) {
    const kind = Number.isInteger(a?.kind) && a.kind >= 0 && a.kind < CRITTERS ? a.kind : 0;
    const face = cleanStrokes(a?.face, 4000);
    return { kind, face: face.length ? face : null };
  }

  join(ws, m) {
    const name = cleanText(m.name, 12);
    let p = this.players.find((q) => m.token && q.token === m.token);
    // Lost the cookie (new browser, private tab)? Same name takes back an empty seat.
    if (!p && name) p = this.players.find((q) => !q.ws && q.name.toLowerCase() === name.toLowerCase());
    if (!p) {
      if (!name) return { error: 'needname' };
      if (this.players.some((q) => q.name.toLowerCase() === name.toLowerCase())) return { error: 'That name is taken' };
      if (this.players.length >= MAX_PLAYERS) return { error: 'Game is full (10 players max)' };
      const taken = new Set(this.players.map((q) => q.color));
      const color = [...Array(COLORS).keys()].find((c) => !taken.has(c)) ?? 0;
      p = { id: `p${this.nextId++}`, token: key(), name, color, avatar: this.cleanAvatar(m.avatar) };
      p.send = (msg) => { if (p.ws?.readyState === 1) p.ws.send(JSON.stringify(msg)); };
      this.players.push(p);
      this.fx({ kind: 'joined', who: p.id });
    } else if (p.ws && p.ws !== ws) {
      p.ws.player = null;
      p.ws.close(4000, 'replaced');
    }
    p.ws = ws;
    ws.player = p;
    ws.room = this;
    if (this.phase === 'game' && this.game instanceof Brawl && this.game.stage === 'play') this.game.addPlayer(p);
    p.send({ t: 'you', id: p.id, token: p.token, code: this.code });
    this.broadcast();
    return {};
  }

  leave(ws) {
    this.tvs.delete(ws);
    if (ws.player?.ws === ws) {
      ws.player.ws = null;
      this.broadcast();
    }
  }

  remove(id) {
    const p = this.players.find((q) => q.id === id);
    if (!p || this.phase !== 'lobby') return;
    this.players = this.players.filter((q) => q !== p);
    p.send({ t: 'kicked' });
    if (p.ws) p.ws.player = null;
    this.broadcast();
  }

  // player === null means the TV itself, which can always drive.
  message(player, m) {
    this.touched = Date.now();
    const boss = !player || this.isVip(player);
    switch (m.t) {
      case 'poke': if (player) this.fx({ kind: 'poke', who: player.id }); return;
      case 'dice': player?.send({ t: 'dice', text: this.game?.idea?.() || this.randomPrompt() }); return;
      case 'avatar': if (player && this.phase === 'lobby') { player.avatar = this.cleanAvatar(m.avatar); this.broadcast(); } return;
      case 'remove': if (!player) this.remove(m.id); return;
      case 'settings': if (boss) this.changeSettings(m); return;
      case 'pick': if (boss && this.phase === 'lobby') this.pickGame(m.game); return;
      case 'go': if (boss && this.phase === 'intro') this.start(); return;
      case 'skip': if (boss) this.game?.skip(); return;
      case 'lobby': if (boss) this.toLobby(); return;
      case 'again': if (boss && this.game?.stage === 'done') { this.start(); } return;
      default: this.game?.message(player, m);
    }
  }

  changeSettings(m) {
    if (THEMES.includes(m.theme)) this.settings.theme = m.theme;
    if (['chill', 'normal', 'speedy'].includes(m.speed)) this.settings.speed = m.speed;
    if ([3, 5, 8].includes(m.minutes)) this.settings.minutes = m.minutes;
    this.broadcast();
  }

  pickGame(name) {
    if (!Object.hasOwn(GAMES, name) || this.activePlayers().length < GAMES[name].min) return;
    this.pick = name;
    this.phase = 'intro';
    this.broadcast();
  }

  start() {
    if (this.activePlayers().length < GAMES[this.pick].min) { this.toLobby(); return; }
    this.game?.destroy();
    this.game = new GAMES[this.pick](this);
    this.phase = 'game';
    this.broadcast();
  }

  toLobby() {
    this.game?.destroy();
    this.game = null;
    this.phase = 'lobby';
    this.broadcast();
  }

  view(player) {
    const vip = this.vip();
    return {
      t: 'state', code: this.code, phase: this.phase, pick: this.pick, settings: this.settings,
      vip: vip?.id || null,
      players: this.players.map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar, on: !!p.ws })),
      game: this.game?.view(player) || null,
    };
  }

  sendTo(p) { p.send(this.view(p)); }

  toTv(msg) {
    const s = JSON.stringify(msg);
    for (const ws of this.tvs) if (ws.readyState === 1) ws.send(s);
  }

  broadcast() {
    this.toTv(this.view(null));
    for (const p of this.players) this.sendTo(p);
  }

  fx(msg) {
    this.toTv({ t: 'fx', ...msg });
    // Phones only need the ones that happen to them.
    if (msg.kind === 'word') {
      for (const p of this.players) {
        if (msg.victims[p.id]) p.send({ t: 'fx', kind: 'robbed', by: msg.who, count: msg.victims[p.id] });
      }
    }
    if (msg.picked) this.players.find((p) => p.id === msg.picked.id)?.send({ t: 'fx', kind: 'picked', by: msg.who, points: msg.picked.points });
    if (msg.kind === 'plow') for (const p of this.players) p.send({ t: 'fx', kind: 'plow' });
  }

  destroy() { this.game?.destroy(); }
}
