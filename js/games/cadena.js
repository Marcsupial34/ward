// Cartucho "Cadena Mortal" (lado servidor: corre en el navegador del anfitrión).
// Cada palabra empieza por la última letra (o sílaba) de la anterior. Cada vuelta a la mesa
// se añade un mutador. Quien se queda sin tiempo pierde una vida; gana el último en pie.
import { normalize } from '../lexicon.js';

const INTRO_MS = 3000;
const FAIL_MS = 1800;
const MAX_MUTATORS = 3;

export default {
  id: 'cadena',
  name: 'Cadena Mortal',
  icon: 'link',
  color: '#e9b23f',
  tagline: 'Encadena palabras por la última letra o sílaba. Cada vuelta, una regla más.',
  howTo: [
    "Cada palabra tiene que empezar por la última letra (o sílaba) de la anterior.",
    "Tienes pocos segundos en tu turno: si fallas o se acaba el tiempo, pierdes una vida.",
    "Cada vuelta aparece una regla nueva: mínimo o máximo de letras, letra prohibida u obligatoria, cómo tiene que acabar…",
    "Las fichas se ponen en verde ✓ mientras escribes si cumples cada regla.",
    "No se pueden repetir palabras.",
    "Gana el último que quede con vida.",
  ],
  players: '2–8',
  duration: '~4 min',
  available: true,
  minPlayers: 1,
  configSchema: [
    { key: 'chain', label: 'Modo', options: [{ v: 1, label: 'Letra' }, { v: 2, label: 'Sílaba' }], default: 1 },
    { key: 'lives', label: 'Vidas', options: [{ v: 2, label: '2' }, { v: 3, label: '3' }, { v: 4, label: '4' }], default: 3 },
    { key: 'seconds', label: 'Tiempo', options: [{ v: 10, label: '10 s' }, { v: 7, label: '7 s' }, { v: 5, label: '5 s' }], default: 7 },
  ],
  create(ctx) { return new CadenaGame(ctx); },
};

/* ---------- Sílabas ---------- */
const V = 'aeiouáéíóúü';
const STRONG = 'aeoáéóíú'; // las débiles con tilde rompen el diptongo
const CLUSTERS = ['pr', 'br', 'tr', 'dr', 'cr', 'gr', 'fr', 'pl', 'bl', 'cl', 'gl', 'fl', 'ch', 'll', 'rr'];

/** Última sílaba de una palabra en minúsculas con tildes (aproximación fonológica del español) */
export function lastSyllable(word) {
  const w = String(word).toLowerCase();
  let end = w.length;
  let i = end - 1;
  while (i >= 0 && !V.includes(w[i])) i--; // coda
  if (i < 0) return w;
  let start = i; // núcleo: retrocede mientras sea diptongo/triptongo
  while (start > 0 && V.includes(w[start - 1])) {
    const a = w[start - 1], b = w[start];
    if (STRONG.includes(a) && STRONG.includes(b)) break; // hiato
    if ('íú'.includes(a) || 'íú'.includes(b)) break;
    start--;
  }
  // u muda de que/qui/gue/gui
  if (start > 0 && w[start] === 'u' && 'qg'.includes(w[start - 1]) && 'eiéí'.includes(w[start + 1] || '')) { /* forma parte del núcleo */ }
  let c = start; // ataque
  let cons = 0;
  while (c > 0 && !V.includes(w[c - 1])) { c--; cons++; }
  let onset = '';
  if (cons >= 2 && CLUSTERS.includes(w.slice(start - 2, start))) onset = w.slice(start - 2, start);
  else if (cons >= 1) onset = w[start - 1];
  if (onset === 'rr') onset = 'r';
  return onset + w.slice(start, end);
}

/* ---------- Mutadores ---------- */
const L = (k, v) => ({
  no: { id: `no${v.toUpperCase()}`, kind: 'no', v, text: `Sin la letra ${v.toUpperCase()}`, test: (w) => !w.includes(v), why: `No puede llevar la ${v.toUpperCase()}` },
  has: { id: `has${v.toUpperCase()}`, kind: 'has', v, text: `Debe llevar la ${v.toUpperCase()}`, test: (w) => w.includes(v), why: `Tiene que llevar la ${v.toUpperCase()}` },
  end: { id: `end${v.toUpperCase()}`, kind: 'end', v, text: `Acaba en ${v.toUpperCase()}`, test: (w) => w.endsWith(v), why: `Tiene que acabar en ${v.toUpperCase()}` },
}[k]);
const MUTATORS = [
  { id: 'min6', kind: 'min', v: 6, text: 'Mínimo 6 letras', test: (w) => w.length >= 6, why: 'Mínimo 6 letras' },
  { id: 'min7', kind: 'min', v: 7, text: 'Mínimo 7 letras', test: (w) => w.length >= 7, why: 'Mínimo 7 letras', after: 'min6' },
  { id: 'min8', kind: 'min', v: 8, text: 'Mínimo 8 letras', test: (w) => w.length >= 8, why: 'Mínimo 8 letras', after: 'min7' },
  { id: 'max5', kind: 'max', v: 5, text: 'Máximo 5 letras', test: (w) => w.length <= 5, why: 'Como mucho 5 letras' },
  { id: 'max6', kind: 'max', v: 6, text: 'Máximo 6 letras', test: (w) => w.length <= 6, why: 'Como mucho 6 letras' },
  ...['a', 'e', 'o', 'i', 'u', 's', 'r', 'n'].map((v) => L('no', v)),
  ...['r', 'l', 'n', 's', 't', 'c', 'm', 'p', 'd', 'b', 'g', 'u', 'i'].map((v) => L('has', v)),
  ...['a', 'o', 'e', 'r', 'n', 's'].map((v) => L('end', v)),
  { id: 'fast', kind: 'time', v: 5, text: 'Tiempo reducido a 5 s', time: 5 },
];
/** Dos reglas chocan si se contradicen o se pisan (misma letra, mín. con máx., dos finales…) */
function clash(a, b) {
  if (a.v === b.v && ['no', 'has', 'end'].includes(a.kind) && ['no', 'has', 'end'].includes(b.kind)) return true;
  const k = new Set([a.kind, b.kind]);
  if (k.has('min') && k.has('max')) return true;
  if (a.kind === b.kind && ['min', 'max', 'end', 'time'].includes(a.kind)) return true;
  if (a.kind === 'no' && b.kind === 'no' && 'aeiou'.includes(a.v) && 'aeiou'.includes(b.v)) return true; // dos vocales prohibidas, demasiado
  return false;
}

class CadenaGame {
  /** ctx: { config, lexicon, now, activePlayerIds() } */
  constructor(ctx) {
    this.ctx = ctx;
    this.lex = ctx.lexicon;
    this.syllableMode = ctx.config.chain === 2;
    this.baseSeconds = ctx.config.seconds;
    this.order = shuffle(ctx.activePlayerIds());
    this.lives = new Map(this.order.map((id) => [id, ctx.config.lives]));
    this.words = new Map(this.order.map((id) => [id, []]));
    this.used = new Set();
    this.eliminated = [];
    this.mutators = [];
    this.lapTurns = 0;
    this.laps = 0;
    this.chain = []; // últimas palabras de la cadena actual
    this.isOver = false;
    this.phase = 'intro';
    this.typing = '';
    this.last = null;
    this.current = this.order[0];
    this.newSeed();
    this.playStart = ctx.now + INTRO_MS;
    this.arm(this.playStart);
  }

  alive() { return this.order.filter((id) => this.lives.get(id) > 0); }

  /** Palabra de arranque común */
  newSeed() {
    let w;
    for (let i = 0; i < 50; i++) {
      const [n, r] = this.lex.all[Math.floor(Math.random() * Math.min(this.lex.rankedCount, 3000))];
      if (n.length >= 4 && r > 200) { w = n; break; }
    }
    w = w || 'palabra';
    this.used.add(w);
    this.chain = [{ pid: null, word: this.lex.pretty(w, w) }];
    this.setRequirement();
  }

  setRequirement() {
    const prev = this.chain[this.chain.length - 1].word;
    const norm = normalize(prev);
    let need = norm.slice(-1);
    let kind = 'letra';
    if (this.syllableMode) {
      const syl = normalize(lastSyllable(prev));
      if (syl && this.solutions(syl, 5) >= 5) { need = syl; kind = 'sílaba'; }
    }
    if (this.solutions(need, 1) === 0) { this.mutators = []; } // si los mutadores lo hacen imposible, se limpian
    this.need = need;
    this.needKind = kind;
  }

  solutions(prefix, limit) {
    let n = 0;
    for (const [w, r] of this.lex.all) {
      if (r === 0 || r > 30000) continue;
      if (w.startsWith(prefix) && !this.used.has(w) && this.mutators.every((m) => !m.test || m.test(w))) { if (++n >= limit) return n; }
    }
    return n;
  }

  seconds() { return this.mutators.some((m) => m.time) ? Math.min(this.baseSeconds, 5) : this.baseSeconds; }

  arm(now) { this.turnStart = now; this.deadline = now + this.seconds() * 1000; this.typing = ''; }

  nextAlive(after) {
    const i = this.order.indexOf(after);
    for (let k = 1; k <= this.order.length; k++) {
      const id = this.order[(i + k) % this.order.length];
      if (this.lives.get(id) > 0) return id;
    }
    return null;
  }

  advance(now, pid) {
    this.lapTurns++;
    if (this.lapTurns >= this.alive().length) { this.lapTurns = 0; this.laps++; this.addMutator(); }
    this.current = this.nextAlive(pid) ?? pid;
    this.arm(now);
  }

  addMutator() {
    const have = new Set(this.mutators.map((m) => m.id));
    const options = MUTATORS.filter((m) => !have.has(m.id) && (!m.after || have.has(m.after))
      && this.mutators.every((x) => !clash(x, m) || (m.after === x.id)));
    if (!options.length) return;
    const m = options[Math.floor(Math.random() * options.length)];
    if (m.after) this.mutators = this.mutators.filter((x) => x.id !== m.after);
    this.mutators.push(m);
    if (this.mutators.length > MAX_MUTATORS) this.mutators.shift();
    this.newMutator = m.id;
    this.setRequirement();
  }

  onJoin() { return true; }

  onAction(pid, payload, now) {
    if (this.phase !== 'play' || pid !== this.current) return { changed: false };
    if (payload?.type === 'typing') { this.typing = String(payload.text || '').slice(0, 30); return { changed: true }; }
    if (payload?.type !== 'submit') return { changed: false };
    const reply = (ok, msg) => ({ changed: true, reply: { ok, msg } });
    const typed = String(payload.word || '').slice(0, 30);
    const w = normalize(typed);
    this.typing = typed;
    if (w.length < 2) return reply(false, 'Demasiado corta');
    if (!w.startsWith(this.need)) return reply(false, `Tiene que empezar por ${this.need.toUpperCase()}`);
    if (w === this.need && this.needKind === 'sílaba') return reply(false, 'Tiene que ser más larga que la sílaba');
    for (const m of this.mutators) if (m.test && !m.test(w)) return reply(false, m.why);
    if (this.used.has(w)) return reply(false, 'Ya usada en esta partida');
    if (!this.lex.has(w)) return reply(false, 'No está en el diccionario');
    if (w.length >= 10 && now - this.turnStart < 500) return reply(false, 'Demasiado rápido: ¿eres un bot?');
    this.used.add(w);
    const word = this.lex.pretty(w, typed);
    this.words.get(pid).push(word);
    this.chain.push({ pid, word });
    if (this.chain.length > 8) this.chain.shift();
    this.last = { pid, word, ok: true };
    this.newMutator = null;
    this.advance(now, pid);
    this.setRequirement();
    return reply(true, '¡Bien!');
  }

  onTick(now) {
    if (this.isOver) return false;
    if (this.phase === 'intro' && now >= this.playStart) { this.phase = 'play'; this.arm(now); return true; }
    if (this.phase === 'play' && now >= this.deadline) {
      const pid = this.current;
      this.lives.set(pid, this.lives.get(pid) - 1);
      const out = this.lives.get(pid) <= 0;
      if (out) this.eliminated.push(pid);
      this.last = { pid, fail: true, need: this.need, out };
      const alive = this.alive();
      this.finishing = alive.length === 0 || (this.order.length > 1 && alive.length <= 1);
      this.phase = 'fail';
      this.failEnd = now + FAIL_MS;
      return true;
    }
    if (this.phase === 'fail' && now >= this.failEnd) {
      if (this.finishing) { this.isOver = true; this.phase = 'over'; return true; }
      this.phase = 'play';
      this.newMutator = null;
      const pid = this.current;
      this.newSeed(); // la cadena se rompe: palabra nueva para seguir
      this.advance(now, pid);
      return true;
    }
    return false;
  }

  getStateForPlayer() {
    return {
      phase: this.phase,
      playStart: this.playStart, turnStart: this.turnStart, deadline: this.deadline,
      current: this.current,
      need: this.need, needKind: this.needKind,
      chain: this.chain,
      mutators: this.mutators.map(({ id, kind, v, text }) => ({ id, kind, v, text })),
      newMutator: this.newMutator,
      typing: this.typing,
      last: this.last,
      laps: this.laps,
      players: this.order.map((id) => ({ pid: id, lives: this.lives.get(id), words: this.words.get(id).length })),
      playing: true,
    };
  }

  getFinalResults() {
    const placing = [...this.alive(), ...[...this.eliminated].reverse()];
    const ranking = placing.map((pid) => ({ pid, score: this.words.get(pid).length }));
    const all = [...this.words.entries()].flatMap(([pid, ws]) => ws.map((w) => ({ pid, w })));
    const longest = all.sort((a, b) => normalize(b.w).length - normalize(a.w).length)[0];
    const awards = [];
    if (placing[0]) awards.push({ pid: placing[0], title: 'Último eslabón', detail: `sobrevivió ${this.laps} vuelta${this.laps === 1 ? '' : 's'}` });
    if (longest) awards.push({ pid: longest.pid, title: 'Palabra más larga', detail: `«${longest.w}»` });
    return { ranking, awards, scoreLabel: 'palabras' };
  }
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
