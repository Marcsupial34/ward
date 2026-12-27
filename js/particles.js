// Partículas en canvas: chispas de la mecha, explosión y confeti.
import { calm } from './motion.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

/** Mancha suave precalculada: mucho más barata que un degradado por partícula */
function blob(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [p, col] of stops) r.addColorStop(p, col);
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return c;
}
/** Bocanada de humo irregular, iluminada desde arriba */
function puff(light, dark) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * TAU, d = Math.random() ** 0.6 * 34, r = rnd(12, 28);
    const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
    const col = y < 58 ? light : dark;
    const gr = g.createRadialGradient(x, y - r * 0.2, 0, x, y, r);
    gr.addColorStop(0, `rgba(${col},.34)`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return c;
}
let T = null;
const textures = () => (T ??= {
  glow: blob([[0, 'rgba(255,244,205,1)'], [0.25, 'rgba(255,196,84,.75)'], [0.6, 'rgba(255,96,24,.25)'], [1, 'rgba(255,60,10,0)']]),
  fire: blob([[0, 'rgba(255,238,170,1)'], [0.35, 'rgba(255,164,40,.9)'], [0.7, 'rgba(226,58,14,.45)'], [1, 'rgba(120,10,0,0)']]),
  smoke: [puff('118,112,128', '38,38,58'), puff('98,92,112', '28,28,46'), puff('140,124,128', '48,42,58')],
});

export class Particles {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.list = []; this.raf = 0;
    this.resize();
  }

  resize() {
    const r = this.c.getBoundingClientRect(); const d = Math.min(2, window.devicePixelRatio || 1);
    this.w = r.width; this.h = r.height; this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d); this.d = d;
  }

  add(p) { if (this.list.length < 700) this.list.push({ age: 0, vx: 0, vy: 0, g: 0, drag: 0, rot: 0, vr: 0, ...p }); if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.frame(t)); } }

  frame(t) {
    const dt = Math.min(0.04, (t - this.last) / 1000); this.last = t;
    const { g } = this; g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, this.w, this.h);
    const keep = [];
    for (const p of this.list) {
      p.age += dt; if (p.age >= p.life) continue;
      keep.push(p); if (p.age < 0) continue;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      this.draw(p, p.age / p.life);
    }
    this.list = keep;
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    if (keep.length) this.raf = requestAnimationFrame((n) => this.frame(n)); else { this.raf = 0; g.clearRect(0, 0, this.w, this.h); }
  }

  draw(p, k) {
    const { g } = this;
    g.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
    if (p.kind === 'spark') {
      g.globalAlpha = (1 - k) ** 0.7; g.lineCap = 'round'; g.lineWidth = p.size * (1 - k * 0.6);
      g.strokeStyle = k < 0.25 ? '#fff6d8' : k < 0.6 ? '#ffc751' : '#ff7a26';
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * p.tail, p.y - p.vy * p.tail); g.stroke();
    } else if (p.kind === 'tex') {
      const s = p.from + (p.to - p.from) * (1 - (1 - k) ** 3);
      g.globalAlpha = p.alpha * Math.min(1, k * 10) * (1 - k) ** (p.fade || 1);
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.drawImage(p.tex, -s / 2, -s / 2, s, s); g.restore();
    } else if (p.kind === 'ring') {
      const r = p.to * (1 - (1 - k) ** 3);
      g.globalAlpha = (1 - k) ** 2; g.strokeStyle = '#ffe9bd'; g.lineWidth = 16 * (1 - k) + 1;
      g.beginPath(); g.ellipse(p.x, p.y, r, r, 0, 0, TAU); g.stroke();
    } else if (p.kind === 'shard') {
      g.globalAlpha = Math.min(1, (1 - k) * 3); g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
      g.fillStyle = p.color; g.beginPath(); p.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(...p.pts[0]); g.lineTo(...p.pts[1]); g.stroke(); g.restore();
    } else if (p.kind === 'paper') {
      const flip = Math.cos(p.age * p.flip + p.ph);
      g.globalAlpha = Math.min(1, (1 - k) * 4); g.save(); g.translate(p.x + Math.sin(p.age * 2.4 + p.ph) * 12, p.y); g.rotate(p.rot); g.scale(1, flip);
      g.fillStyle = flip > 0 ? p.color : p.back; g.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64); g.restore();
    }
  }

  /** Chispas de la mecha en (x, y) */
  fuse(x, y, power = 1) {
    if (calm()) return;
    const tx = textures();
    this.add({ kind: 'tex', tex: tx.glow, add: true, x, y, from: 26 + power * 12, to: 12, alpha: rnd(0.5, 0.95), life: 0.09 });
    for (let i = 0; i < 1 + power; i++) {
      const a = rnd(0, TAU), v = rnd(50, 190) * (0.75 + power * 0.3);
      this.add({ kind: 'spark', add: true, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, g: 330, drag: 1.4, size: rnd(1, 2.3), tail: 0.028, life: rnd(0.16, 0.5) });
    }
    if (Math.random() < 0.16) this.add({ kind: 'tex', tex: tx.smoke[0], x, y: y - 6, vx: rnd(-8, 14), vy: rnd(-46, -28), from: 8, to: rnd(34, 58), alpha: 0.4, rot: rnd(0, TAU), vr: rnd(-1, 1), life: rnd(0.8, 1.5) });
  }

  explosion(x, y, R) {
    if (calm()) return;
    const tx = textures();
    this.add({ kind: 'tex', tex: tx.glow, add: true, x, y, from: R * 2, to: R * 5, alpha: 1, life: 0.34 });
    this.add({ kind: 'ring', add: true, x, y, to: R * 3, life: 0.6 });
    for (let i = 0; i < 26; i++) { // humo que se abre y sube
      const a = rnd(0, TAU), v = rnd(0.5, 3.1) * R;
      this.add({ kind: 'tex', tex: tx.smoke[i % 3], x: x + Math.cos(a) * R * 0.2, y: y + Math.sin(a) * R * 0.2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, g: -26, drag: 3.4, from: R * 0.5, to: rnd(1.3, 2.2) * R, alpha: 0.85, rot: rnd(0, TAU), vr: rnd(-0.8, 0.8), life: rnd(1.1, 2.1), age: -rnd(0, 0.1) });
    }
    for (let i = 0; i < 22; i++) { // bola de fuego por encima
      const a = rnd(0, TAU), v = rnd(0.4, 3.4) * R;
      this.add({ kind: 'tex', tex: tx.fire, add: true, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: -40, drag: 4.6, from: R * 0.7, to: rnd(0.8, 1.5) * R, alpha: 0.75, life: rnd(0.3, 0.68), fade: 1.4 });
    }
    for (let i = 0; i < 80; i++) {
      const a = rnd(0, TAU), v = rnd(2, 9.5) * R;
      this.add({ kind: 'spark', add: true, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 620, drag: 2.3, size: rnd(1.2, 3.4), tail: 0.035, life: rnd(0.45, 1.25) });
    }
    for (let i = 0; i < 16; i++) { // trozos de carcasa
      const a = rnd(0, TAU), v = rnd(2.4, 6) * R, s = rnd(0.07, 0.19) * R;
      this.add({ kind: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - R, g: 1250, drag: 0.9, rot: rnd(0, TAU), vr: rnd(-14, 14), color: i % 4 ? '#11131f' : '#e9a92c', pts: [[-s, -s * rnd(0.4, 1)], [s * rnd(0.5, 1), -s], [s, s * rnd(0.2, 0.8)], [-s * rnd(0.2, 0.9), s]], life: rnd(0.9, 1.5) });
    }
  }

  confetti(colors) {
    if (calm()) return;
    for (const side of [-1, 1]) for (let i = 0; i < 85; i++) {
      const a = -Math.PI / 2 - side * rnd(0.12, 0.85), v = rnd(0.7, 1.75) * this.h, c = colors[i % colors.length];
      this.add({ kind: 'paper', x: side < 0 ? -10 : this.w + 10, y: this.h * 0.72, vx: Math.cos(a) * v * 0.55, vy: Math.sin(a) * v, g: 520, drag: 1.75, rot: rnd(0, TAU), vr: rnd(-5, 5), size: rnd(8, 15), flip: rnd(5, 13), ph: rnd(0, TAU), color: c, back: `color-mix(in srgb, ${c} 65%, #000)`, life: rnd(3, 5), age: -rnd(0, 0.25) });
    }
  }

  destroy() { cancelAnimationFrame(this.raf); this.list = []; this.raf = 0; }
}
