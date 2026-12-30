// Motor léxico: normalización, validación y rareza (1–100).
// Solo lo carga el anfitrión (es quien hace de servidor autoritativo).

// letras de nombres extranjeros que no son una letra con tilde
const LETRAS = { ø: 'o', ð: 'd', ł: 'l', ß: 'ss', æ: 'ae', ı: 'i' };

/** minúsculas, sin espacios, sin tildes ni diéresis, pero respetando la ñ */
export function normalize(word) {
  const out = [];
  for (const ch of String(word).trim().toLowerCase().normalize('NFD')) {
    if (ch === '̃' && out[out.length - 1] === 'n') out[out.length - 1] = 'ñ';
    else if (/\p{M}/u.test(ch)) continue;
    else if (LETRAS[ch]) out.push(LETRAS[ch]);
    else if (/[a-zñ]/.test(ch)) out.push(ch);
  }
  return out.join('');
}

// Bandas del documento maestro (5.1): rango de frecuencia -> rareza
const BANDS = [
  [1, 500, 5, 20],
  [500, 5000, 21, 55],
  [5000, 25000, 56, 85],
];
const UNRANKED_SCORE = 98;

function interp(rank, [r0, r1, s0, s1]) {
  const t = (Math.log(rank) - Math.log(r0)) / (Math.log(r1) - Math.log(r0));
  return Math.round(s0 + Math.max(0, Math.min(1, t)) * (s1 - s0));
}

export class Lexicon {
  constructor(text) {
    this.rank = new Map(); // norm -> posición en el corpus (1 = más común)
    this.display = new Map(); // norm -> forma con tildes, si difiere
    this.unranked = new Set();
    this.all = []; // [norm, rank|0] para generar reglas
    let rank = 0;
    let inRest = false;
    for (const line of text.split('\n')) {
      const w = line.trim();
      if (!w) continue;
      if (w === '#') { inRest = true; continue; }
      const n = normalize(w);
      if (inRest) { this.unranked.add(n); this.all.push([n, 0]); continue; }
      if (this.rank.has(n)) continue;
      rank++;
      this.rank.set(n, rank);
      if (n !== w) this.display.set(n, w);
      this.all.push([n, rank]);
    }
    this.rankedCount = rank;
  }

  has(norm) { return this.rank.has(norm) || this.unranked.has(norm); }

  rarity(norm) {
    const r = this.rank.get(norm);
    if (r === undefined) return this.unranked.has(norm) ? UNRANKED_SCORE : 0;
    for (const b of BANDS) if (r <= b[1]) return interp(r, b);
    return interp(r, [25000, Math.max(this.rankedCount, 25001), 86, 97]);
  }

  /** Forma bonita para mostrar: la del diccionario con tildes, o lo que tecleó el jugador */
  pretty(norm, typed) {
    if (this.display.has(norm)) return this.display.get(norm);
    const t = String(typed || '').trim().toLowerCase();
    return normalize(t) === norm ? t : norm;
  }
}

export async function loadLexicon(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('No se pudo cargar el diccionario');
  const text = await res.text();
  onProgress?.('Preparando diccionario…');
  await new Promise((r) => setTimeout(r, 0));
  return new Lexicon(text);
}
