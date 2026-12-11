// Cartucho "Bomba de Sílabas" (lado servidor: corre en el navegador del anfitrión).
// Turnos alrededor de la mesa: quien tiene la bomba escribe una palabra que contenga la
// sílaba antes de que explote (mecha oculta que se acorta). 3 vidas; usar las 21 letras da +1.
import { normalize } from '../lexicon.js';

const INTRO_MS = 3000;
const BOOM_MS = 1800;
const MAX_LIVES = 4;
export const PANEL = 'abcdefghijlmnopqrstuv'.split(''); // 21 letras comunes

export default {
  id: 'bomba',
  name: 'Bomba de Sílabas',
  icon: 'bomb',
  color: '#ef6b6b',
  tagline: 'Escribe una palabra con la sílaba antes de que explote. Nadie sabe cuándo.',
  howTo: [
    "La bomba pasa de jugador en jugador con una sílaba en el centro.",
    "En tu turno escribe una palabra que contenga esa sílaba y pulsa Enter.",
    "Si aciertas, la bomba pasa al siguiente. Nadie sabe cuándo explota.",
    "Si te explota en las manos, pierdes una vida.",
    "Usa todas las letras del panel con tus palabras y ganas una vida extra.",
    "Gana el último que quede con vida.",
  ],
  players: '2–10',
  duration: '~4 min',
  available: true,
  minPlayers: 1,
  configSchema: [
    { key: 'lives', label: 'Vidas', options: [{ v: 2, label: '2' }, { v: 3, label: '3' }, { v: 4, label: '4' }], default: 3 },
    { key: 'pace', label: 'Ritmo', options: [{ v: 1, label: 'Relajado' }, { v: 2, label: 'Normal' }, { v: 3, label: 'Turbo' }], default: 2 },
  ],
  create(ctx) { return new BombaGame(ctx); },
};

// mecha: de max a min segundos según avanza la partida
const FUSES = { 1: [12, 6], 2: [9, 4.5], 3: [6, 3] };

/** Sílabas con cientos de soluciones comunes, de fáciles a difíciles */
function syllablePool(lexicon) {
  if (lexicon._sylPool) return lexicon._sylPool;
  const counts = new Map();
  for (const [w, rank] of lexicon.all) {
    if (rank === 0 || rank > 20000) continue;
    const seen = new Set();
    for (const n of [2, 3, 4]) for (let i = 0; i + n <= w.length; i++) seen.add(w.slice(i, i + n));
    for (const s of seen) counts.set(s, (counts.get(s) || 0) + 1);
  }
  const easy = [], medium = [], hard = [];
  for (const [s, c] of counts) {
    if (s.length === 2 && c >= 700) easy.push(s);
    else if (s.length === 3 && c >= 250) easy.push(s);
    else if (s.length === 2 && c >= 250) medium.push(s);
    else if (s.length === 3 && c >= 90) medium.push(s);
    else if (s.length === 4 && c >= 60) hard.push(s);
    else if (s.length < 4 && c >= 40) hard.push(s);
  }
  lexicon._sylPool = { easy, medium, hard };
  return lexicon._sylPool;
}

class BombaGame {
  /** ctx: { config, lexicon, now, activePlayerIds() } */
  constructor(ctx) {
    this.ctx = ctx;
    this.lex = ctx.lexicon;
    this.pool = syllablePool(this.lex);
    this.fuse = FUSES[ctx.config.pace] || FUSES[2];
    this.order = shuffle(ctx.activePlayerIds());
    this.lives = new Map(this.order.map((id) => [id, ctx.config.lives]));
    this.letters = new Map(this.order.map((id) => [id, new Set()]));
    this.words = new Map(this.order.map((id) => [id, []]));
    this.used = new Set();
    this.eliminated = []; // por orden de eliminación
    this.turns = 0;
    this.isOver = false;
    this.phase = 'intro';
    this.turnIdx = 0;
    this.typing = '';
    this.last = null; // { pid, word, ok } o { pid, boom: true }
    this.playStart = ctx.now + INTRO_MS;
    this.newTurn(this.playStart, this.order[0]);
  }

  alive() { return this.order.filter((id) => this.lives.get(id) > 0); }

  pickSyllable() {
    const t = this.turns;
    const bucket = t < 6 ? this.pool.easy : t < 18 ? (Math.random() < 0.6 ? this.pool.medium : this.pool.easy) : (Math.random() < 0.5 ? this.pool.hard : this.pool.medium);
    const list = bucket.length ? bucket : this.pool.easy;
    // nunca la misma sílaba dos veces en una partida (mientras queden)
    this.usedSyl ??= new Set();
    let s;
    for (let i = 0; i < 40; i++) { s = list[Math.floor(Math.random() * list.length)]; if (!this.usedSyl.has(s)) break; }
    this.usedSyl.add(s);
    return s;
  }

  newTurn(now, pid) {
    this.current = pid;
    this.syllable = this.pickSyllable();
    this.typing = '';
    this.armFuse(now);
  }

  armFuse(now) {
    this.turnStart = now;
    const [max, min] = this.fuse;
    const base = Math.max(min, max - this.turns * 0.25);
    this.explodeAt = now + base * (0.75 + Math.random() * 0.5) * 1000; // oculto para los jugadores
  }

  nextAlive(after) {
    const alive = this.alive();
    if (!alive.length) return null;
    const i = this.order.indexOf(after);
    for (let k = 1; k <= this.order.length; k++) {
      const id = this.order[(i + k) % this.order.length];
      if (this.lives.get(id) > 0) return id;
    }
    return alive[0];
  }

  onJoin() { return true; } // quien entra tarde mira y juega la siguiente

  onAction(pid, payload, now) {
    if (this.phase !== 'play' || pid !== this.current) return { changed: false };
    if (payload?.type === 'typing') {
      this.typing = String(payload.text || '').slice(0, 30);
      return { changed: true };
    }
    if (payload?.type !== 'submit') return { changed: false };
    const reply = (ok, msg) => ({ changed: true, reply: { ok, msg } });
    const typed = String(payload.word || '').slice(0, 30);
    const w = normalize(typed);
    this.typing = typed;
    if (w.length < 3) return reply(false, 'Mínimo 3 letras');
    if (!w.includes(this.syllable)) return reply(false, `No contiene ${this.syllable.toUpperCase()}`);
    if (this.used.has(w)) return reply(false, 'Ya usada en esta partida');
    if (!this.lex.has(w)) return reply(false, 'No está en el diccionario');
    if (w.length >= 10 && now - this.turnStart < 500) return reply(false, 'Demasiado rápido: ¿eres un bot?');
    this.used.add(w);
    const word = this.lex.pretty(w, typed);
    this.words.get(pid).push(word);
    let bonus = false;
    const set = this.letters.get(pid);
    for (const ch of w) if (PANEL.includes(ch)) set.add(ch);
    if (set.size === PANEL.length) {
      set.clear();
      if (this.lives.get(pid) < MAX_LIVES) { this.lives.set(pid, this.lives.get(pid) + 1); bonus = true; }
    }
    this.last = { pid, word, syllable: this.syllable, bonus };
    this.turns++;
    this.newTurn(now, this.nextAlive(pid));
    return reply(true, bonus ? '¡Abecedario completo! +1 vida' : '¡Bien!');
  }

  onTick(now) {
    if (this.isOver) return false;
    if (this.phase === 'intro' && now >= this.playStart) { this.phase = 'play'; this.armFuse(now); return true; }
    if (this.phase === 'play' && now >= this.explodeAt) {
      const pid = this.current;
      this.lives.set(pid, this.lives.get(pid) - 1);
      if (this.lives.get(pid) <= 0) this.eliminated.push(pid);
      this.last = { pid, boom: true, syllable: this.syllable, out: this.lives.get(pid) <= 0 };
      this.turns++;
      const alive = this.alive();
      if (alive.length === 0 || (this.order.length > 1 && alive.length <= 1)) {
        this.phase = 'boom'; this.boomEnd = now + BOOM_MS; this.finishing = true; return true;
      }
      this.phase = 'boom';
      this.boomEnd = now + BOOM_MS;
      this.after = this.lives.get(pid) > 0 ? pid : this.nextAlive(pid); // quien falla vuelve a intentarlo con otra sílaba
      return true;
    }
    if (this.phase === 'boom' && now >= this.boomEnd) {
      if (this.finishing) { this.isOver = true; this.phase = 'over'; return true; }
      this.phase = 'play';
      this.newTurn(now, this.after);
      return true;
    }
    return false;
  }

  getStateForPlayer(pid) {
    return {
      phase: this.phase,
      playStart: this.playStart,
      turnStart: this.turnStart,
      current: this.current,
      syllable: this.syllable,
      typing: this.typing,
      last: this.last,
      players: this.order.map((id) => ({ pid: id, lives: this.lives.get(id), words: this.words.get(id).length })),
      myLetters: this.letters.has(pid) ? [...this.letters.get(pid)] : null,
      // la hora de la explosión nunca sale del anfitrión
    };
  }

  getFinalResults() {
    const alive = this.alive();
    const placing = [...alive, ...[...this.eliminated].reverse()];
    const ranking = placing.map((pid) => ({ pid, score: this.words.get(pid).length }));
    const allWords = [...this.words.entries()].flatMap(([pid, ws]) => ws.map((w) => ({ pid, w })));
    const longest = allWords.sort((a, b) => normalize(b.w).length - normalize(a.w).length)[0];
    const awards = [];
    if (placing[0]) awards.push({ pid: placing[0], title: 'Superviviente', detail: `${this.lives.get(placing[0])} vida${this.lives.get(placing[0]) === 1 ? '' : 's'} restante${this.lives.get(placing[0]) === 1 ? '' : 's'}` });
    if (longest) awards.push({ pid: longest.pid, title: 'Palabra más larga', detail: `«${longest.w}»` });
    const most = [...this.words.entries()].sort((a, b) => b[1].length - a[1].length)[0];
    if (most && most[1].length) awards.push({ pid: most[0], title: 'Ametralladora', detail: `${most[1].length} palabras` });
    return { ranking, awards, scoreLabel: 'palabras' };
  }
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
