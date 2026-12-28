// Cartucho "Manos Vacías" (lado servidor: corre en el navegador del anfitrión).
// Cada jugador tiene cartas de letras y todos juegan a la vez: sale una situación y te libras de
// una carta escribiendo una respuesta que empiece por ella. A las tres respuestas cambia la
// situación. No se roban cartas: con las cinco del principio se juega toda la ronda. Cuando alguien
// se queda sin ninguna, los demás suman los rayos de las suyas y se reparte de nuevo.
import { normalize } from '../lexicon.js';
import { freshOrder, markUsed } from './recent.js';

const INTRO_MS = 3500;
const HAND = 5;
const ANSWERS = 3;       // respuestas por situación
const IDLE_MS = 30000;   // si nadie suelta nada, cambia la situación
const SETTLE_MS = 3500;  // las tres respuestas se quedan a la vista antes de cambiar
const LAST_MS = 6000;    // algo más si alguien se ha quedado sin cartas: hay que poder protestar
const SCORE_MS = 9000;

/** Letra -> [rayos, cuántas hay en el mazo]. Más rayos cuanto más cuesta librarse de ella. */
export const LETTERS = {
  a: [1, 7], c: [1, 8], m: [1, 7], p: [1, 8], s: [1, 6], t: [1, 6], b: [1, 6],
  d: [2, 4], e: [2, 4], f: [2, 4], g: [2, 4], l: [2, 5], r: [2, 5], v: [2, 4],
  h: [3, 3], i: [3, 2], j: [3, 2], n: [3, 3], o: [3, 2], z: [3, 1], u: [4, 1], q: [4, 1],
};
export const bolts = (l) => LETTERS[l]?.[0] ?? 0;
const handPoints = (hand) => hand.reduce((n, l) => n + bolts(l), 0);

export default {
  id: 'manos',
  name: 'Manos Vacías',
  icon: 'grid',
  color: '#c25a00',
  tagline: 'Todos a la vez: suelta tus letras respondiendo antes que nadie.',
  howTo: [
    "Cada uno recibe cinco letras. Sale una situación, por ejemplo «algo que huele fatal», y jugáis todos a la vez.",
    "Elige una de tus letras y escribe una respuesta que empiece por ella. Puedes cambiar de letra cuando quieras. Los artículos no cuentan: «el queso» va con la Q.",
    "Solo valen las tres primeras respuestas de cada situación, y puede darlas todas la misma persona. Después sale otra.",
    "Si una respuesta no os convence, pulsad «No vale». Con más de la mitad de los demás en contra, su autor recupera la letra.",
    "Cuando alguien gasta todas sus letras acaba la ronda. Los demás suman a su montón los rayos de las que les queden y se reparten cinco nuevas.",
    "El primero que llega al límite de rayos pierde y se acaba la partida. Gana quien tenga menos.",
  ],
  players: '2–8',
  duration: '~15 min',
  available: true,
  minPlayers: 2,
  configSchema: [
    { key: 'limit', label: 'Rayos para perder', options: [{ v: 20, label: '20' }, { v: 40, label: '40' }, { v: 60, label: '60' }], default: 40 },
  ],
  create(ctx) { return new ManosGame(ctx); },
};

const ARTICLES = new Set(['el', 'la', 'los', 'las', 'lo', 'un', 'una', 'unos', 'unas']);

/** Lo que cuenta de una respuesta: sin artículo delante, sin tildes ni espacios */
export function answerKey(text) {
  const words = String(text).trim().split(/[\s'’]+/).filter((w) => normalize(w));
  while (words.length > 1 && ARTICLES.has(normalize(words[0]))) words.shift();
  return normalize(words.join(''));
}

export function parseSituations(text) {
  return String(text).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

class ManosGame {
  /** ctx: { config, situaciones, now, activePlayerIds() } */
  constructor(ctx) {
    this.ctx = ctx;
    this.limit = ctx.config.limit;
    this.deck = freshOrder('manos', parseSituations(ctx.situaciones));
    this.drawn = 0;
    this.scores = new Map(ctx.activePlayerIds().map((id) => [id, 0]));
    this.stats = new Map(); // pid -> { played, rejected, worst }
    this.round = 0;
    this.playNo = 0;
    this.eventNo = 0;
    this.event = null; // última respuesta tumbada: { n, pid, letter, word }
    this.isOver = false;
    this.startRound(ctx.now);
  }

  stat(pid) {
    if (!this.stats.has(pid)) this.stats.set(pid, { played: 0, rejected: 0, worst: 0 });
    return this.stats.get(pid);
  }

  startRound(now) {
    this.round++;
    this.phase = 'intro';
    this.playStart = now + INTRO_MS;
    this.hands = new Map([...this.scores.keys()].map((id) => [id, this.deal()]));
    this.tally = null;
    this.situation = null;
    this.clearTable();
  }

  /** Cinco letras distintas: dos iguales no aportan nada */
  deal() {
    const hand = [];
    while (hand.length < HAND) {
      const pool = Object.entries(LETTERS).filter(([l]) => !hand.includes(l));
      let n = Math.random() * pool.reduce((s, [, [, w]]) => s + w, 0);
      hand.push((pool.find(([, [, w]]) => (n -= w) < 0) ?? pool[0])[0]);
    }
    return hand;
  }

  clearTable() {
    this.plays = []; // { id, pid, letter, word, key, no: Set, rejected }
    this.passes = new Set();
  }

  nextSituation(now) {
    this.clearTable();
    this.situation = this.deck[this.drawn++ % this.deck.length];
    markUsed('manos', [this.situation], 150);
    this.resume(now);
  }

  resume(now) {
    this.phase = 'play';
    this.idleStart = now;
    this.idleEnd = now + IDLE_MS;
  }

  accepted() { return this.plays.filter((p) => !p.rejected); }
  emptyHanded() { return [...this.hands].filter(([, h]) => !h.length).map(([pid]) => pid); }
  voters() { return this.ctx.activePlayerIds().filter((id) => this.hands.has(id)); }
  others(pid) { return this.voters().filter((id) => id !== pid); }
  needed(pid) { return Math.floor(this.others(pid).length / 2) + 1; }

  /** Quien entra a media partida empieza con tantos rayos como el que peor va */
  onJoin(pid) {
    if (!this.scores.has(pid)) {
      this.scores.set(pid, Math.max(0, ...this.scores.values()));
      if (this.phase !== 'score') this.hands.set(pid, this.deal());
    }
    return true;
  }

  onAction(pid, payload, now) {
    if (!this.hands.has(pid)) return { changed: false };
    switch (payload?.type) {
      case 'answer': return this.answer(pid, payload, now);
      case 'object': {
        const p = this.plays.find((x) => x.id === payload.id);
        if (!p || p.rejected || p.pid === pid || !['play', 'settle'].includes(this.phase)) return { changed: false };
        if (p.no.has(pid)) p.no.delete(pid); else p.no.add(pid);
        if (p.no.size >= this.needed(p.pid)) this.reject(p, now);
        return { changed: true };
      }
      case 'pass':
        if (this.phase !== 'play') return { changed: false };
        if (this.passes.has(pid)) this.passes.delete(pid); else this.passes.add(pid);
        return { changed: true };
    }
    return { changed: false };
  }

  /** La letra sale de la propia respuesta, así que da igual cuál estuviera marcada en pantalla */
  answer(pid, payload, now) {
    const no = (msg, code) => ({ changed: false, reply: { ok: false, msg, code } });
    if (this.phase === 'settle') return no('Se te han adelantado', 'late');
    if (this.phase !== 'play') return { changed: false };
    if (payload.situationNo !== this.drawn) return no('Ya ha cambiado la situación', 'late');
    const word = String(payload.word || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const key = answerKey(word);
    const letter = key[0], hand = this.hands.get(pid);
    if (key.length < 2) return no('Escribe algo más');
    if (!hand.includes(letter)) return no(`No tienes la ${letter.toUpperCase()}`);
    if (this.plays.some((p) => p.key === key)) return no('Esa ya se ha dicho');
    hand.splice(hand.indexOf(letter), 1);
    this.plays.push({ id: ++this.playNo, pid, letter, word, key, no: new Set(), rejected: false });
    this.stat(pid).played++;
    this.passes.clear();
    if (this.accepted().length >= ANSWERS || !hand.length) this.settle(now);
    else this.resume(now);
    return { changed: true, reply: { ok: true, msg: '' } };
  }

  /** Pausa para leer las respuestas y protestar */
  settle(now) {
    this.phase = 'settle';
    this.settleStart = now;
    this.settleEnd = now + (this.emptyHanded().length ? LAST_MS : SETTLE_MS);
  }

  /** Tumbada: la letra vuelve a la mano, sin más castigo */
  reject(p, now) {
    p.rejected = true;
    const s = this.stat(p.pid);
    s.played--; s.rejected++;
    this.hands.get(p.pid).push(p.letter);
    this.event = { n: ++this.eventNo, pid: p.pid, letter: p.letter, word: p.word };
    if (this.phase === 'settle') this.settleEnd = Math.max(this.settleEnd, now + 1800);
  }

  onTick(now) {
    if (this.isOver) return false;
    if (this.phase === 'intro' && now >= this.playStart) { this.nextSituation(now); return true; }
    if (this.phase === 'play') {
      const active = this.voters();
      const nobody = active.length > 0 && active.every((id) => this.passes.has(id));
      if (!nobody && now < this.idleEnd) return false;
      this.nextSituation(now);
      return true;
    }
    if (this.phase === 'settle' && now >= this.settleEnd) {
      if (this.emptyHanded().length) this.score(now);
      else if (this.accepted().length >= ANSWERS) this.nextSituation(now);
      else this.resume(now); // alguna no valía: queda hueco en la misma situación
      return true;
    }
    if (this.phase === 'score' && now >= this.scoreEnd) {
      if ([...this.scores.values()].some((n) => n >= this.limit)) { this.isOver = true; this.phase = 'over'; }
      else this.startRound(now);
      return true;
    }
    return false;
  }

  score(now) {
    this.tally = [...this.hands].map(([pid, hand]) => {
      const points = handPoints(hand);
      const total = this.scores.get(pid) + points;
      this.scores.set(pid, total);
      const s = this.stat(pid);
      s.worst = Math.max(s.worst, points);
      return { pid, hand: [...hand], points, total };
    }).sort((a, b) => a.total - b.total || a.points - b.points);
    this.phase = 'score';
    this.scoreStart = now;
    this.scoreEnd = now + SCORE_MS;
  }

  getStateForPlayer(pid) {
    return {
      phase: this.phase, round: this.round, limit: this.limit,
      playStart: this.playStart,
      start: { play: this.idleStart, settle: this.settleStart, score: this.scoreStart }[this.phase] ?? null,
      end: { play: this.idleEnd, settle: this.settleEnd, score: this.scoreEnd }[this.phase] ?? null,
      situation: this.situation, situationNo: this.drawn,
      answers: ANSWERS,
      plays: this.plays.map((p) => ({ id: p.id, pid: p.pid, letter: p.letter, word: p.word, rejected: p.rejected, no: p.no.size, needed: this.needed(p.pid), mine: p.no.has(pid) })),
      // de los demás solo se sabe cuántas letras les quedan
      hand: this.hands.get(pid) ?? [],
      players: [...this.scores].map(([id, total]) => ({ pid: id, total, cards: this.hands.get(id)?.length ?? 0, passed: this.passes.has(id) })),
      lastCard: this.phase === 'settle' ? this.emptyHanded()[0] ?? null : null,
      voters: this.voters().length,
      event: this.event,
      tally: this.tally,
      last: this.phase === 'score' && [...this.scores.values()].some((n) => n >= this.limit),
    };
  }

  getFinalResults() {
    const ranking = [...this.scores].map(([pid, score]) => ({ pid, score })).sort((a, b) => a.score - b.score);
    const top = (key) => [...this.stats].map(([pid, s]) => ({ pid, n: s[key] })).sort((a, b) => b.n - a.n)[0];
    const awards = [];
    const played = top('played'), rejected = top('rejected'), worst = top('worst');
    if (played?.n) awards.push({ pid: played.pid, title: 'Manos rápidas', detail: `soltó ${played.n} letra${played.n === 1 ? '' : 's'}` });
    if (rejected?.n) awards.push({ pid: rejected.pid, title: 'Cara dura', detail: `le tumbaron ${rejected.n} respuesta${rejected.n === 1 ? '' : 's'}` });
    if (worst?.n) awards.push({ pid: worst.pid, title: 'Manos llenas', detail: `se comió ${worst.n} rayos en una ronda` });
    return { ranking, awards, scoreLabel: 'rayos', note: 'Gana quien menos rayos junta' };
  }
}
