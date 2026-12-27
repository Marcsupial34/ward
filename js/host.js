// Servidor autoritativo de la sala. Corre en el navegador del anfitrión:
// lleva el reloj, valida palabras, puntúa y decide qué ve cada jugador.
// Cuando el proyecto pase a PartyKit/Node, esta clase se mueve tal cual al servidor.
import { GAMES, gameById, defaultConfig } from './games/index.js';
import { VERSION } from './version.js';

export const MAX_PLAYERS = 12;
import { REACTIONS, AVATAR_COLORS } from './icons.js';
const REACTION_IDS = REACTIONS.map(([id]) => id);
/** El avatar es el índice de un color de AVATAR_COLORS */
export const AVATARS = AVATAR_COLORS.map((_, i) => i);

export class RoomHost {
  /** send(pid, msg): entrega un mensaje a un jugador */
  constructor({ code, resources, send }) {
    this.code = code;
    this.resources = resources; // { lexicon, temas }: datos que solo carga el anfitrión
    this.send = send;
    this.players = new Map(); // pid -> { pid, name, token, connected, away, joinedAt }
    this.hostId = null;
    this.phase = 'lobby';
    this.gameId = GAMES[0].id;
    this.configs = Object.fromEntries(GAMES.map((g) => [g.id, defaultConfig(g)]));
    // juegos con temas elegibles: [{ name, icon, color, adult }]. Se recuerda la última elección
    // del anfitrión; la primera vez salen todos activos menos los +18.
    this.topics = {};
    for (const g of GAMES) {
      if (!g.topics || !g.topicKey) continue;
      try { this.topics[g.id] = g.topics(resources); } catch { continue; }
      const off = loadTopicsOff(g.id);
      this.configs[g.id][g.topicKey] = this.topics[g.id].filter((t) => (off ? !off.includes(t.name) : !t.adult)).map((t) => t.name);
    }
    this.game = null;
    this.results = null;
    this.rate = new Map();
    this.seq = 0;
  }

  now() { return Date.now(); }

  /** Devuelve el pid asignado o un error */
  join(token, rawName, rawAvatar) {
    const name = cleanName(rawName);
    const avatar = AVATARS.includes(Number(rawAvatar)) && rawAvatar !== null && rawAvatar !== '' ? Number(rawAvatar) : null;
    for (const p of this.players.values()) {
      if (p.token === token) {
        p.connected = true; p.name = name || p.name; p.away = false; p.avatar = avatar ?? p.avatar;
        this.game?.onJoin(p.pid);
        this.broadcast();
        return { pid: p.pid };
      }
    }
    if ([...this.players.values()].filter((p) => p.connected).length >= MAX_PLAYERS) return { error: 'La sala está llena (12 jugadores)' };
    const pid = 'p' + (++this.seq);
    this.players.set(pid, { pid, name: uniqueName(name || 'Jugador', this.players), avatar: avatar ?? AVATARS[this.seq % AVATARS.length], token, connected: true, away: false, joinedAt: this.now() });
    if (!this.hostId) this.hostId = pid;
    this.game?.onJoin(pid);
    this.broadcast();
    return { pid };
  }

  disconnect(pid) {
    const p = this.players.get(pid);
    if (!p) return;
    p.connected = false;
    // en el lobby, quien se va sin volver en un rato desaparece de la lista
    setTimeout(() => {
      if (!p.connected && this.phase === 'lobby') { this.players.delete(pid); this.broadcast(); }
    }, 15000);
    this.broadcast();
  }

  activePlayerIds() {
    return [...this.players.values()].filter((p) => p.connected).map((p) => p.pid);
  }

  message(pid, msg) {
    const p = this.players.get(pid);
    if (!p || !msg || typeof msg !== 'object') return;
    if (!this.allow(pid)) return;
    const isHost = pid === this.hostId;
    const now = this.now();
    switch (msg.t) {
      case 'action': {
        if (this.phase !== 'game' || !this.game) return;
        const res = this.game.onAction(pid, msg.payload, now) || {};
        if (res.reply) this.send(pid, { t: 'reply', ...res.reply });
        if (res.changed) this.broadcast();
        return;
      }
      case 'away':
        p.away = !!msg.v; this.broadcast(); return;
      case 'react':
        if (REACTION_IDS.includes(msg.e)) this.broadcastRaw({ t: 'react', pid, e: msg.e });
        return;
      case 'rename':
        if (this.phase === 'lobby') { p.name = uniqueName(cleanName(msg.name) || p.name, this.players, pid); this.broadcast(); }
        return;
    }
    if (!isHost) return;
    switch (msg.t) {
      case 'select': {
        const g = gameById(msg.gameId);
        if (g?.available && this.phase !== 'game') { this.gameId = g.id; this.broadcast(); }
        return;
      }
      case 'config': {
        const g = gameById(this.gameId);
        const field = g?.configSchema.find((f) => f.key === msg.key);
        if (field && field.options.some((o) => o.v === msg.value) && this.phase !== 'game') {
          this.configs[g.id][msg.key] = msg.value; this.broadcast();
        }
        return;
      }
      case 'topic': {
        const g = gameById(this.gameId);
        if (!this.topics[g?.id] || this.phase === 'game') return;
        const list = this.topics[g.id].map((t) => t.name);
        const cur = this.configs[g.id][g.topicKey];
        if (typeof msg.all === 'boolean') this.configs[g.id][g.topicKey] = msg.all ? [...list] : [];
        else if (list.includes(msg.name)) {
          const on = cur.includes(msg.name);
          this.configs[g.id][g.topicKey] = list.filter((c) => (c === msg.name ? !on : cur.includes(c)));
        } else return;
        saveTopicsOff(g.id, list.filter((n) => !this.configs[g.id][g.topicKey].includes(n)));
        this.broadcast(); return;
      }
      case 'start': return this.start(pid);
      case 'lobby':
        this.phase = 'lobby'; this.game = null; this.results = null;
        for (const [id, pl] of this.players) if (!pl.connected) this.players.delete(id);
        this.broadcast(); return;
    }
  }

  start(pid) {
    const g = gameById(this.gameId);
    if (!g?.available) return;
    const n = this.activePlayerIds().length;
    if (g.minPlayers && n < g.minPlayers) {
      if (pid) this.send(pid, { t: 'toast', msg: `${g.name} necesita al menos ${g.minPlayers} jugadores` });
      return;
    }
    if (g.topicKey && this.topics[g.id] && !this.configs[g.id][g.topicKey].length) {
      if (pid) this.send(pid, { t: 'toast', msg: 'Elige al menos un tema' });
      return;
    }
    this.results = null;
    this.game = g.create({
      config: { ...this.configs[g.id] },
      ...this.resources,
      now: this.now(),
      activePlayerIds: () => this.activePlayerIds(),
    });
    this.matchId = (this.matchId || 0) + 1;
    this.phase = 'game';
    this.broadcast();
  }

  tick() {
    if (this.phase !== 'game' || !this.game) return;
    const changed = this.game.onTick(this.now());
    if (this.game.isOver) {
      this.results = { gameId: this.gameId, ...this.game.getFinalResults() };
      this.phase = 'results';
      this.broadcast();
    } else if (changed) this.broadcast();
  }

  allow(pid) {
    const now = this.now();
    const r = this.rate.get(pid) || { t: now, n: 0 };
    if (now - r.t > 1000) { r.t = now; r.n = 0; }
    r.n++;
    this.rate.set(pid, r);
    return r.n <= 25;
  }

  roomState() {
    return {
      code: this.code,
      version: VERSION,
      hostId: this.hostId,
      phase: this.phase,
      gameId: this.gameId,
      matchId: this.matchId || 0,
      config: this.configs[this.gameId],
      topics: (this.phase !== 'game' && this.topics[this.gameId]) || null,
      players: [...this.players.values()].map(({ pid, name, avatar, connected, away }) => ({ pid, name, avatar, connected, away })),
      results: this.results,
    };
  }

  broadcast() {
    const room = this.roomState();
    const now = this.now();
    for (const p of this.players.values()) {
      if (!p.connected) continue;
      const game = this.phase === 'game' && this.game ? this.game.getStateForPlayer(p.pid) : null;
      this.send(p.pid, { t: 'state', now, you: p.pid, room, game });
    }
  }

  broadcastRaw(msg) {
    for (const p of this.players.values()) if (p.connected) this.send(p.pid, msg);
  }
}

// Se guardan los temas desmarcados (no los marcados) para que los temas nuevos salgan activos
const TOPICS_OFF = 'ward-temas-off-';
function loadTopicsOff(gameId) {
  try { const v = JSON.parse(localStorage.getItem(TOPICS_OFF + gameId)); return Array.isArray(v) ? v : null; } catch { return null; }
}
function saveTopicsOff(gameId, names) {
  try { localStorage.setItem(TOPICS_OFF + gameId, JSON.stringify(names)); } catch { /* sin almacenamiento: no pasa nada */ }
}

function cleanName(n) {
  return String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
}

function uniqueName(name, players, selfPid) {
  const taken = new Set([...players.values()].filter((p) => p.pid !== selfPid).map((p) => p.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) if (!taken.has(`${name} ${i}`.toLowerCase())) return `${name} ${i}`;
}
