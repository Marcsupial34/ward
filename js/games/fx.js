// Efectos compartidos por las vistas: niveles de rareza, revelado escalonado,
// puntos que suben y tic-tac de los últimos segundos.
import { esc } from '../ui.js';
import { icon } from '../icons.js';

const TIERS = [
  [30, 'Común'],
  [55, 'Poco común'],
  [75, 'Rara'],
  [90, 'Épica'],
  [101, 'Legendaria'],
];
export function tier(rarity) {
  const r = Number(rarity) || 0;
  const i = TIERS.findIndex(([max]) => r < max);
  return { i, label: TIERS[i][1] };
}
export const tierHTML = (rarity) => { const t = tier(rarity); return `<span class="tier tier-${t.i}">${t.label}</span>`; };

export const STEP = 0.45; // segundos entre fila y fila del revelado

/**
 * Fila del revelado. `e`: { pid, word, rarity, points, collided, bonus, status? }.
 * `i` es su posición en el orden de aparición (de peor a mejor).
 */
export function entryRow(e, i, api, { best, note = '' }) {
  const rejected = e.status === 'rejected';
  const dead = e.collided || rejected;
  const pts = rejected ? `${icon('x', 'mk bad')} 0` : e.collided ? `${icon('burst', 'mk bad')} 0` : `+<b data-pts="${Number(e.points) || 0}">0</b>${e.bonus ? icon('bolt', 'mk bonus') : ''}`;
  const legend = !dead && (Number(e.rarity) || 0) >= 90;
  return `
    <li class="entry ${dead ? 'collided' : ''} ${best ? 'best' : ''} ${legend ? 'legend' : ''} ${e.pid === api.me() ? 'me' : ''}" style="animation-delay:${(i * STEP).toFixed(2)}s" data-i="${i}" data-kind="${dead ? 'clash' : 'ok'}" data-rarity="${Number(e.rarity) || 0}">
      <span class="who">${api.avatarHTML ? api.avatarHTML(e.pid) : ''} ${esc(api.playerName(e.pid))}</span>
      <span class="wordcell"><span class="word">${esc(e.word)}${note}</span>${dead ? '' : tierHTML(e.rarity)}</span>
      <span class="rarity" style="animation-delay:inherit"><span class="rarity-bar" style="width:${Number(e.rarity) || 0}%;animation-delay:${(i * STEP + 0.1).toFixed(2)}s"></span><span class="rarity-num">${Number(e.rarity) || 0}</span></span>
      <span class="pts">${pts}</span>
    </li>`;
}

/** Lanza sonidos y contadores al ritmo de las filas que van apareciendo. */
export function playReveal(container, api) {
  const rows = [...container.querySelectorAll('.entry[data-i]')];
  const timers = [];
  rows.forEach((row) => {
    const i = Number(row.dataset.i);
    timers.push(setTimeout(() => {
      if (!row.isConnected) return;
      const last = i === rows.length - 1;
      const rare = Number(row.dataset.rarity);
      if (row.dataset.kind === 'clash') api.sfx?.play('clash');
      else if (last && rare >= 85) api.sfx?.play('rare');
      else api.sfx?.play('pop');
      const b = row.querySelector('[data-pts]');
      if (b) countUp(b, Number(b.dataset.pts), 700);
    }, i * STEP * 1000 + 150));
  });
  return () => timers.forEach(clearTimeout);
}

export function countUp(el, to, ms = 900) {
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    el.textContent = Math.round(to * (1 - (1 - k) ** 3));
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Tic-tac en los últimos `n` segundos: llama con los ms que quedan en cada frame. */
export function makeTicker(sfx, n = 3) {
  let last = null;
  return (leftMs) => {
    const s = Math.ceil(leftMs / 1000);
    if (s !== last) { last = s; if (s > 0 && s <= n) sfx?.play('tick'); }
  };
}

export function standingsHTML(scores, api) {
  return Object.entries(scores).sort((a, b) => b[1] - a[1])
    .map(([pid, sc], i) => `<li class="${pid === api.me() ? 'me' : ''}"><span class="pos">${i + 1}</span>${api.avatarHTML ? api.avatarHTML(pid) : ''}<span class="grow">${esc(api.playerName(pid))}</span><b>${Number(sc) || 0}</b></li>`).join('');
}
