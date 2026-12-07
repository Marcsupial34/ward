// Reglas de ronda de Rareza Extrema. Compartido por anfitrión y jugadores:
// el anfitrión genera la regla y valida; el jugador la usa para avisar al instante.

const U = (s) => s.toUpperCase();
const pick = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];

const SEQS = ['br', 'bl', 'cr', 'dr', 'fr', 'gr', 'pr', 'tr', 'pl', 'cl', 'fl', 'gl', 'rr', 'll', 'ch',
  'mp', 'mb', 'nt', 'rt', 'st', 'sc', 'gu', 'qu', 'za', 'zo', 'ja', 'jo', 'ño', 'ña', 'ex', 'ue', 'ie',
  'io', 'ua', 'au', 'ei', 'tra', 'pre', 'con', 'ent', 'ero', 'esp', 'orn', 'arr', 'olo', 'ica', 'ism',
  'ble', 'ar', 'cu', 'gi', 'ge', 'ce', 'ci', 'eo', 'oa', 'ab', 'ob', 'ul', 'ir', 'ec', 'ad', 'ap', 'ins'];
const STARTS = 'abcdefghijlmnoprstuv'.split('');
const ENDS = ['a', 'o', 'e', 's', 'r', 'n', 'l', 'z', 'd', 'on', 'ia', 'or'];
const RARE_LETTERS = ['z', 'j', 'v', 'x', 'ñ', 'q', 'h', 'f', 'g', 'b', 'y', 'k', 'w'];
const PREFIXES = ['tr', 'pr', 'gr', 'es', 'in', 'co', 'ca', 'ma', 're', 'de', 'em', 'ex', 'al', 'bu', 'pa', 'mo', 'ar', 'en', 'su', 'ob'];
const SUFFIXES = ['ble', 'dad', 'ismo', 'oso', 'cion', 'mente', 'ista', 'azo', 'ito', 'ura', 'eza', 'ario', 'ante', 'ero', 'al', 'ia', 'ez', 'or'];
const PAIRS = [['z', 'r'], ['j', 'o'], ['v', 'r'], ['b', 'l'], ['ñ', 'a'], ['g', 'u'], ['h', 'e'], ['f', 'r'], ['q', 'i'], ['x', 'a'], ['p', 't'], ['c', 'z']];
const VOWELS = ['a', 'e', 'o', 'i', 'u'];

// Cada tipo: make(rnd) -> params; test(params, w); text(params)
export const RULE_TYPES = {
  contains: {
    make: (r) => ({ s: pick(SEQS, r) }),
    test: (p, w) => w.includes(p.s),
    text: (p) => `Contiene «${U(p.s)}»`,
  },
  startsEnds: {
    make: (r) => ({ a: pick(STARTS, r), b: pick(ENDS, r) }),
    test: (p, w) => w.startsWith(p.a) && w.endsWith(p.b) && w.length >= 3,
    text: (p) => `Empieza por ${U(p.a)} y acaba en ${U(p.b)}`,
  },
  lengthLetter: {
    make: (r) => ({ n: 6 + Math.floor(r() * 4), l: pick(RARE_LETTERS, r) }),
    test: (p, w) => w.length === p.n && w.includes(p.l),
    text: (p) => `Exactamente ${p.n} letras y contiene ${U(p.l)}`,
  },
  prefixLong: {
    make: (r) => ({ s: pick(PREFIXES, r), n: 7 + Math.floor(r() * 3) }),
    test: (p, w) => w.startsWith(p.s) && w.length >= p.n,
    text: (p) => `Empieza por «${U(p.s)}» y tiene ${p.n} letras o más`,
  },
  suffix: {
    make: (r) => ({ s: pick(SUFFIXES, r) }),
    test: (p, w) => w.endsWith(p.s) && w.length > p.s.length + 1,
    text: (p) => `Termina en «${U(p.s)}»`,
  },
  pair: {
    make: (r) => ({ ls: pick(PAIRS, r) }),
    test: (p, w) => p.ls.every((l) => w.includes(l)),
    text: (p) => `Contiene la ${U(p.ls[0])} y la ${U(p.ls[1])}`,
  },
  lipogram: {
    make: (r) => ({ v: pick(VOWELS, r), n: 7 + Math.floor(r() * 3) }),
    test: (p, w) => !w.includes(p.v) && w.length >= p.n,
    text: (p) => `Sin la letra ${U(p.v)} y con ${p.n} letras o más`,
  },
};

export function ruleTest(rule, normWord) {
  const t = RULE_TYPES[rule.type];
  return !!t && t.test(rule.p, normWord);
}

export function ruleText(rule) {
  return RULE_TYPES[rule.type]?.text(rule.p) ?? '';
}

/**
 * Genera una regla jugable: suficientes palabras comunes (para que nadie se quede en blanco)
 * y suficientes raras (para que haya premio por arriesgar).
 * entries: [norm, rank] (rank 0 = fuera del corpus, rarísima)
 */
export function generateRule(entries, rnd = Math.random, avoidTypes = []) {
  const types = Object.keys(RULE_TYPES);
  for (let attempt = 0; attempt < 60; attempt++) {
    let pool = types.filter((t) => !avoidTypes.includes(t));
    if (!pool.length) pool = types;
    const type = pick(pool, rnd);
    const rule = { type, p: RULE_TYPES[type].make(rnd) };
    let common = 0, rare = 0, total = 0;
    for (const [w, rank] of entries) {
      if (!ruleTest(rule, w)) continue;
      total++;
      if (rank > 0 && rank <= 6000) common++;
      else if (rank === 0 || rank > 25000) rare++;
    }
    if (common >= 6 && rare >= 25 && total >= 60 && total <= 40000) {
      return { ...rule, text: ruleText(rule), stats: { common, total } };
    }
  }
  const fallback = { type: 'contains', p: { s: 'tr' } };
  return { ...fallback, text: ruleText(fallback) };
}
