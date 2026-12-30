// Arte 3D propio (img/arte, generado con scripts/arte3d/arte.py).
import { esc } from './ui.js';

const PORTADAS = { rareza: 'rareza', bomba: 'bomba-portada', impostor: 'mascara', 'impostor-futbol': 'mascara-futbol', cadena: 'cadena', regla: 'regla', manos: 'manos' };

export const art = (name, cls = '') => `<img class="${cls}" src="img/arte/${name}.webp" alt="" decoding="async" draggable="false">`;
export const gameArt = (g) => art(PORTADAS[g.id] || 'icono', 'game-art');

/** Palabra escrita con fichas de letras que se van dando la vuelta */
export function fichas(word, delay = 0) {
  const parts = String(word).trim().split(/\s+/);
  let i = 0;
  const n = Math.max(...parts.map((p) => [...p].length));
  return `<div class="fichas" style="--n:${n};--d:${delay}s" role="img" aria-label="${esc(word)}">${parts.map((p) => `<span>${[...p].map((c) => `<span class="ficha" style="--i:${i++}" aria-hidden="true">${esc(c)}</span>`).join('')}</span>`).join('')}</div>`;
}
