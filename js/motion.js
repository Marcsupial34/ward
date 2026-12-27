// Movimiento: curvas de muelle y utilidades sobre la Web Animations API.
export const SPRING = getComputedStyle(document.documentElement).getPropertyValue('--muelle').trim() || 'ease-out';
export const OUT = 'cubic-bezier(.16, 1, .3, 1)';
export const IN = 'cubic-bezier(.6, 0, .9, .4)';
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Anima y devuelve una promesa. Si el usuario pide menos movimiento, salta al final. */
export function anim(el, frames, opts = {}) {
  if (!el) return Promise.resolve();
  const o = typeof opts === 'number' ? { duration: opts } : { ...opts };
  if (calm()) { o.duration = 1; o.delay = 0; }
  let a;
  try { a = el.animate(frames, { easing: OUT, fill: 'backwards', ...o }); } catch { a = el.animate(frames, { fill: 'backwards', ...o, easing: 'ease-out' }); }
  return a.finished.catch(() => {});
}

/** Solo toca el DOM si cambió el contenido, para no repetir animaciones ya hechas */
export function setHTML(el, html) {
  if (el && el._html !== html) { el._html = html; el.innerHTML = html; }
}

/** Sacudida que se apaga sola */
export function shake(el, px = 14, ms = 650) {
  if (calm() || !el) return;
  const n = 14;
  el.animate(Array.from({ length: n + 1 }, (_, i) => {
    const k = (1 - i / n) ** 1.6 * px;
    return { transform: i === n ? 'none' : `translate(${(Math.random() * 2 - 1) * k}px, ${(Math.random() * 2 - 1) * k}px) rotate(${(Math.random() - 0.5) * k * 0.12}deg)` };
  }), { duration: ms, easing: 'linear' });
}

/** El elemento se inclina hacia el puntero (variables --rx, --ry y --ry-n) */
export function tilt(el, target = el, max = 13) {
  const set = (x, y) => {
    target.style.setProperty('--rx', `${(-y * max).toFixed(2)}deg`);
    target.style.setProperty('--ry', `${(x * max).toFixed(2)}deg`);
    target.style.setProperty('--ry-n', x.toFixed(3));
  };
  let raf = 0, tx = 0, ty = 0, cx = 0, cy = 0, over = false;
  const loop = (t) => {
    if (!el.isConnected) return;
    if (!over && !calm()) { tx = Math.sin(t / 1300) * 0.55; ty = Math.cos(t / 1700) * 0.3; } // respira sola
    cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12;
    set(cx, cy);
    raf = requestAnimationFrame(loop);
  };
  el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); over = true; tx = ((e.clientX - r.left) / r.width) * 2 - 1; ty = ((e.clientY - r.top) / r.height) * 2 - 1; });
  for (const ev of ['pointerleave', 'pointercancel']) el.addEventListener(ev, () => { over = false; });
  raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}
