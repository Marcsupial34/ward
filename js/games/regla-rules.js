// Reglas de ronda de Regla Rara. Compartido por anfitrión y jugadores:
// el anfitrión genera la regla y valida; el jugador la usa para avisar al instante.

const U = (s) => s.toUpperCase();
const pick = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];

const SEQS = ['br', 'bl', 'cr', 'dr', 'fr', 'gr', 'pr', 'tr', 'pl', 'cl', 'fl', 'gl', 'rr', 'll', 'ch',
  'mp', 'mb', 'nt', 'rt', 'st', 'sc', 'gu', 'qu', 'za', 'zo', 'ja', 'jo', 'ño', 'ña', 'ex', 'ue', 'ie',
  'io', 'ua', 'au', 'ei', 'tra', 'pre', 'con', 'ent', 'ero', 'esp', 'orn', 'arr', 'olo', 'ica', 'ism',
  'ble', 'ar', 'cu', 'gi', 'ge', 'ce', 'ci', 'eo', 'oa', 'ab', 'ob', 'ul', 'ir', 'ec', 'ad', 'ap', 'ins',
  'gl', 'tl', 'dr', 'cc', 'nn', 'xt', 'bs', 'ns', 'pt', 'ct', 'gn', 'mn', 'ps', 'zu', 'zi', 'ju', 'ji', 'je',
  'ha', 'he', 'hi', 'ho', 'hu', 'ya', 'ye', 'yo', 'gue', 'gui', 'que', 'qui', 'ai', 'oi', 'eu', 'iu', 'ui',
  'aa', 'ee', 'oo', 'lla', 'rro', 'rra', 'cha', 'cho', 'che', 'ñu', 'ñi', 'za', 'ze', 'zo', 'azo', 'izo', 'aje',
  'eja', 'ojo', 'uja', 'ura', 'oso', 'osa', 'ito', 'illa', 'ero', 'era', 'ada', 'ido', 'ida', 'ante', 'ente',
  'mbr', 'ngl', 'str', 'scr', 'spl', 'nstr', 'tra', 'tre', 'tri', 'tro', 'tru', 'bra', 'bre', 'bri', 'bro', 'bru',
  'pla', 'ple', 'pli', 'plo', 'plu', 'fla', 'fle', 'fli', 'flo', 'flu', 'cra', 'cre', 'cri', 'cro', 'cru', 'gra',
  'gre', 'gri', 'gro', 'gru', 'dra', 'dre', 'dri', 'dro', 'gal', 'gol', 'mar', 'sol', 'sal', 'mal', 'pan', 'pez',
  'cal', 'col', 'cul', 'pal', 'pel', 'pil', 'pol', 'pul', 'tal', 'tel', 'til', 'tol', 'tul', 'zan', 'zon', 'zar'];
const STARTS = 'abcdefghijlmnoprstuv'.split('');
const ENDS = ['a', 'o', 'e', 's', 'r', 'n', 'l', 'z', 'd', 'on', 'ia', 'or'];
const RARE_LETTERS = ['z', 'j', 'v', 'x', 'ñ', 'q', 'h', 'f', 'g', 'b', 'y', 'k', 'w'];
const PREFIXES = ['tr', 'pr', 'gr', 'es', 'in', 'co', 'ca', 'ma', 're', 'de', 'em', 'ex', 'al', 'bu', 'pa', 'mo', 'ar', 'en', 'su', 'ob',
  'cr', 'br', 'pl', 'fl', 'cl', 'bl', 'fr', 'dr', 'gu', 'qu', 'ch', 'll', 'za', 'ja', 've', 'vi', 'ra', 'ri', 'la', 'li',
  'mu', 'pe', 'pi', 'po', 'to', 'ta', 'te', 'sa', 'se', 'si', 'so', 'ce', 'ci', 'ga', 'go', 'fa', 'fe', 'fi', 'fo', 'ha',
  'he', 'ho', 'hu', 'im', 'an', 'ab', 'ad', 'as', 'at', 'au', 'ba', 'be', 'bo', 'di', 'do', 'du', 'na', 'ne', 'no', 'ol', 'or', 'ur', 'ut'];
const SUFFIXES = ['ble', 'dad', 'ismo', 'oso', 'cion', 'mente', 'ista', 'azo', 'ito', 'ura', 'eza', 'ario', 'ante', 'ero', 'al', 'ia', 'ez', 'or',
  'illo', 'illa', 'ote', 'ucho', 'ada', 'ido', 'aje', 'ancia', 'encia', 'ismo', 'tud', 'umbre', 'ez', 'ería', 'ero', 'era',
  'on', 'ona', 'in', 'ina', 'ano', 'ana', 'ense', 'iz', 'oz', 'uz', 'az', 'il', 'ol', 'ul', 'ar', 'er', 'ir', 'eo', 'io', 'ao',
  'grafo', 'logo', 'metro', 'fobia', 'cida', 'voro', 'teca', 'polis', 'nauta', 'scopio', 'algia', 'itis', 'oma', 'osis',
  'ble', 'mento', 'miento', 'dor', 'dora', 'tor', 'triz', 'ivo', 'iva', 'ático', 'ística', 'ico', 'ica', 'y', 'x', 'j', 'k', 'u', 'i'];
const PAIRS = [['z', 'r'], ['j', 'o'], ['v', 'r'], ['b', 'l'], ['ñ', 'a'], ['g', 'u'], ['h', 'e'], ['f', 'r'], ['q', 'i'], ['x', 'a'], ['p', 't'], ['c', 'z'],
  ['j', 'z'], ['v', 'z'], ['ñ', 'r'], ['h', 'z'], ['f', 'z'], ['j', 'v'], ['b', 'v'], ['g', 'j'], ['x', 'o'], ['q', 'z'], ['ñ', 'o'], ['y', 'r'],
  ['k', 'a'], ['w', 'a'], ['f', 'l'], ['p', 'z'], ['m', 'z'], ['ll', 'r'], ['ch', 'r'], ['rr', 'l'], ['ñ', 'l'], ['j', 'l'], ['h', 'j'], ['f', 'j']];
const TWICE = ['r', 'l', 'n', 's', 't', 'c', 'd', 'm', 'p', 'b', 'g', 'z', 'j', 'v', 'f', 'h', 'ñ', 'u', 'i'];
const NO_PAIRS = [['a', 'e'], ['a', 'o'], ['e', 'o'], ['a', 'i'], ['e', 'i'], ['o', 'i'], ['a', 'u'], ['e', 'u'], ['o', 'u'], ['r', 's'], ['n', 's'], ['l', 'r'], ['r', 't'], ['n', 'r']];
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
  startsHas: {
    make: (r) => ({ a: pick(STARTS, r), l: pick(RARE_LETTERS, r) }),
    test: (p, w) => w.startsWith(p.a) && w.slice(1).includes(p.l),
    text: (p) => `Empieza por ${U(p.a)} y lleva una ${U(p.l)}`,
  },
  twice: {
    make: (r) => ({ l: pick(TWICE, r) }),
    test: (p, w) => w.split(p.l).length - 1 >= 2,
    text: (p) => `Con dos ${U(p.l)} o más`,
  },
  thrice: {
    make: (r) => ({ l: pick(['a', 'e', 'o', 'i', 'r', 'n', 's', 'l', 'c', 't'], r) }),
    test: (p, w) => w.split(p.l).length - 1 >= 3,
    text: (p) => `Con tres ${U(p.l)} o más`,
  },
  allVowels: {
    make: () => ({}),
    test: (p, w) => [...'aeiou'].every((v) => w.includes(v)),
    text: () => 'Con las cinco vocales (A, E, I, O, U)',
  },
  oneVowel: {
    make: (r) => ({ v: pick(VOWELS, r), n: 5 + Math.floor(r() * 3) }),
    test: (p, w) => w.length >= p.n && [...'aeiouáéíóú'].every((v) => v === p.v || !w.includes(v)) && w.includes(p.v),
    text: (p) => `Solo con la vocal ${U(p.v)} y ${p.n} letras o más`,
  },
  sameEnds: {
    make: (r) => ({ n: 5 + Math.floor(r() * 4) }),
    test: (p, w) => w.length >= p.n && w[0] === w[w.length - 1],
    text: (p) => `Empieza y acaba por la misma letra (${p.n} o más letras)`,
  },
  vowelEnds: {
    make: (r) => ({ n: 8 + Math.floor(r() * 3) }),
    test: (p, w) => w.length >= p.n && 'aeiou'.includes(w[0]) && 'aeiou'.includes(w[w.length - 1]),
    text: (p) => `Empieza y acaba en vocal, con ${p.n} letras o más`,
  },
  noTwo: {
    make: (r) => ({ ls: pick(NO_PAIRS, r), n: 5 + Math.floor(r() * 3) }),
    test: (p, w) => w.length >= p.n && p.ls.every((l) => !w.includes(l)),
    text: (p) => `Sin ${U(p.ls[0])} ni ${U(p.ls[1])}, con ${p.n} letras o más`,
  },
  exact: {
    make: (r) => ({ n: 9 + Math.floor(r() * 5), a: pick(STARTS, r) }),
    test: (p, w) => w.length === p.n && w.startsWith(p.a),
    text: (p) => `Exactamente ${p.n} letras y empieza por ${U(p.a)}`,
  },
  short: {
    make: (r) => ({ n: 3 + Math.floor(r() * 2), l: pick(RARE_LETTERS, r) }),
    test: (p, w) => w.length <= p.n && w.length >= 2 && w.includes(p.l),
    text: (p) => `Como mucho ${p.n} letras y con ${U(p.l)}`,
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
export function generateRule(entries, rnd = Math.random, avoidTypes = [], avoidText = () => false) {
  const types = Object.keys(RULE_TYPES);
  for (let attempt = 0; attempt < 60; attempt++) {
    let pool = types.filter((t) => !avoidTypes.includes(t));
    if (!pool.length) pool = types;
    const type = pick(pool, rnd);
    const rule = { type, p: RULE_TYPES[type].make(rnd) };
    if (attempt < 45 && avoidText(ruleText(rule))) continue;
    let common = 0, rare = 0, total = 0;
    for (const [w, rank] of entries) {
      if (!ruleTest(rule, w)) continue;
      total++;
      if (rank > 0 && rank <= 6000) common++;
      else if (rank === 0 || rank > 25000) rare++;
    }
    if (common >= 6 && rare >= 15 && total >= 40 && total <= 40000) {
      return { ...rule, text: ruleText(rule), stats: { common, total } };
    }
  }
  const fallback = { type: 'contains', p: { s: 'tr' } };
  return { ...fallback, text: ruleText(fallback) };
}
