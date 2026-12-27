// Efectos de sonido sintetizados con Web Audio (sin archivos) y vibración.
// Uso: sfx.play('tick'); sfx.muted = true;

let ctx = null;
let master = null;
const state = { muted: localStorage.getItem('ward-muted') === '1' };

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// el navegador solo deja sonar tras un gesto del usuario
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => ac(), { once: false, passive: true });

function tone({ f = 440, f2 = null, t = 0, d = 0.15, type = 'sine', v = 0.3, attack = 0.005 }) {
  const c = ac(); if (!c) return;
  const now = c.currentTime + t;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, now);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + d);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(v, now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + d);
  o.connect(g).connect(master);
  o.start(now);
  o.stop(now + d + 0.05);
}

function noise({ t = 0, d = 0.5, v = 0.5, from = 2000, to = 60 }) {
  const c = ac(); if (!c) return;
  const now = c.currentTime + t;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * d), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(from, now);
  filter.frequency.exponentialRampToValueAtTime(to, now + d);
  const g = c.createGain();
  g.gain.setValueAtTime(v, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + d);
  src.connect(filter).connect(g).connect(master);
  src.start(now);
}

/** Golpe seco de ficha contra la mesa */
function knock({ t = 0, f = 900, v = 0.3 }) {
  tone({ f, f2: f * 0.55, t, d: 0.045, type: 'triangle', v });
  noise({ t, d: 0.035, v: v * 0.6, from: 5200, to: 900 });
}

/** Siseo continuo de la mecha. fuseOn(k) con k de 0 a 1 sube la intensidad. */
let hiss = null;
function fuseOn(k) {
  const c = state.muted ? null : ac();
  if (!c) return fuseOff();
  if (!hiss) {
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (Math.random() < 0.004 ? 2.6 : 0.55); // con crepitar
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 5200; f.Q.value = 0.6;
    const g = c.createGain(); g.gain.value = 0.0001;
    src.connect(f).connect(g).connect(master); src.start();
    hiss = { src, g, f };
  }
  hiss.g.gain.setTargetAtTime(0.02 + k * 0.05, c.currentTime, 0.12);
  hiss.f.frequency.setTargetAtTime(4600 + k * 2600, c.currentTime, 0.2);
}
function fuseOff() {
  if (!hiss) return;
  const { src, g } = hiss; hiss = null;
  g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
  src.stop(ctx.currentTime + 0.15);
}

const SOUNDS = {
  tile: () => knock({ f: 820 + Math.random() * 160, v: 0.24 }),
  deal: () => { noise({ d: 0.09, v: 0.16, from: 1400, to: 4200 }); knock({ t: 0.07, f: 420, v: 0.12 }); },
  stamp: () => { tone({ f: 170, f2: 70, d: 0.13, type: 'sine', v: 0.5 }); knock({ f: 520, v: 0.2 }); },
  pass: () => { noise({ d: 0.22, v: 0.13, from: 500, to: 2600 }); tone({ f: 130, f2: 90, t: 0.2, d: 0.09, type: 'sine', v: 0.35 }); },
  lights: () => { tone({ f: 95, f2: 55, d: 0.35, type: 'sine', v: 0.55 }); noise({ d: 0.05, v: 0.25, from: 3000, to: 500 }); },
  click: () => knock({ f: 640, v: 0.16 }),
  pop: () => tone({ f: 520, f2: 880, d: 0.09, type: 'sine', v: 0.25 }),
  join: () => { tone({ f: 523, d: 0.1, type: 'triangle', v: 0.2 }); tone({ f: 784, t: 0.08, d: 0.14, type: 'triangle', v: 0.2 }); },
  tick: () => { tone({ f: 1500, f2: 900, d: 0.025, type: 'triangle', v: 0.17 }); tone({ f: 190, d: 0.04, type: 'sine', v: 0.12 }); },
  count: () => { tone({ f: 150, f2: 80, t: 0.2, d: 0.16, type: 'sine', v: 0.6 }); knock({ t: 0.2, f: 700, v: 0.3 }); },
  go: () => { tone({ f: 880, d: 0.25, type: 'triangle', v: 0.3 }); tone({ f: 1320, t: 0.05, d: 0.25, type: 'sine', v: 0.15 }); },
  good: () => { tone({ f: 660, d: 0.09, type: 'triangle', v: 0.25 }); tone({ f: 990, t: 0.07, d: 0.16, type: 'triangle', v: 0.25 }); },
  bad: () => tone({ f: 220, f2: 140, d: 0.22, type: 'sawtooth', v: 0.12 }),
  turn: () => { tone({ f: 740, d: 0.08, type: 'sine', v: 0.3 }); tone({ f: 1110, t: 0.09, d: 0.12, type: 'sine', v: 0.3 }); },
  boom: () => {
    noise({ d: 0.09, v: 1, from: 9000, to: 1200 });                       // chasquido
    noise({ t: 0.01, d: 1.5, v: 0.95, from: 2600, to: 35 });              // cuerpo
    tone({ f: 150, f2: 28, d: 1.0, type: 'sine', v: 0.95 });              // golpe grave
    tone({ f: 72, f2: 24, t: 0.05, d: 1.4, type: 'triangle', v: 0.4 });
    for (let i = 0; i < 9; i++) knock({ t: 0.35 + Math.random() * 1.1, f: 300 + Math.random() * 900, v: 0.05 + Math.random() * 0.07 }); // cascotes
  },
  whoosh: () => noise({ d: 0.25, v: 0.15, from: 400, to: 3000 }),
  reveal: () => { [0, 0.06, 0.12].forEach((t, i) => tone({ f: [523, 659, 784][i], t, d: 0.2, type: 'triangle', v: 0.18 })); },
  rare: () => { [0, 0.07, 0.14, 0.21].forEach((t, i) => tone({ f: [784, 988, 1175, 1568][i], t, d: 0.25, type: 'sine', v: 0.18 })); },
  clash: () => { tone({ f: 300, f2: 120, d: 0.3, type: 'square', v: 0.12 }); noise({ d: 0.2, v: 0.2, from: 1500, to: 200 }); },
  drum: () => { for (let i = 0; i < 14; i++) noise({ t: i * 0.07, d: 0.06, v: 0.12 + i * 0.015, from: 900, to: 200 }); },
  win: () => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone({ f, t: i * 0.12, d: 0.3, type: 'triangle', v: 0.22 })); },
  lose: () => { [392, 330, 262].forEach((f, i) => tone({ f, t: i * 0.18, d: 0.35, type: 'triangle', v: 0.2 })); },
  flip: () => noise({ d: 0.15, v: 0.2, from: 2500, to: 800 }),
};

const VIBES = { bad: 60, boom: [80, 40, 220], turn: 30, good: 20, win: [40, 60, 40, 60, 120] };

export const sfx = {
  play(name) {
    if (!state.muted) { try { SOUNDS[name]?.(); } catch { /* sin audio */ } }
    if (VIBES[name] && localStorage.getItem('ward-vibe') !== '0') navigator.vibrate?.(VIBES[name]);
  },
  fuse(k) { if (k === null) fuseOff(); else fuseOn(k); },
  get muted() { return state.muted; },
  set muted(v) { state.muted = !!v; if (v) fuseOff(); localStorage.setItem('ward-muted', v ? '1' : '0'); },
};
