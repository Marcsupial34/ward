// Cartucho "Impostor Fútbol": las reglas de El Impostor con equipos y jugadores de fútbol.
import impostor, { ImpostorGame } from './impostor.js';
import { normalize } from '../lexicon.js';

const LEVELS = { 1: 'fácil', 2: 'medio', 3: 'experto' };
const KINDS = {
  Equipos: { v: 1, cat: 'Equipo de fútbol', icon: 'club' },
  Jugadores: { v: 2, cat: 'Futbolista', icon: 'camiseta' },
};
const shared = (key) => impostor.configSchema.find((f) => f.key === key);

export default {
  id: 'impostor-futbol',
  name: 'Impostor Fútbol',
  icon: 'mask',
  color: '#4a7a0c',
  tagline: 'Un equipo o un jugador que todos conocen… menos uno. Píllalo.',
  howTo: [
    'Todos reciben el mismo equipo o jugador… menos el impostor.',
    '¿Un nombre que no conoces? Al ver tu carta puedes saltarlo: se reparte otro y nadie sabe quién lo pidió.',
    'Por turnos, cada uno da una pista de una palabra. El impostor disimula.',
    'Después votáis a quién creéis que es el impostor.',
    'Si lo pilláis, aún puede ganar si adivina el equipo o el jugador. Con el apellido vale.',
    'Antes de empezar elegís si salen equipos, jugadores o los dos, y el nivel: fácil, medio o experto.',
    'Si estáis juntos, elegid «En persona»: las pistas se dicen en voz alta y el móvil solo enseña tu carta y recoge los votos.',
    'En modo Camaleón el impostor recibe otro equipo u otro jugador… y ni siquiera sabe que es el impostor.',
  ],
  players: impostor.players,
  duration: impostor.duration,
  available: true,
  minPlayers: impostor.minPlayers,
  configSchema: [
    { key: 'kind', label: 'Salen', options: [{ v: 1, label: 'Equipos' }, { v: 2, label: 'Jugadores' }, { v: 3, label: 'Ambos' }], default: 3 },
    { key: 'level', label: 'Nivel', options: [
      { v: 1, label: 'Fácil', hint: 'Los que conoce todo el mundo.' },
      { v: 2, label: 'Medio', hint: 'Para quien ve fútbol a menudo.' },
      { v: 3, label: 'Experto', hint: 'Los menos conocidos de los conocidos. Solo para muy futboleros.' },
    ], default: 1 },
    ...['place', 'mode', 'rounds', 'impostors'].map(shared),
  ],
  create(ctx) {
    const { kind, level } = ctx.config;
    const all = parseFootball(ctx.futbol);
    const words = all.filter((w) => w.level === LEVELS[level] && (kind === 3 || w.kind === kind));
    return new ImpostorGame(ctx, words, { recent: 'impostor-futbol', skip: true, matches: (guess, secret) => matchesFootball(guess, secret, all) });
  },
};

/** Lee data/futbol.txt -> [{ kind, level, cat, icon, word, aliases, decoy }] */
export function parseFootball(text) {
  const out = [];
  let kind = null, level = '';
  for (const raw of String(text).split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('# ')) continue;
    if (line.startsWith('## ')) {
      const [name, lv = ''] = line.slice(3).split('|').map((s) => s.trim());
      kind = KINDS[name]; level = lv.toLowerCase();
      continue;
    }
    if (!kind) continue;
    const [word, rest = ''] = line.split('=').map((s) => s.trim());
    if (word) out.push({ kind: kind.v, level, cat: kind.cat, icon: kind.icon, word, aliases: rest.split(',').map((s) => s.trim()).filter(Boolean), decoy: null });
  }
  return out;
}

/** Vale el nombre, sus otras formas o, en jugadores, el apellido; se perdona alguna
 *  letra mal, salvo que lo escrito sea otro de la lista (Pedro no es Pedri) */
export function matchesFootball(guess, secret, all = []) {
  const g = normalize(guess);
  if (!g) return false;
  const names = namesOf(secret);
  if (names.includes(g)) return true;
  if (all.some((w) => w.kind === secret.kind && namesOf(w).includes(g))) return false;
  return names.some((n) => distance(g, n) <= (n.length >= 9 ? 2 : n.length >= 5 ? 1 : 0));
}

function namesOf({ kind, word, aliases }) {
  const names = [word, ...aliases];
  if (kind === KINDS.Jugadores.v) {
    const parts = word.split(/\s+/);
    for (let i = 1; i < parts.length; i++) names.push(parts.slice(i).join(' '));
  }
  return names.map(normalize);
}

/** Letras que hay que cambiar, poner o quitar para pasar de a a b */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
