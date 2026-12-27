// Cartucho "Cadena Mortal" (lado servidor: corre en el navegador del anfitrión).
// Cada palabra empieza por la última letra (o sílaba) de la anterior, y la propia palabra
// fastidia al siguiente: si es larga le quita tiempo y si repite mucho una letra se la prohíbe.
// Quien se queda sin tiempo pierde una vida; gana el último en pie.
import { normalize } from '../lexicon.js';

const INTRO_MS = 3000;
const FAIL_MS = 1800;
const SHOW_MS = 900; // la palabra se luce en pantalla antes de que corra el reloj del siguiente
const MIN_SECONDS = 3;
const FREE_LETTERS = 6; // a partir de aquí, cada letra quita medio segundo al siguiente
const MAX_STEAL = 3;
const BAN_REPEATS = 3;

export default {
  id: 'cadena',
  name: 'Cadena Mortal',
  icon: 'link',
  color: '#0b7d8f',
  tagline: 'Encadena palabras por la última letra y fastidia al siguiente con la tuya.',
  howTo: [
    "Cada palabra tiene que empezar por la última letra (o sílaba) de la anterior.",
    "Tu palabra fastidia al siguiente: desde la séptima letra, cada letra le quita medio segundo (3 como mucho).",
    "Si repites una letra tres veces o más, se la prohíbes. Con «civilización», el siguiente no puede usar la I.",
    "Si se te acaba el tiempo, pierdes una vida. A medida que avanza la partida hay un poco menos de tiempo.",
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

/* ---------- Fastidiar al siguiente ---------- */
/**
 * Lo que una palabra le hace al siguiente: { steal: segundos que le quita, ban: letra que le prohíbe o null }.
 * La vista también la usa para enseñar el efecto mientras se escribe.
 */
export function attack(word, syllableMode = false) {
  const w = normalize(word);
  const steal = Math.min(MAX_STEAL, Math.max(0, w.length - FREE_LETTERS) * 0.5);
  // nunca se prohíbe el final de la palabra: es justo por donde tiene que empezar el siguiente
  const tail = syllableMode ? normalize(lastSyllable(w)) : w.slice(-1);
  let ban = null, most = BAN_REPEATS - 1;
  for (const l of new Set(w)) {
    const n = w.split(l).length - 1;
    if (n > most && !tail.includes(l)) { ban = l; most = n; }
  }
  return { steal, ban };
}

const NO_TRAP = { by: null, steal: 0, ban: null };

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
    this.trap = NO_TRAP; // con qué ha fastidiado la última palabra: { by, steal, ban }
    this.victims = new Map(); // pid -> a cuántos ha hecho fallar
    this.lapTurns = 0;
    this.laps = 0;
    this.prev = null; // última palabra de la cadena: { pid, word }
    this.wordNo = 0;
    this.isOver = false;
    this.phase = 'intro';
    this.typing = '';
    this.fail = null;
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
    this.link(null, this.lex.pretty(w, w));
  }

  /** Engancha una palabra a la cadena: decide por dónde empieza la siguiente y cómo la fastidia */
  link(pid, word) {
    this.prev = { pid, word };
    this.wordNo++;
    this.trap = NO_TRAP;
    const norm = normalize(word);
    this.need = null;
    if (this.syllableMode) {
      const syl = normalize(lastSyllable(word));
      if (syl && this.solutions(syl, 5) >= 5) { this.need = syl; this.needAt = norm.length - syl.length; }
    }
    // la última letra; si casi nada empieza por ella (tórax), la anterior que sirva
    for (let i = norm.length - 1; !this.need && i >= 0; i--) {
      if (i === 0 || this.solutions(norm[i], 10) >= 10) { this.need = norm[i]; this.needAt = i; }
    }
    if (!pid) return;
    const { steal, ban } = attack(word, this.syllableMode);
    const fair = ban && !this.need.includes(ban) && this.solutions(this.need, 20, ban) >= 20;
    if (steal || fair) this.trap = { by: pid, steal, ban: fair ? ban : null };
  }

  /** Cuántas palabras conocidas quedan que empiecen así (y sin la letra prohibida), hasta `limit` */
  solutions(prefix, limit, ban = null) {
    let n = 0;
    for (const [w, r] of this.lex.all) {
      if (r === 0 || r > 30000) continue;
      if (w.length > prefix.length && w.startsWith(prefix) && !this.used.has(w) && !(ban && w.includes(ban)) && ++n >= limit) return n;
    }
    return n;
  }

  /** Segundos del turno: baja un poco con las vueltas y con lo que quite la palabra anterior */
  seconds() { return MIN_SECONDS + this.maxSteal() - this.trap.steal; }

  /** Lo máximo que se puede quitar ahora mismo sin bajar de MIN_SECONDS */
  maxSteal() { return this.baseSeconds - Math.min(1, Math.floor(this.laps / 2) * 0.5) - MIN_SECONDS; }

  /** El turno se abre ya, pero el reloj espera `delay` ms mientras se ve la palabra anterior */
  arm(now, delay = 0) {
    this.openAt = now;
    this.turnStart = now + delay;
    this.deadline = this.turnStart + this.seconds() * 1000;
    this.typing = '';
  }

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
    if (this.lapTurns >= this.alive().length) { this.lapTurns = 0; this.laps++; }
    this.current = this.nextAlive(pid) ?? pid;
    if (this.trap.steal > this.maxSteal()) this.trap = { ...this.trap, steal: this.maxSteal() };
    this.arm(now, SHOW_MS);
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
    if (w === this.need && this.need.length > 1) return reply(false, 'Tiene que ser más larga que la sílaba');
    if (this.trap.ban && w.includes(this.trap.ban)) return reply(false, `No puede llevar la ${this.trap.ban.toUpperCase()}`);
    if (this.used.has(w)) return reply(false, 'Ya usada en esta partida');
    if (!this.lex.has(w)) return reply(false, 'No está en el diccionario');
    if (w.length >= 10 && now - this.openAt < 500) return reply(false, 'Demasiado rápido: ¿eres un bot?');
    this.used.add(w);
    const word = this.lex.pretty(w, typed);
    this.words.get(pid).push(word);
    this.link(pid, word);
    this.advance(now, pid);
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
      const by = this.trap.by !== pid ? this.trap.by : null;
      if (by) this.victims.set(by, (this.victims.get(by) || 0) + 1);
      this.fail = { pid, need: this.need, out, by };
      const alive = this.alive();
      this.finishing = alive.length === 0 || (this.order.length > 1 && alive.length <= 1);
      this.phase = 'fail';
      this.failEnd = now + FAIL_MS;
      return true;
    }
    if (this.phase === 'fail' && now >= this.failEnd) {
      if (this.finishing) { this.isOver = true; this.phase = 'over'; return true; }
      this.phase = 'play';
      this.fail = null;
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
      base: this.baseSeconds, maxSteal: this.maxSteal(),
      syllableMode: this.syllableMode,
      need: this.need, needAt: this.needAt,
      prev: this.prev, wordNo: this.wordNo,
      trap: this.trap,
      typing: this.typing,
      fail: this.fail,
      laps: this.laps,
      players: this.order.map((id) => ({ pid: id, lives: this.lives.get(id) })),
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
    const [meanest, n] = [...this.victims.entries()].sort((a, b) => b[1] - a[1])[0] || [];
    if (meanest) awards.push({ pid: meanest, title: 'Mala leche', detail: `hizo fallar ${n} ${n === 1 ? 'vez' : 'veces'} a los demás` });
    return { ranking, awards, scoreLabel: 'palabras' };
  }
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
