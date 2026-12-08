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

const SOUNDS = {
  click: () => tone({ f: 660, d: 0.05, type: 'triangle', v: 0.15 }),
  pop: () => tone({ f: 520, f2: 880, d: 0.09, type: 'sine', v: 0.25 }),
  join: () => { tone({ f: 523, d: 0.1, type: 'triangle', v: 0.2 }); tone({ f: 784, t: 0.08, d: 0.14, type: 'triangle', v: 0.2 }); },
  tick: () => tone({ f: 1100, d: 0.03, type: 'square', v: 0.06 }),
  count: () => tone({ f: 660, d: 0.12, type: 'triangle', v: 0.25 }),
  go: () => { tone({ f: 880, d: 0.25, type: 'triangle', v: 0.3 }); tone({ f: 1320, t: 0.05, d: 0.25, type: 'sine', v: 0.15 }); },
  good: () => { tone({ f: 660, d: 0.09, type: 'triangle', v: 0.25 }); tone({ f: 990, t: 0.07, d: 0.16, type: 'triangle', v: 0.25 }); },
  bad: () => tone({ f: 220, f2: 140, d: 0.22, type: 'sawtooth', v: 0.12 }),
  turn: () => { tone({ f: 740, d: 0.08, type: 'sine', v: 0.3 }); tone({ f: 1110, t: 0.09, d: 0.12, type: 'sine', v: 0.3 }); },
  boom: () => { noise({ d: 0.9, v: 0.9, from: 3000, to: 40 }); tone({ f: 120, f2: 30, d: 0.6, type: 'sine', v: 0.6 }); },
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
  get muted() { return state.muted; },
  set muted(v) { state.muted = !!v; localStorage.setItem('ward-muted', v ? '1' : '0'); },
};
