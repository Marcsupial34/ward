// Cartucho "El Impostor" (lado servidor: corre en el navegador del anfitrión).
// Todos reciben la palabra secreta menos el impostor. Pistas de una palabra por turnos,
// votación para expulsar y, si pillan al impostor, bala final: si adivina la palabra, gana.
import { freshOrder, markUsed } from './recent.js';
import { normalize } from '../lexicon.js';

const ROLES_MS = 12000; // incluye el reparto de cartas; acaba antes si todos pulsan «Lista»
const CLUE_MS = 15000;
const VOTE_MS = 25000;
const SHOT_MS = 15000;
const RESULT_MS = 10000;
// En persona manda la conversación: no hay reloj a la vista y se avanza con botones.
const TALK_ROLES_MS = 45000;
const TALK_VOTE_MS = 5 * 60000; // tope por si alguien deja el móvil sin votar
/** Lo que dura en pantalla el recuento de votos y el careo antes de que corra el reloj */
export const verdictMs = (nVotes, expelled) => 1300 + nVotes * 260 + (expelled ? 5200 : 2300);

export default {
  id: 'impostor',
  name: 'El Impostor',
  icon: 'mask',
  color: '#0e8a5a',
  tagline: 'Todos tienen la palabra secreta… menos uno. Da pistas, vota y desenmascáralo.',
  howTo: [
    "Todos reciben la palabra secreta… menos el impostor.",
    "Por turnos, cada uno da una pista de una palabra sobre la palabra secreta.",
    "El impostor tiene que disimular sin saber la palabra.",
    "Después votáis a quién creéis que es el impostor.",
    "Si lo pilláis, el impostor aún puede ganar si adivina la palabra.",
    "Si estáis juntos, elegid «En persona»: las pistas se dicen en voz alta y el móvil solo enseña tu carta y recoge los votos.",
    "En modo Camaleón el impostor recibe otra palabra parecida… y ni siquiera sabe que es el impostor.",
  ],
  players: '3–12',
  duration: '~5 min',
  available: true,
  minPlayers: 3,
  configSchema: [
    { key: 'place', label: 'Jugáis', options: [{ v: 1, label: 'Online', hint: 'Cada uno escribe sus pistas en su móvil.' }, { v: 2, label: 'En persona', hint: 'Las pistas se dicen en voz alta, sin escribir. Cada uno ve su carta en su móvil.' }], default: 1 },
    { key: 'mode', label: 'Modo', options: [{ v: 1, label: 'Clásico' }, { v: 2, label: 'Camaleón' }], default: 1 },
    { key: 'rounds', label: 'Partidas', options: [{ v: 1, label: '1' }, { v: 3, label: '3' }, { v: 5, label: '5' }], default: 3 },
    { key: 'impostors', label: 'Impostores', options: [{ v: 1, label: '1' }, { v: 2, label: '2' }], default: 1 },
  ],
  // El anfitrión elige qué temas pueden salir (config.cats = nombres de los temas activos)
  topicKey: 'cats',
  topics(res) {
    const byName = new Map();
    for (const { cat, icon, color } of parseWords(res.impostor)) {
      if (!byName.has(cat)) byName.set(cat, { name: cat, icon, color, adult: /\+18/.test(cat) });
    }
    return [...byName.values()];
  },
  create(ctx) {
    const all = parseWords(ctx.impostor);
    const cats = ctx.config.cats;
    const chosen = Array.isArray(cats) && cats.length ? all.filter((w) => cats.includes(w.cat)) : all;
    return new ImpostorGame(ctx, chosen.length ? chosen : all);
  },
};

/** Lee data/impostor.txt -> [{ cat, icon, color, word, decoy }]; decoy es null si no hay palabra parecida */
export function parseWords(text) {
  const out = [];
  let cat = '', icon = '', color = '';
  for (const raw of String(text).split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('# ')) continue;
    if (line.startsWith('## ')) { [cat, icon = '', color = ''] = line.slice(3).split('|').map((s) => s.trim()); continue; }
    const [word, decoy] = line.split('/').map((s) => s.trim());
    if (word) out.push({ cat, icon, color, word, decoy: decoy || null });
  }
  return out;
}

// «Van der Sar» no debe prohibir «líder»
const NEXOS = new Set(['van', 'der', 'del', 'los', 'las', 'ter']);

/** ¿La pista es la propia palabra o un derivado? (casa / casas / casita / casero) */
export function isDerivative(clue, word) {
  const c = normalize(clue);
  const parts = word.split(/[\s-]+/).map(normalize).filter((w) => w.length >= 3 && !NEXOS.has(w));
  for (const w of parts) {
    if (c.includes(w) || (c.length >= 4 && w.includes(c))) return true;
    const stem = Math.min(5, w.length - 1);
    if (stem >= 3 && c.length >= stem && c.slice(0, stem) === w.slice(0, stem)) return true;
  }
  return false;
}

export class ImpostorGame {
  /**
   * ctx: { config, now, activePlayerIds() }
   * words: [{ cat, icon, word, decoy, aliases? }]; aliases = otras formas de decir la palabra
   * opts.recent: nombre de la lista de palabras ya salidas; opts.matches: si la bala final acierta;
   * opts.skip: durante el reparto cualquiera puede saltar la palabra y se reparte de nuevo
   */
  constructor(ctx, words, opts = {}) {
    this.ctx = ctx;
    this.words = words;
    this.recent = opts.recent || 'impostor';
    this.canSkip = !!opts.skip;
    this.dealId = 0; // cambia en cada reparto, también al saltar una palabra
    this.matches = opts.matches || ((guess, secret) => matches(guess, secret.word));
    this.mode = ctx.config.mode === 2 ? 'camaleon' : 'clasico';
    this.rounds = ctx.config.rounds;
    this.talk = ctx.config.place === 2; // en persona: pistas en voz alta
    this.scores = new Map();
    this.stats = new Map(); // pid -> { impWins, goodVotes }
    this.history = [];
    this.round = 0;
    this.isOver = false;
    // cada partida sale de un tema distinto (al azar entre los elegidos, sin que pesen más los
    // que tienen más palabras) y, dentro del tema, primero las palabras que no han salido hace poco
    const byCat = new Map();
    for (const i of freshOrder(this.recent, [...this.words.keys()], (k) => this.words[k].word)) {
      const { cat } = this.words[i];
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(i);
    }
    this.deck = [];
    const seen = new Set();
    let order = [];
    while (this.deck.length < this.rounds && byCat.size) {
      if (!order.length) order = shuffle([...byCat.keys()]);
      const cat = order.pop();
      const list = byCat.get(cat);
      let i = list.shift();
      while (i !== undefined && seen.has(normalize(this.words[i].word))) i = list.shift();
      if (i === undefined) { byCat.delete(cat); continue; }
      seen.add(normalize(this.words[i].word));
      this.deck.push(i);
    }
    if (!this.deck.length) this.deck = [0];
    this.startRound(ctx.now);
  }

  stat(pid) { if (!this.stats.has(pid)) this.stats.set(pid, { impWins: 0, goodVotes: 0 }); return this.stats.get(pid); }

  startRound(now) {
    this.round++;
    this.skipped = false;
    this.deal(now);
  }

  deal(now) {
    this.dealId++;
    const pick = this.words[this.deck[(this.round - 1) % this.deck.length]];
    this.secret = { ...pick, decoy: pick.decoy || this.similarWord(pick) };
    markUsed(this.recent, [pick.word], 500);
    this.players = shuffle(this.ctx.activePlayerIds());
    for (const id of this.players) if (!this.scores.has(id)) this.scores.set(id, 0);
    const nImp = this.ctx.config.impostors === 2 && this.players.length >= 6 ? 2 : 1;
    const shuffled = shuffle([...this.players]);
    this.impostors = new Set(shuffled.slice(0, nImp));
    // que no empiece dando pistas un impostor si se puede evitar
    const firstCitizen = this.players.findIndex((id) => !this.impostors.has(id));
    if (firstCitizen > 0) this.players.push(...this.players.splice(0, firstCitizen));
    this.clues = []; // { pid, text, lap }
    this.lap = 1;
    this.laps = 2;
    this.turn = 0;
    this.votes = new Map();
    this.shot = null;
    this.sawVerdict = false; // ya se enseñó el recuento (antes de la bala final)
    this.outcome = null;
    this.phase = 'roles';
    this.ready = null;
    this.phaseEnd = now + (this.talk ? TALK_ROLES_MS : ROLES_MS);
  }

  /** Cambia la palabra de esta partida por otra que no haya salido (del mismo tema si queda) y reparte */
  skipWord(now) {
    const used = new Set(this.deck.map((i) => this.words[i].word));
    const free = freshOrder(this.recent, [...this.words.keys()], (k) => this.words[k].word).filter((i) => !used.has(this.words[i].word));
    if (!free.length) return false;
    this.deck[(this.round - 1) % this.deck.length] = free.find((i) => this.words[i].cat === this.secret.cat) ?? free[0];
    this.skipped = true;
    this.deal(now);
    return true;
  }

  /** Palabra para el impostor camaleón cuando el tema no trae pareja: otra del mismo tema */
  similarWord({ cat, word }) {
    const others = this.words.filter((w) => w.cat === cat && !isDerivative(w.word, word) && !isDerivative(word, w.word));
    return others.length ? others[Math.floor(Math.random() * others.length)].word : word;
  }

  wordFor(pid) {
    if (!this.impostors.has(pid)) return this.secret.word;
    return this.mode === 'camaleon' ? this.secret.decoy : null;
  }

  /** La palabra y sus otras formas (Atleti, CR7…): ninguna vale como pista */
  namesFor(word) { return [word, ...(this.words.find((w) => w.word === word)?.aliases || [])]; }

  currentPlayer() { return this.players[this.turn]; }

  onJoin(pid) { if (!this.scores.has(pid)) this.scores.set(pid, 0); return true; } // juega la siguiente partida

  onAction(pid, payload, now) {
    const reply = (ok, msg) => ({ changed: ok, reply: { ok, msg } });
    if (this.talk && ['clue', 'shot', 'said', 'judge', 'next'].includes(payload?.type)) return { changed: this.onTalk(pid, payload, now) };
    if (payload?.type === 'clue') {
      if (this.phase !== 'clues' || pid !== this.currentPlayer()) return reply(false, 'No es tu turno');
      const text = String(payload.text || '').trim().slice(0, 24);
      if (/\s/.test(text)) return reply(false, 'Solo una palabra');
      const n = normalize(text);
      if (n.length < 2) return reply(false, 'Escribe una palabra');
      if (this.clues.some((c) => c.text && normalize(c.text) === n)) return reply(false, 'Esa pista ya la han dicho');
      const own = this.wordFor(pid);
      if (own && this.namesFor(own).some((w) => isDerivative(text, w))) return reply(false, 'No vale decir la palabra ni derivados');
      this.addClue(pid, text, now);
      return { changed: true, reply: { ok: true, msg: 'Pista enviada' } };
    }
    if (payload?.type === 'vote') {
      if (this.phase !== 'vote' || !this.players.includes(pid)) return { changed: false };
      const target = String(payload.target || '');
      if (target === pid || !this.players.includes(target)) return { changed: false };
      this.votes.set(pid, target);
      if (this.players.filter((id) => this.isActive(id)).every((id) => this.votes.has(id))) this.phaseEnd = Math.min(this.phaseEnd, now + 800);
      return { changed: true };
    }
    if (payload?.type === 'shot') {
      if (this.phase !== 'shot' || pid !== this.expelled) return { changed: false };
      this.shot = String(payload.text || '').trim().slice(0, 40);
      this.finishRound(now);
      return { changed: true };
    }
    // no se dice quién lo pide; deal evita saltar dos veces si dos pulsan a la vez
    if (payload?.type === 'skip' && this.canSkip && this.phase === 'roles') {
      return { changed: this.players.includes(pid) && payload.deal === this.dealId && this.skipWord(now) };
    }
    if (payload?.type === 'ready' && this.phase === 'roles') {
      this.ready = this.ready || new Set();
      this.ready.add(pid);
      if (this.players.every((id) => this.ready.has(id) || !this.isActive(id))) this.phaseEnd = Math.min(this.phaseEnd, now + 300);
      return { changed: true };
    }
    return { changed: false };
  }

  /** En persona: nadie escribe; los botones solo dicen que algo ya ha pasado en la mesa */
  onTalk(pid, payload, now) {
    if (!this.players.includes(pid)) return false;
    // cualquiera puede pasar el turno (un móvil bloqueado no para la partida); n evita saltarse a
    // alguien si dos personas pulsan a la vez
    if (payload.type === 'said' && this.phase === 'clues' && payload.n === this.clues.length) {
      this.addClue(this.currentPlayer(), null, now, true);
      return true;
    }
    if (payload.type === 'judge' && this.phase === 'shot' && !this.impostors.has(pid)) {
      this.finishRound(now, payload.ok === true);
      return true;
    }
    if (payload.type === 'next' && this.phase === 'result' && payload.round === this.round) {
      this.nextRound(now);
      return true;
    }
    return false;
  }

  isActive(id) { return this.ctx.activePlayerIds().includes(id); }

  addClue(pid, text, now, said = false) {
    this.clues.push({ pid, text, lap: this.lap, said });
    this.turn++;
    if (this.turn >= this.players.length) { this.turn = 0; this.lap++; }
    if (this.lap > this.laps) { this.phase = 'vote'; this.phaseEnd = now + (this.talk ? TALK_VOTE_MS : VOTE_MS); }
    else this.phaseEnd = this.clueEnd(now);
  }

  clueEnd(now) { return this.talk ? Infinity : now + CLUE_MS; }

  nextRound(now) {
    if (this.round >= this.rounds) { this.isOver = true; this.phase = 'over'; }
    else this.startRound(now);
  }

  onTick(now) {
    if (this.isOver || now < this.phaseEnd) {
      // si quien tiene el turno se desconecta, se salta
      if (!this.talk && this.phase === 'clues' && !this.isActive(this.currentPlayer())) { this.addClue(this.currentPlayer(), null, now); return true; }
      return false;
    }
    switch (this.phase) {
      case 'roles': this.phase = 'clues'; this.phaseEnd = this.clueEnd(now); this.ready = null; return true;
      case 'clues': this.addClue(this.currentPlayer(), null, now); return true;
      case 'vote': this.resolveVote(now); return true;
      case 'shot': this.finishRound(now); return true;
      case 'result': this.nextRound(now); return true;
    }
    return false;
  }

  resolveVote(now) {
    const tally = new Map();
    for (const t of this.votes.values()) tally.set(t, (tally.get(t) || 0) + 1);
    const sorted = [...tally.entries()].sort((a, b) => b[1] - a[1]);
    this.tally = Object.fromEntries(tally);
    const tie = sorted.length > 1 && sorted[0][1] === sorted[1][1];
    this.expelled = !sorted.length || tie ? null : sorted[0][0];
    for (const [voter, t] of this.votes) if (this.impostors.has(t)) this.stat(voter).goodVotes++;
    if (this.expelled && this.impostors.has(this.expelled) && (this.talk || this.isActive(this.expelled))) {
      this.phase = 'shot';
      this.sawVerdict = true;
      this.phaseEnd = this.talk ? Infinity : now + verdictMs(this.votes.size, true) + SHOT_MS;
    } else this.finishRound(now);
  }

  /** said: en persona, si la mesa dice que el impostor ha acertado la palabra */
  finishRound(now, said = false) {
    const caught = !!this.expelled && this.impostors.has(this.expelled);
    const guessed = caught && (this.talk ? said : this.shot && this.matches(this.shot, this.secret));
    const impWins = !caught || guessed;
    this.outcome = { caught, guessed: !!guessed, impWins, expelled: this.expelled, shot: this.shot };
    if (impWins) {
      for (const id of this.impostors) { this.scores.set(id, (this.scores.get(id) || 0) + 3); this.stat(id).impWins++; }
    } else {
      for (const id of this.players) {
        if (this.impostors.has(id)) continue;
        let pts = 1;
        if (this.impostors.has(this.votes.get(id))) pts++;
        this.scores.set(id, (this.scores.get(id) || 0) + pts);
      }
    }
    this.history.push({ round: this.round, word: this.secret.word, impostors: [...this.impostors], impWins });
    this.phase = 'result';
    // si no hubo bala final, el recuento de votos se ve ahora
    this.phaseEnd = this.talk ? Infinity : now + RESULT_MS + (this.sawVerdict ? 0 : verdictMs(this.votes.size, !!this.expelled));
  }

  getStateForPlayer(pid) {
    const playing = this.players.includes(pid);
    const isImp = this.impostors.has(pid);
    const base = {
      round: this.round, rounds: this.rounds, phase: this.phase, mode: this.mode, talk: this.talk,
      phaseEnd: Number.isFinite(this.phaseEnd) ? this.phaseEnd : null, untimed: this.talk && this.phase !== 'roles',
      players: this.players, current: this.phase === 'clues' ? this.currentPlayer() : null,
      lap: Math.min(this.lap, this.laps), laps: this.laps,
      clues: this.clues.map((c) => ({ pid: c.pid, text: c.text, lap: c.lap, said: c.said })),
      scores: Object.fromEntries(this.scores),
      category: this.secret.cat, categoryIcon: this.secret.icon,
      nImpostors: this.impostors.size,
      spectator: !playing,
      deal: this.dealId, canSkip: this.canSkip && this.phase === 'roles', skipped: this.skipped,
    };
    // El secreto: los ciudadanos ven la palabra; el impostor clásico solo sabe que lo es;
    // en Camaleón el impostor recibe una palabra parecida y no sabe que es distinta.
    if (playing) {
      if (!isImp) base.word = this.secret.word;
      else if (this.mode === 'camaleon') base.word = this.secret.decoy;
      else base.impostor = true;
    }
    if (this.phase === 'vote') { base.myVote = this.votes.get(pid) ?? null; base.voted = [...this.votes.keys()]; }
    if (this.phase === 'shot') { base.expelled = this.expelled; base.votes = Object.fromEntries(this.votes); }
    if (this.phase === 'result' || this.phase === 'over') {
      base.reveal = { word: this.secret.word, decoy: this.secret.decoy, impostors: [...this.impostors], tally: this.tally || {}, votes: Object.fromEntries(this.votes), verdictSeen: this.sawVerdict, ...this.outcome };
    }
    return base;
  }

  getFinalResults() {
    const ranking = [...this.scores.entries()].map(([pid, score]) => ({ pid, score })).sort((a, b) => b.score - a.score);
    const awards = [];
    const liar = [...this.stats.entries()].filter(([, s]) => s.impWins > 0).sort((a, b) => b[1].impWins - a[1].impWins)[0];
    if (liar) awards.push({ pid: liar[0], title: 'Mejor mentiroso', detail: `ganó ${liar[1].impWins} vez${liar[1].impWins > 1 ? 'es' : ''} como impostor` });
    const det = [...this.stats.entries()].filter(([, s]) => s.goodVotes > 0).sort((a, b) => b[1].goodVotes - a[1].goodVotes)[0];
    if (det) awards.push({ pid: det[0], title: 'Detective', detail: `señaló al impostor ${det[1].goodVotes} vez${det[1].goodVotes > 1 ? 'es' : ''}` });
    return { ranking, awards, scoreLabel: 'pts' };
  }
}

function matches(guess, word) {
  const g = normalize(guess), w = normalize(word);
  return g === w || g === w + 's' || g + 's' === w;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
