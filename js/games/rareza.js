// Cartucho "Rareza Extrema" por temas (lado servidor: corre en el navegador del anfitrión).
// Sale un tema («Animales ovíparos») y gana más quien diga la respuesta válida más rara.
// Las respuestas que no están en la lista se someten a votación del resto.
import { freshOrder, markUsed } from './recent.js';
import { normalize } from '../lexicon.js';

const INTRO_MS = 3500;
const VOTE_MS = 12000;
const REVEAL_MS = 9000;
const SPEED_BONUS = 5;
const MIN_HUMAN_MS = 400;

export default {
  id: 'rareza',
  name: 'Rareza Extrema',
  icon: 'gem',
  color: '#8b7cf6',
  tagline: 'Sale un tema: di la respuesta más rara. Si alguien dice la misma, ambas valen 0.',
  howTo: [
    "Sale un tema, por ejemplo «animales ovíparos» o «nombres de mujer».",
    "Escribe la respuesta válida más rara que se te ocurra antes de que acabe el tiempo.",
    "Cuanto más rara, más puntos: «paloma» da poco, «ornitorrinco» da muchísimo.",
    "Si otro jugador pone lo mismo, chocáis y los dos sacáis 0.",
    "Si tu respuesta no está en la lista, puedes forzarla y el grupo vota si vale.",
    "La respuesta rara más rápida de la ronda gana +5 de bonus.",
  ],
  players: '2–12',
  duration: '~5 min',
  available: true,
  minPlayers: 1,
  needs: ['temas'],
  configSchema: [
    { key: 'rounds', label: 'Rondas', options: [{ v: 3, label: '3' }, { v: 5, label: '5' }, { v: 7, label: '7' }], default: 5 },
    { key: 'seconds', label: 'Ritmo', options: [{ v: 25, label: 'Relajado' }, { v: 15, label: 'Normal' }, { v: 10, label: 'Turbo' }], default: 15 },
  ],
  create(ctx) { return new RarezaGame(ctx); },
};

/** Índice de un tema: clave normalizada -> posición de la respuesta */
function indexCategory(cat) {
  if (cat._index) return cat._index;
  const idx = new Map();
  cat.items.forEach((it, i) => it.k.forEach((k) => { if (!idx.has(k)) idx.set(k, i); }));
  cat._index = idx;
  cat._keys = [...idx.keys()];
  return idx;
}

function lev1(a, b) {
  // ¿distancia de edición <= 1?
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}

/** Busca la respuesta en el tema: exacta, plural, género y una errata. Devuelve índice o -1 */
export function matchAnswer(cat, typed) {
  const idx = indexCategory(cat);
  const k = normalize(typed);
  if (k.length < 2) return -1;
  const tries = [k];
  if (k.endsWith('es')) tries.push(k.slice(0, -2));
  if (k.endsWith('s')) tries.push(k.slice(0, -1));
  if (k.endsWith('a')) tries.push(k.slice(0, -1) + 'o');
  if (k.endsWith('o')) tries.push(k.slice(0, -1) + 'a');
  for (const t of tries) if (idx.has(t)) return idx.get(t);
  if (k.length >= 6) {
    const hits = new Set(cat._keys.filter((key) => key.length >= 5 && lev1(k, key)).map((key) => idx.get(key)));
    if (hits.size === 1) return [...hits][0];
  }
  return -1;
}

class RarezaGame {
  /** ctx: { config, lexicon, temas, now, activePlayerIds() } */
  constructor(ctx) {
    this.ctx = ctx;
    this.cats = ctx.temas.cats;
    this.rounds = ctx.config.rounds;
    this.seconds = ctx.config.seconds;
    this.scores = new Map();
    this.history = [];
    this.round = 0;
    this.isOver = false;
    // primero los temas que no han salido en partidas recientes de este anfitrión
    this.order = freshOrder('rareza', this.cats.map((_, i) => i), (i) => this.cats[i].id);
    for (const id of ctx.activePlayerIds()) this.scores.set(id, 0);
    this.startRound(ctx.now);
  }

  startRound(now) {
    this.round++;
    this.cat = this.cats[this.order[(this.round - 1) % this.order.length]];
    markUsed('rareza', [this.cat.id], 80);
    this.rule = { text: this.cat.name, emoji: this.cat.emoji };
    this.phase = 'intro';
    this.playStart = now + INTRO_MS;
    this.deadline = this.playStart + this.seconds * 1000;
    this.subs = new Map(); // pid -> { word, key, at, status: ok|pending, item? }
    this.votes = new Map(); // autor -> Map(votante -> bool)
    this.reveal = null;
  }

  onJoin(pid) { if (!this.scores.has(pid)) this.scores.set(pid, 0); return true; }

  onAction(pid, payload, now) {
    if (payload?.type === 'vote') return this.onVote(pid, payload, now);
    if (payload?.type !== 'submit') return { changed: false };
    const reply = (ok, msg, code) => ({ changed: ok, reply: { ok, msg, code } });
    if (this.phase !== 'play' || now > this.deadline + 300) return reply(false, 'Fuera de tiempo');
    if (this.subs.has(pid)) return reply(false, 'Ya enviaste tu respuesta');
    const typed = String(payload.word || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    const key = normalize(typed);
    if (key.length < 2) return reply(false, 'Demasiado corta');
    if (key.length >= 8 && now - this.playStart < MIN_HUMAN_MS) return reply(false, 'Demasiado rápido: ¿eres un bot?');
    const i = matchAnswer(this.cat, typed);
    this.onJoin(pid);
    if (i >= 0) {
      const item = this.cat.items[i];
      this.subs.set(pid, { word: item.d, key: 'i' + i, at: now - this.playStart, status: 'ok', rarity: item.r });
    } else if (payload.force) {
      this.subs.set(pid, { word: typed.toLowerCase(), key: 'u' + key, at: now - this.playStart, status: 'pending' });
    } else {
      return reply(false, `«${typed}» no está en mi lista de «${this.cat.name}».`, 'unknown');
    }
    const active = this.ctx.activePlayerIds();
    if (active.every((id) => this.subs.has(id))) this.deadline = Math.min(this.deadline, now + 600);
    return { changed: true, reply: { ok: true, msg: this.subs.get(pid).status === 'ok' ? '¡Enviada!' : 'Enviada: la votarán los demás' } };
  }

  pendingAuthors() {
    return [...this.subs.entries()].filter(([, s]) => s.status === 'pending').map(([pid]) => pid);
  }

  voters(author) { return this.ctx.activePlayerIds().filter((id) => id !== author); }

  onVote(pid, { target, v }, now) {
    if (this.phase !== 'vote' || target === pid || !this.votes.has(target)) return { changed: false };
    this.votes.get(target).set(pid, !!v);
    const done = this.pendingAuthors().every((a) => this.voters(a).every((id) => this.votes.get(a).has(id)));
    if (done) this.voteEnd = Math.min(this.voteEnd, now + 500);
    return { changed: true };
  }

  onTick(now) {
    if (this.isOver) return false;
    if (this.phase === 'intro' && now >= this.playStart) { this.phase = 'play'; return true; }
    if (this.phase === 'play' && now >= this.deadline) {
      const pending = this.pendingAuthors().filter((a) => this.voters(a).length > 0);
      if (pending.length) {
        this.phase = 'vote';
        this.voteEnd = now + VOTE_MS;
        for (const a of pending) this.votes.set(a, new Map());
        return true;
      }
      this.score(now);
      return true;
    }
    if (this.phase === 'vote' && now >= this.voteEnd) { this.score(now); return true; }
    if (this.phase === 'reveal' && now >= this.revealEnd) {
      if (this.round >= this.rounds) { this.isOver = true; this.phase = 'over'; }
      else this.startRound(now);
      return true;
    }
    return false;
  }

  /** Rareza de una respuesta aceptada por votación (no está en la lista) */
  rarityForUnknown(key) {
    const lex = this.ctx.lexicon;
    if (lex?.has(key)) return Math.max(40, Math.min(95, lex.rarity(key)));
    return 80;
  }

  score(now) {
    // resolver votaciones: se acepta si hay al menos tantos síes como noes
    for (const [pid, s] of this.subs) {
      if (s.status !== 'pending') continue;
      const v = this.votes.get(pid);
      const yes = v ? [...v.values()].filter(Boolean).length : 0;
      const no = v ? v.size - yes : 0;
      s.votes = { yes, no };
      if (yes >= no) { s.status = 'accepted'; s.rarity = this.rarityForUnknown(s.key.slice(1)); }
      else { s.status = 'rejected'; s.rarity = 0; }
    }
    const byKey = new Map();
    for (const [pid, s] of this.subs) {
      if (s.status === 'rejected') continue;
      if (!byKey.has(s.key)) byKey.set(s.key, []);
      byKey.get(s.key).push(pid);
    }
    const entries = [];
    for (const [pid, s] of this.subs) {
      const valid = s.status !== 'rejected';
      const collided = valid && byKey.get(s.key).length > 1;
      entries.push({ pid, word: s.word, at: s.at, rarity: s.rarity, status: s.status, votes: s.votes || null,
        collided, bonus: 0, points: valid && !collided ? s.rarity : 0 });
    }
    const scoring = entries.filter((e) => e.points > 0);
    const fastest = scoring.filter((e) => e.rarity > 50).sort((a, b) => a.at - b.at)[0];
    if (fastest && scoring.length > 1) { fastest.bonus = SPEED_BONUS; fastest.points += SPEED_BONUS; }
    for (const e of entries) this.scores.set(e.pid, (this.scores.get(e.pid) || 0) + e.points);
    entries.sort((a, b) => b.points - a.points || a.at - b.at);
    const best = entries.filter((e) => e.points > 0)[0] || null;
    // ideas raras que nadie dijo
    const said = new Set([...this.subs.values()].map((s) => s.key));
    const ideas = shuffle(this.cat.items.map((it, i) => ({ ...it, i })).filter((it) => it.r >= 80 && !said.has('i' + it.i)))
      .slice(0, 3).map((it) => ({ word: it.d, rarity: it.r }));
    this.reveal = { entries, bestPid: best?.pid ?? null, empty: [...this.scores.keys()].filter((id) => !this.subs.has(id)), ideas };
    this.history.push({ round: this.round, rule: this.cat.name, entries });
    this.phase = 'reveal';
    this.revealEnd = now + REVEAL_MS;
  }

  getStateForPlayer(pid) {
    const base = {
      round: this.round, rounds: this.rounds, phase: this.phase, rule: this.rule,
      playStart: this.playStart, deadline: this.deadline, voteEnd: this.voteEnd, revealEnd: this.revealEnd,
      scores: Object.fromEntries(this.scores),
    };
    if (this.phase === 'reveal' || this.phase === 'over') return { ...base, reveal: this.reveal };
    if (this.phase === 'vote') {
      const pending = [...this.votes.keys()].map((author) => ({
        author, word: this.subs.get(author).word,
        myVote: this.votes.get(author).has(pid) ? this.votes.get(author).get(pid) : null,
        count: this.votes.get(author).size, needed: this.voters(author).length,
      }));
      return { ...base, pending, mine: this.subs.get(pid)?.word ?? null };
    }
    // durante la ronda nadie ve las respuestas de los demás
    return { ...base, submitted: [...this.subs.keys()], mine: this.subs.get(pid)?.word ?? null };
  }

  getFinalResults() {
    const ranking = [...this.scores.entries()].map(([pid, score]) => ({ pid, score })).sort((a, b) => b.score - a.score);
    const all = this.history.flatMap((h) => h.entries);
    const valid = all.filter((e) => e.points > 0);
    const rarest = [...valid].sort((a, b) => b.rarity - a.rarity)[0];
    const fast = [...valid].sort((a, b) => a.at - b.at)[0];
    const clashes = new Map();
    for (const e of all) if (e.collided) clashes.set(e.pid, (clashes.get(e.pid) || 0) + 1);
    const topClash = [...clashes.entries()].sort((a, b) => b[1] - a[1])[0];
    const sneaky = all.filter((e) => e.status === 'accepted').sort((a, b) => b.points - a.points)[0];
    const awards = [];
    if (rarest) awards.push({ pid: rarest.pid, title: 'Diccionario viviente', detail: `«${rarest.word}» (${rarest.rarity}/100)` });
    if (fast) awards.push({ pid: fast.pid, title: 'Más rápido', detail: `«${fast.word}» en ${(fast.at / 1000).toFixed(1)} s` });
    if (sneaky) awards.push({ pid: sneaky.pid, title: 'Abogado del diablo', detail: `coló «${sneaky.word}» por votación` });
    if (topClash) awards.push({ pid: topClash[0], title: 'Mente colmena', detail: `${topClash[1]} choque${topClash[1] > 1 ? 's' : ''}` });
    return { ranking, awards };
  }
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
