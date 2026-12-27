// Vista de Bomba de Sílabas (lado jugador): mesa redonda con la bomba en el centro.
import { normalize } from '../lexicon.js';
import { h, esc } from '../ui.js';
import { icon } from '../icons.js';
import { art } from '../art.js';
import { Particles } from '../particles.js';
import { anim, shake, setHTML, SPRING, IN } from '../motion.js';
import { PANEL } from './bomba.js';

// Posición de la punta de la mecha en cada fotograma de img/arte/mecha.webp (img/arte/mecha.json)
const TIPS = [[0.9674, 0.2566], [0.9516, 0.2717], [0.9328, 0.2856], [0.9147, 0.2855], [0.8963, 0.2733], [0.8736, 0.2504], [0.8546, 0.2211], [0.8342, 0.1877], [0.8073, 0.1655], [0.7719, 0.1535], [0.7291, 0.1516], [0.6968, 0.1635], [0.6666, 0.186], [0.6418, 0.2111]];
const SPAN = 17; // cuánto se acerca la bomba a quien la tiene (% de la mesa)

export default function createBombaView(root, api) {
  // api: { send(payload), me(), playerName(pid), isAway(pid), hostNow() }
  root.innerHTML = `
    <div class="arena bomba" style="--accent:#dd3a26">
      <div class="bomb-top">
        <div class="turn-banner"></div>
        <form class="answer" autocomplete="off">
          <input class="answer-input" maxlength="30" autocomplete="off" autocorrect="off"
            autocapitalize="none" spellcheck="false" enterkeyhint="send" aria-label="Tu palabra" />
          <button class="btn btn-primary" type="submit">Enviar</button>
        </form>
        <div class="feedback" aria-live="polite"></div>
        <div class="typing-bubble" aria-live="off"></div>
      </div>
      <div class="stage">
        <div class="mesa"></div>
        <div class="bomb-sombra"></div>
        <div class="bomb"><div class="bomb-in">
          <div class="mecha"></div>${art('bomba')}${art('bomba-roja', 'roja')}
          <div class="bomb-syllable"></div><i class="tip"></i>
        </div></div>
        <div class="seats"></div>
        <canvas class="fx" style="width:190%;height:170%"></canvas>
      </div>
      <section class="letters"></section>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const input = $('.answer-input');
  const form = $('.answer');
  const feedback = $('.feedback');
  const stage = $('.stage'), bomb = $('.bomb'), inner = $('.bomb-in'), shadow = $('.bomb-sombra'), canvas = $('canvas.fx'), tip = $('.tip');
  const fx = new Particles(canvas);
  const onResize = () => fx.resize();
  addEventListener('resize', onResize);
  let state = null;
  let lastTyping = 0, typingTimer = 0, raf = 0;
  let lastTurnKey = '', lastEventKey = '', seatsKey = '';
  let pos = { x: 0, y: -120, lean: 0, k: 1 }; // dónde está la bomba, en % de la mesa
  let hidden = true;  // aún no ha caído a la mesa (o acaba de explotar)
  let beat = 0;       // fase del latido para el tic-tac
  let frame = -1, sparkAt = 0;

  for (const ev of ['paste', 'drop']) input.addEventListener(ev, (e) => { e.preventDefault(); say('Aquí se teclea: pegar no está permitido', 'bad'); });
  input.addEventListener('input', () => {
    if (!myTurn()) return;
    if (feedback.classList.contains('bad')) say('');
    const send = () => { lastTyping = Date.now(); api.send({ type: 'typing', text: input.value }); };
    clearTimeout(typingTimer);
    if (Date.now() - lastTyping > 120) send(); else typingTimer = setTimeout(send, 120);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!myTurn()) return;
    const w = normalize(input.value);
    if (w.length < 3) return say('Mínimo 3 letras', 'bad');
    if (!w.includes(state.syllable)) return say(`No contiene ${state.syllable.toUpperCase()}`, 'bad');
    clearTimeout(typingTimer);
    api.send({ type: 'submit', word: input.value });
  });

  const myTurn = () => state && state.phase === 'play' && state.current === api.me();
  function say(msg, kind = '') { feedback.textContent = msg; feedback.className = 'feedback ' + kind; }

  function setFuse(n) {
    if (n === frame) return;
    frame = n;
    $('.mecha').style.backgroundPosition = `${(n / (TIPS.length - 1)) * 100}% 0`;
    tip.style.left = `${TIPS[n][0] * 100}%`; tip.style.top = `${TIPS[n][1] * 100}%`;
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!state || state.phase !== 'play' || hidden) return;
    // late más rápido cuanto más dura el turno; mecha y calor se acercan a un tope sin
    // llegar nunca, así que no delatan cuándo va a explotar
    const t = Math.max(0, (api.hostNow() - state.turnStart) / 1000);
    const heat = 1 - Math.exp(-t / 5);
    const period = Math.max(0.24, 0.9 - t * 0.07);
    const b = Math.floor(t / period);
    if (b !== beat) { beat = b; api.sfx.play('tick'); }
    const ph = (t / period) % 1;
    const punch = Math.exp(-ph * 7);
    const jit = heat * 1.1;
    inner.style.transform = `translate(${(Math.random() - 0.5) * jit}px, ${(Math.random() - 0.5) * jit}px) scale(${1 + punch * (0.025 + heat * 0.05)}, ${1 + punch * (0.05 + heat * 0.05) - 0.015})`;
    inner.querySelector('.roja').style.opacity = (heat ** 1.7 * (0.6 + punch * 0.4)).toFixed(3);
    setFuse(Math.min(TIPS.length - 1, Math.round(heat * TIPS.length)));
    api.sfx.fuse(heat);
    if (now - sparkAt > 24) {
      sparkAt = now;
      const r = tip.getBoundingClientRect(), c = canvas.getBoundingClientRect();
      fx.fuse(r.left - c.left, r.top - c.top, 1 + heat * 1.6);
    }
  }
  raf = requestAnimationFrame(loop);

  /** Yo siempre abajo; el resto, en el sentido de las agujas del reloj */
  function seatAngle(i, s) {
    const n = s.players.length, me = Math.max(0, s.players.findIndex((p) => p.pid === api.me()));
    return ((90 + (360 / n) * (i - me)) * Math.PI) / 180;
  }

  function renderSeats(s) {
    const box = $('.seats');
    const key = s.players.map((p) => p.pid).join();
    if (key !== seatsKey) {
      seatsKey = key;
      box.innerHTML = s.players.map((p, i) => {
        const a = seatAngle(i, s);
        return `<div class="seat2" data-pid="${esc(p.pid)}" style="left:${50 + 44 * Math.cos(a)}%;top:${50 + 44 * Math.sin(a)}%"><span class="cara"></span><span class="seat-name"></span><span class="hearts"></span></div>`;
      }).join('');
    }
    for (const p of s.players) {
      const el = seatOf(p.pid), dead = p.lives <= 0;
      el.classList.toggle('current', p.pid === s.current && s.phase !== 'intro');
      el.classList.toggle('dead', dead);
      setHTML(el.querySelector('.cara'), dead ? `<span class="avatar dead-av">${icon('skull')}</span>` : api.avatarHTML(p.pid));
      setHTML(el.querySelector('.seat-name'), `${p.pid === api.me() ? 'Tú' : esc(api.playerName(p.pid))}${api.isAway(p.pid) ? icon('eye', 'mk away') : ''}`);
      const lost = el._lives !== undefined && p.lives < el._lives;
      el._lives = p.lives;
      const heart = (cls) => icon('heart', `life ${cls}`);
      if (lost) { const h2 = el.querySelector('.hearts'); setHTML(h2, heart('').repeat(p.lives) + heart('rota')); setTimeout(() => setHTML(h2, heart('').repeat(el._lives)), 900); }
      else if (!el.querySelector('.rota')) setHTML(el.querySelector('.hearts'), heart('').repeat(p.lives));
    }
  }
  const seatOf = (pid) => root.querySelector(`.seat2[data-pid="${CSS.escape(pid)}"]`);

  const at = (p, dy = 0, extra = 0) => `translate(${((p.x / 76) * 100).toFixed(2)}%, ${(((p.y + dy) / 76) * 100).toFixed(2)}%) rotate(${p.lean + extra}deg) scale(${p.k})`;

  /** Lleva la bomba con quien tiene el turno: cae del techo si es nueva, salta si la pasan */
  function moveBomb(s) {
    const i = s.players.findIndex((p) => p.pid === s.current);
    if (i < 0) return;
    const a = seatAngle(i, s), mine = s.current === api.me();
    const to = s.players.length === 1 ? { x: 0, y: 0, lean: 0, k: 1 } : { x: SPAN * 0.8 * Math.cos(a), y: SPAN * 0.7 * Math.sin(a) - 1, lean: Math.cos(a) * 9, k: mine ? 1.07 : 0.96 };
    const from = pos; pos = to;
    bomb.style.transform = at(to);
    shadow.style.transform = `translate(${(to.x / 46) * 100}%, ${(to.y / 17) * 100}%) scale(${to.k})`;
    if (hidden) {
      hidden = false; setFuse(0); bomb.style.visibility = ''; shadow.style.visibility = '';
      inner.style.transform = ''; inner.querySelector('.roja').style.opacity = 0;
      anim(bomb, [
        { transform: at({ ...to, lean: -22 }, -150), easing: IN },
        { transform: at({ ...to, lean: 5 }), offset: 0.42, easing: 'ease-out' },
        { transform: at({ ...to, lean: -5 }, -11), offset: 0.62, easing: 'ease-in' },
        { transform: at({ ...to, lean: 2 }), offset: 0.8 },
        { transform: at(to) }], 760);
      anim(shadow, [{ opacity: 0, transform: `${shadow.style.transform} scale(.3)` }, { opacity: 1, offset: 0.42 }, { opacity: 1 }], 760);
      setTimeout(() => { if (stage.isConnected) api.sfx.play('stamp'); }, 310);
    } else if (Math.hypot(from.x - to.x, from.y - to.y) > 1) {
      const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, lean: (to.x - from.x) * 0.9, k: 1.1 };
      setFuse(0);
      api.sfx.play('pass');
      anim(bomb, [{ transform: at(from), easing: 'cubic-bezier(.3,0,.6,1)' }, { transform: at(mid, -13), offset: 0.45, easing: 'cubic-bezier(.4,0,.7,.6)' }, { transform: `${at(to)} scale(1.05, .93)`, offset: 0.78 }, { transform: at(to) }], 480);
    }
  }

  function explode(pid) {
    api.sfx.fuse(null);
    api.sfx.play('boom');
    fx.resize();
    const r = inner.getBoundingClientRect(), c = canvas.getBoundingClientRect();
    fx.explosion(r.left + r.width * 0.462 - c.left, r.top + r.height * 0.6 - c.top, r.width * 0.31);
    hidden = true;
    bomb.style.visibility = 'hidden'; shadow.style.visibility = 'hidden';
    const flash = document.createElement('div'); flash.className = 'fogonazo'; document.body.appendChild(flash);
    anim(flash, [{ opacity: 0.75 }, { opacity: 0 }], { duration: 320, easing: 'ease-out' }).then(() => flash.remove());
    shake($('.arena'), pid === api.me() ? 24 : 14, 750);
    const mesa = $('.mesa');
    mesa.style.setProperty('--quemado', 0.9);
    setTimeout(() => mesa.style.setProperty('--quemado', 0), 1500);
    const i = state.players.findIndex((p) => p.pid === pid), a = seatAngle(i, state);
    anim(seatOf(pid)?.querySelector('.cara'), [{ transform: 'none', easing: OUTK }, { transform: `translate(${Math.cos(a) * 34}px, ${Math.sin(a) * 34}px) rotate(${Math.cos(a) >= 0 ? 24 : -24}deg)`, offset: 0.18 }, { transform: 'none' }], { duration: 1100, easing: SPRING });
  }

  function wordPop(pid, word, cls = '') {
    const seat = seatOf(pid);
    if (!seat) return;
    const el = document.createElement('div');
    el.className = `word-pop ${cls}`;
    el.textContent = word;
    seat.appendChild(el);
    setTimeout(() => el.remove(), 1700);
  }

  const boomText = (ev) => (ev.pid === api.me() ? (ev.out ? 'Te ha explotado. <b>Quedas fuera</b>' : 'Te ha explotado. <b>Pierdes una vida</b>')
    : `Le ha explotado a <b>${esc(api.playerName(ev.pid))}</b>${ev.out ? ' y queda fuera' : ''}`);

  function update(s) {
    state = s;
    const mine = s.current === api.me();
    const arena = $('.arena');
    arena.classList.toggle('my-turn', s.phase === 'play' && mine);
    arena.classList.toggle('exploded', s.phase === 'boom');
    arena.classList.toggle('intro', s.phase === 'intro');

    renderSeats(s);
    const syl = $('.bomb-syllable');
    if (syl.textContent !== s.syllable.toUpperCase() || s.phase === 'intro') {
      syl.textContent = s.phase === 'intro' ? '' : s.syllable.toUpperCase();
      const n = s.syllable.length;
      syl.style.fontSize = `calc(min(94vw, 49dvh, 460px) * ${[0, 0.15, 0.135, 0.108, 0.088][n] || 0.075})`;
      syl.style.fontStretch = ['', '125%', '118%', '100%', '88%'][n] || '75%';
      if (s.phase === 'play') anim(syl, [{ scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 420, easing: SPRING });
    }
    if (s.phase !== 'boom' && s.phase !== 'over') moveBomb(s);

    const name = api.playerName(s.current);
    setHTML($('.turn-banner'), s.phase === 'intro' ? (mine ? '<b>Empiezas tú</b>' : h`Empieza <b>${name}</b>`)
      : s.phase === 'boom' ? boomText(s.last)
      : mine ? h`Escribe una palabra con <b class="syl">${s.syllable.toUpperCase()}</b>`
      : h`La bomba la tiene <b>${name}</b>`);

    const bubble = $('.typing-bubble');
    if (s.phase === 'play' && !mine) {
      bubble.innerHTML = s.typing ? highlight(s.typing, s.syllable) : '<span class="muted">Pensando…</span>';
    } else bubble.innerHTML = '';
    bubble.hidden = s.phase === 'play' && mine;

    const turnKey = `${s.current}:${s.turnStart}:${s.phase}`;
    if (turnKey !== lastTurnKey) {
      lastTurnKey = turnKey;
      input.value = '';
      if (s.phase === 'play' && mine) { input.disabled = false; input.focus(); say(''); api.sfx.play('turn'); }
      beat = 0;
    }
    input.disabled = !(s.phase === 'play' && mine);
    input.placeholder = mine ? `Palabra con ${s.syllable.toUpperCase()}…` : 'Espera tu turno';
    form.querySelector('button').disabled = input.disabled;
    $('.bomb-top').classList.toggle('hidden-input', !(s.phase === 'play' && mine));

    const ev = s.last;
    const evKey = ev ? JSON.stringify(ev) + (ev.boom ? '' : s.turnStart) : '';
    if (ev && evKey !== lastEventKey) {
      lastEventKey = evKey;
      if (ev.boom) {
        if (s.phase === 'boom') explode(ev.pid);
        if (ev.pid === api.me()) navigator.vibrate?.([80, 40, 200]);
      } else {
        wordPop(ev.pid, ev.word);
        api.sfx.play(ev.pid === api.me() ? 'good' : 'pop');
        if (ev.bonus) { setTimeout(() => wordPop(ev.pid, '+1 vida', 'vida'), 700); api.sfx.play('rare'); }
      }
    }

    if (s.myLetters) {
      const used = new Set(s.myLetters);
      const box = $('.letters');
      setHTML(box, `<div class="letters-head"><span>Usa las 21 letras y ganas una vida</span><span class="muted"><span class="llevas"></span> de 21</span></div>
        <div class="letter-grid">${PANEL.map((l) => `<span data-l="${l}">${l.toUpperCase()}</span>`).join('')}</div>`);
      box.querySelector('.llevas').textContent = used.size;
      box.querySelectorAll('[data-l]').forEach((el) => el.classList.toggle('on', used.has(el.dataset.l)));
    } else {
      setHTML($('.letters'), '<p class="muted small center">Estás mirando: entrarás en la siguiente partida.</p>');
    }
  }

  return {
    update,
    reply(r) { say(r.msg, r.ok ? 'good' : 'bad'); if (!r.ok) { api.sfx.play('bad'); input.focus(); input.classList.remove('nope'); void input.offsetWidth; input.classList.add('nope'); } },
    destroy() { cancelAnimationFrame(raf); api.sfx.fuse(null); fx.destroy(); removeEventListener('resize', onResize); clearTimeout(typingTimer); root.innerHTML = ''; },
  };
}

const OUTK = 'cubic-bezier(.1, .8, .3, 1)';

function highlight(text, syl) {
  const n = normalize(text);
  const i = syl ? n.indexOf(syl) : -1;
  if (i < 0 || n.length !== text.length) return esc(text);
  return `${esc(text.slice(0, i))}<mark>${esc(text.slice(i, i + syl.length))}</mark>${esc(text.slice(i + syl.length))}`;
}

