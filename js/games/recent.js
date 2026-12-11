// Memoria de lo que ya ha salido, guardada en el navegador del anfitrión, para que
// partidas seguidas no repitan temas, palabras ni reglas.
const KEY = 'ward-recent-';

function load(name) {
  try { return JSON.parse(localStorage.getItem(KEY + name) || '[]'); } catch { return []; }
}

/** Marca ids como usados (los más recientes al final). Guarda como mucho `keep`. */
export function markUsed(name, ids, keep = 400) {
  try {
    const list = load(name).filter((x) => !ids.includes(x)).concat(ids);
    localStorage.setItem(KEY + name, JSON.stringify(list.slice(-keep)));
  } catch { /* sin almacenamiento: no pasa nada */ }
}

/**
 * Baraja `items` poniendo primero los que no han salido hace poco y, al final,
 * los usados, del más antiguo al más reciente.
 */
export function freshOrder(name, items, idOf = (x) => x) {
  const recent = load(name);
  const pos = new Map(recent.map((id, i) => [id, i]));
  const fresh = shuffle(items.filter((x) => !pos.has(idOf(x))));
  const used = items.filter((x) => pos.has(idOf(x))).sort((a, b) => pos.get(idOf(a)) - pos.get(idOf(b)));
  return fresh.concat(used);
}

export function isRecent(name, id, last = 30) {
  return load(name).slice(-last).includes(id);
}

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
