// Cartucho "Regla Rara" (lado servidor: corre en el navegador del anfitrión).
// Implementa la interfaz de cartucho de js/games/index.js.
import { isRecent, markUsed } from './recent.js';
import { normalize } from '../lexicon.js';
import { generateRule, ruleTest } from './regla-rules.js';

const INTRO_MS = 3500;
const REVEAL_MS = 8000;
const SPEED_BONUS = 5;
const MIN_HUMAN_MS = 400; // anti-bot: palabra larga en menos de 400 ms

export default {
  id: 'regla',
  name: 'Regla Rara',
  icon: 'letters',
  color: '#25b5c9',
  tagline: 'Una regla de letras («contiene BR», «acaba en O»…): la palabra más rara que la cumpla gana.',
  howTo: [
    "Sale una regla de letras: «contiene BR», «acaba en O», «sin la letra E»…",
    "Escribe UNA palabra que la cumpla antes de que acabe el tiempo.",
    "Cuanto más rara sea la palabra, más puntos: cuanto menos se usa, mejor.",
    "Si otro jugador pone la misma, no vale para ninguno.",
  ],
  players: '2–12',
  duration: '~4 min',
  available: true,
  minPlayers: 1,
  configSchema: [
    { key: 'rounds', label: 'Rondas', options: [{ v: 3, label: '3' }, { v: 5, label: '5' }, { v: 7, label: '7' }], default: 5 },
    { key: 'seconds', label: 'Ritmo', options: [{ v: 20, label: 'Relajado' }, { v: 12, label: 'Normal' }, { v: 8, label: 'Turbo' }], default: 12 },
  ],
  create(ctx) { return new ReglaGame(ctx); },
};

class ReglaGame {
  /** ctx: { config, lexicon, now, activePlayerIds: () => string[] } */
  constructor(ctx) {
    this.ctx = ctx;
    this.lex = ctx.lexicon;
    this.rounds = ctx.config.rounds;
    this.seconds = ctx.config.seconds;
    this.scores = new Map();
    this.history = []; // resumen de cada ronda
    this.usedTypes = [];
    this.round = 0;
    this.isOver = false;
    for (const id of ctx.activePlayerIds()) this.scores.set(id, 0);
    this.startRound(ctx.now);
  }

  startRound(now) {
    this.round++;
    const rule = generateRule(this.lex.all, Math.random, this.usedTypes.slice(-3), (t) => isRecent('regla', t, 60));
    markUsed('regla', [rule.text], 200);
    this.usedTypes.push(rule.type);
    this.rule = { type: rule.type, p: rule.p, text: rule.text };
    this.phase = 'intro';
    this.playStart = now + INTRO_MS;
    this.deadline = this.playStart + this.seconds * 1000;
    this.subs = new Map(); // pid -> { word, norm, at }
    this.reveal = null;
  }

  onJoin(pid) { if (!this.scores.has(pid)) this.scores.set(pid, 0); return true; }

  onAction(pid, payload, now) {
    if (payload?.type !== 'submit') return { changed: false };
    const reply = (ok, msg) => ({ changed: ok, reply: { ok, msg } });
    if (this.phase !== 'play' || now > this.deadline + 300) return reply(false, 'Fuera de tiempo');
    if (this.subs.has(pid)) return reply(false, 'Ya enviaste tu palabra');
    const typed = String(payload.word || '').slice(0, 40);
    const norm = normalize(typed);
    if (norm.length < 2) return reply(false, 'Demasiado corta');
    if (!ruleTest(this.rule, norm)) return reply(false, 'No cumple la regla');
    if (!this.lex.has(norm)) return reply(false, 'No está en el diccionario');
    if (norm.length >= 8 && now - this.playStart < MIN_HUMAN_MS) return reply(false, 'Demasiado rápido: ¿eres un bot?');
    this.onJoin(pid);
    this.subs.set(pid, { word: this.lex.pretty(norm, typed), norm, at: now - this.playStart });
    const active = this.ctx.activePlayerIds();
    if (active.every((id) => this.subs.has(id))) this.deadline = Math.min(this.deadline, now + 600);
    return { changed: true, reply: { ok: true, msg: '¡Enviada!' } };
  }

  onTick(now) {
    if (this.isOver) return false;
    if (this.phase === 'intro' && now >= this.playStart) { this.phase = 'play'; return true; }
    if (this.phase === 'play' && now >= this.deadline) { this.score(now); return true; }
    if (this.phase === 'reveal' && now >= this.revealEnd) {
      if (this.round >= this.rounds) { this.isOver = true; this.phase = 'over'; }
      else this.startRound(now);
      return true;
    }
    return false;
  }

  score(now) {
    const byNorm = new Map();
    for (const [pid, s] of this.subs) {
      if (!byNorm.has(s.norm)) byNorm.set(s.norm, []);
      byNorm.get(s.norm).push(pid);
    }
    const entries = [];
    for (const [pid, s] of this.subs) {
      const rarity = this.lex.rarity(s.norm);
      const collided = byNorm.get(s.norm).length > 1;
      entries.push({ pid, word: s.word, at: s.at, rarity, collided, bonus: 0, points: collided ? 0 : rarity });
    }
    const fastest = entries.filter((e) => !e.collided && e.rarity > 50).sort((a, b) => a.at - b.at)[0];
    if (fastest && entries.filter((e) => !e.collided).length > 1) { fastest.bonus = SPEED_BONUS; fastest.points += SPEED_BONUS; }
    for (const e of entries) this.scores.set(e.pid, (this.scores.get(e.pid) || 0) + e.points);
    entries.sort((a, b) => b.points - a.points || a.at - b.at);
    const best = entries.filter((e) => !e.collided)[0] || null;
    this.reveal = { entries, bestPid: best?.pid ?? null, empty: [...this.scores.keys()].filter((id) => !this.subs.has(id)) };
    this.history.push({ round: this.round, rule: this.rule.text, entries });
    this.phase = 'reveal';
    this.revealEnd = now + REVEAL_MS;
  }

  getStateForPlayer(pid) {
    const base = {
      round: this.round, rounds: this.rounds, phase: this.phase, rule: this.rule,
      playStart: this.playStart, deadline: this.deadline, revealEnd: this.revealEnd,
      scores: Object.fromEntries(this.scores),
    };
    if (this.phase === 'reveal' || this.phase === 'over') return { ...base, reveal: this.reveal };
    // Durante la ronda nadie ve las palabras de los demás, solo quién ya envió
    return { ...base, submitted: [...this.subs.keys()], mine: this.subs.get(pid)?.word ?? null };
  }

  getFinalResults() {
    const ranking = [...this.scores.entries()].map(([pid, score]) => ({ pid, score })).sort((a, b) => b.score - a.score);
    const all = this.history.flatMap((h) => h.entries);
    const rarest = all.filter((e) => !e.collided).sort((a, b) => b.rarity - a.rarity)[0] || null;
    const clashes = new Map();
    for (const e of all) if (e.collided) clashes.set(e.pid, (clashes.get(e.pid) || 0) + 1);
    const topClash = [...clashes.entries()].sort((a, b) => b[1] - a[1])[0];
    const fast = all.filter((e) => !e.collided).sort((a, b) => a.at - b.at)[0];
    const awards = [];
    if (rarest) awards.push({ pid: rarest.pid, title: 'Diccionario viviente', detail: `«${rarest.word}» (${rarest.rarity}/100)` });
    if (fast) awards.push({ pid: fast.pid, title: 'Más rápido', detail: `«${fast.word}» en ${(fast.at / 1000).toFixed(1)} s` });
    if (topClash) awards.push({ pid: topClash[0], title: 'Mente colmena', detail: `${topClash[1]} choque${topClash[1] > 1 ? 's' : ''}` });
    return { ranking, awards, history: this.history.map((h) => ({ round: h.round, rule: h.rule })) };
  }
}
