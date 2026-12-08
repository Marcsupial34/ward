// Vista de Bomba de Sílabas (lado jugador): mesa redonda con la bomba en el centro.
import { normalize } from '../lexicon.js';
import { h, esc } from '../ui.js';
import { icon, hearts } from '../icons.js';
import { PANEL } from './bomba.js';

const BOMB_SVG = `
<svg class="bomb-svg" viewBox="0 0 160 160" aria-hidden="true">
  <defs>
    <radialGradient id="bombBody" cx="38%" cy="34%" r="70%">
      <stop offset="0%" stop-color="#5b5b70"/>
      <stop offset="45%" stop-color="#26262f"/>
      <stop offset="100%" stop-color="#060609"/>
    </radialGradient>
    <linearGradient id="bombCap" x1="0" x2="1">
      <stop offset="0%" stop-color="#3b3b46"/><stop offset="50%" stop-color="#8a8a99"/><stop offset="100%" stop-color="#2a2a33"/>
    </linearGradient>
  </defs>
  <path class="fuse" d="M80 30 C 82 16, 96 8, 108 12 S 124 22, 128 12" fill="none" stroke="#d6b27a" stroke-width="5" stroke-linecap="round" stroke-dasharray="4 3"/>
  <rect x="68" y="26" width="24" height="16" rx="4" fill="url(#bombCap)"/>
  <circle cx="80" cy="88" r="52" fill="url(#bombBody)"/>
  <ellipse cx="62" cy="68" rx="14" ry="9" fill="#ffffff" opacity=".18" transform="rotate(-30 62 68)"/>
  <g class="spark" transform="translate(128 12)">
    <circle r="9" fill="#ffb02e" opacity=".55"/>
    <circle r="5" fill="#ffe08a"/>
    <path d="M0 -14 L2 -4 L12 -6 L4 1 L10 10 L0 4 L-9 11 L-4 1 L-12 -5 L-2 -4 Z" fill="#ffd24a"/>
  </g>
</svg>`;

export default function createBombaView(root, api) {
  // api: { send(payload), me(), playerName(pid), isAway(pid), hostNow() }
  root.innerHTML = `
    <div class="arena bomba" style="--accent:#ef6b6b">
      <div class="bomb-top">
        <div class="turn-banner"></div>
        <form class="answer" autocomplete="off">
          <input class="answer-input" maxlength="30" autocomplete="off" autocorrect="off"
            autocapitalize="none" spellcheck="false" enterkeyhint="send" aria-label="Tu palabra" />
          <button class="btn btn-primary" type="submit">Enviar</button>
        </form>
        <div class="feedback" aria-live="polite"></div>
      </div>
      <div class="stage">
        <div class="ring"></div>
        <div class="seats"></div>
        <div class="bomb-pivot"><div class="bomb-wobble">${BOMB_SVG}</div></div>
        <div class="bomb-syllable"></div>
        <div class="burst"></div>
      </div>
      <div class="typing-bubble" aria-live="off"></div>
      <section class="letters"></section>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const input = $('.answer-input');
  const form = $('.answer');
  const feedback = $('.feedback');
  const pivot = $('.bomb-pivot');
  const wobble = $('.bomb-wobble');
  let state = null;
  let lastTyping = 0, typingTimer = 0, raf = 0;
  let lastTurnKey = '', lastEventKey = '', seatsKey = '';
  let angle = 0; // rotación acumulada (siempre gira hacia delante)
  let beat = 0;  // fase del latido para el tic-tac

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

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!state || state.phase !== 'play') return;
    // late más rápido cuanto más dura el turno (sin revelar cuándo explota)
    const t = (api.hostNow() - state.turnStart) / 1000;
    const period = Math.max(0.22, 0.9 - t * 0.07);
    wobble.style.animationDuration = `${period}s`;
    // tic-tac al ritmo de la bomba: cada vez más rápido
    const b = Math.floor(t / period);
    if (b !== beat) { beat = b; api.sfx.play('tick'); }
  }
  raf = requestAnimationFrame(loop);

  function seatAngle(i, n) { return -90 + (360 / n) * i; }

  function renderSeats(s) {
    const n = s.players.length;
    const key = s.players.map((p) => `${p.pid}:${p.lives}:${p.words}:${api.isAway(p.pid)}`).join('|') + s.current + s.phase;
    if (key === seatsKey) return;
    seatsKey = key;
    $('.seats').innerHTML = s.players.map((p, i) => {
      const a = (seatAngle(i, n) * Math.PI) / 180;
      const x = 50 + 41 * Math.cos(a), y = 50 + 41 * Math.sin(a);
      const name = api.playerName(p.pid);
      return `<div class="seat2 ${p.pid === s.current && s.phase !== 'intro' ? 'current' : ''} ${p.lives <= 0 ? 'dead' : ''} ${p.pid === api.me() ? 'me' : ''}"
          data-pid="${esc(p.pid)}" style="left:${x}%;top:${y}%">
        ${p.lives <= 0 ? `<span class="avatar big dead-av">${icon('skull')}</span>` : api.avatarHTML(p.pid, 'big')}
        <span class="seat-name">${esc(name)}${p.pid === api.me() ? ' (tú)' : ''}${api.isAway(p.pid) ? icon('eye', 'mk away') : ''}</span>
        <span class="hearts">${hearts(p.lives)}</span>
      </div>`;
    }).join('');
  }

  function pointTo(s) {
    const i = s.players.findIndex((p) => p.pid === s.current);
    if (i < 0) return;
    const target = seatAngle(i, s.players.length) + 90; // la mecha apunta arriba (0°)
    let delta = ((target - angle) % 360 + 360) % 360;
    if (delta < 1 && s.phase === 'play') delta = 0;
    angle += delta;
    pivot.style.transform = `rotate(${angle}deg)`;
  }

  function burst() {
    const b = $('.burst');
    b.innerHTML = Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
      const d = 90 + Math.random() * 90;
      const c = ['#ffb02e', '#ff5a36', '#ffe08a', '#ef6b6b'][i % 4];
      return `<span style="--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;background:${c};animation-delay:${Math.random() * 60}ms"></span>`;
    }).join('') + '<div class="flash"></div>';
    b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
  }

  function wordPop(pid, word) {
    const seat = root.querySelector(`.seat2[data-pid="${CSS.escape(pid)}"]`);
    if (!seat) return;
    const el = document.createElement('div');
    el.className = 'word-pop';
    el.textContent = word;
    seat.appendChild(el);
    setTimeout(() => el.remove(), 1600);
  }

  function update(s) {
    state = s;
    const mine = s.current === api.me();
    const arena = $('.arena');
    arena.classList.toggle('my-turn', s.phase === 'play' && mine);
    arena.classList.toggle('exploded', s.phase === 'boom');
    arena.classList.toggle('intro', s.phase === 'intro');

    renderSeats(s);
    pointTo(s);
    $('.bomb-syllable').textContent = s.phase === 'intro' ? '¡YA!' : s.syllable.toUpperCase();

    const name = api.playerName(s.current);
    $('.turn-banner').innerHTML = s.phase === 'intro' ? h`Empieza <b>${name}</b>…`
      : s.phase === 'boom' ? `${icon('burst', 'mk bad')} ¡BOOM!`
      : mine ? h`<b class="you">¡TE TOCA!</b> Una palabra con <b class="syl">${s.syllable.toUpperCase()}</b>`
      : h`Turno de <b>${name}</b>`;

    const bubble = $('.typing-bubble');
    if (s.phase === 'play' && !mine) {
      bubble.innerHTML = s.typing ? highlight(s.typing, s.syllable) : h`<span class="muted">${name} está pensando…</span>`;
    } else bubble.innerHTML = '&nbsp;';

    const turnKey = `${s.current}:${s.turnStart}:${s.phase}`;
    if (turnKey !== lastTurnKey) {
      lastTurnKey = turnKey;
      input.value = '';
      if (s.phase === 'play' && mine) { input.disabled = false; input.focus(); say(''); api.sfx.play('turn'); }
      beat = 0;
    }
    input.disabled = !(s.phase === 'play' && mine);
    input.placeholder = mine ? `Palabra con ${s.syllable.toUpperCase()}…` : 'Espera a que te llegue la bomba';
    form.querySelector('button').disabled = input.disabled;
    $('.bomb-top').classList.toggle('hidden-input', !(s.phase === 'play' && mine));

    const ev = s.last;
    const evKey = ev ? JSON.stringify(ev) + (ev.boom ? '' : s.turnStart) : '';
    if (ev && evKey !== lastEventKey) {
      lastEventKey = evKey;
      if (ev.boom) {
        burst();
        api.sfx.play('boom');
        const seat = root.querySelector(`.seat2[data-pid="${CSS.escape(ev.pid)}"]`);
        seat?.classList.add('hit');
        if (ev.pid === api.me()) navigator.vibrate?.([80, 40, 200]);
        $('.turn-banner').innerHTML = `${icon('burst', 'mk bad')} ¡A <b>${esc(api.playerName(ev.pid))}</b> le explotó!${ev.out ? ' Eliminado' : ''}`;
      } else {
        wordPop(ev.pid, ev.word);
        api.sfx.play(ev.pid === api.me() ? 'good' : 'pop');
        if (ev.bonus) { wordPop(ev.pid, '+1 vida'); api.sfx.play('rare'); }
      }
    }

    if (s.myLetters) {
      const used = new Set(s.myLetters);
      $('.letters').innerHTML = `<div class="letters-head"><span>Tu abecedario</span><span class="muted small">${used.size}/21 · completo = +1 vida</span></div>
        <div class="letter-grid">${PANEL.map((l) => `<span class="${used.has(l) ? 'on' : ''}">${l.toUpperCase()}</span>`).join('')}</div>`;
    } else {
      $('.letters').innerHTML = '<p class="muted small center">Estás mirando: entrarás en la siguiente partida.</p>';
    }
  }

  return {
    update,
    reply(r) { say(r.msg, r.ok ? 'good' : 'bad'); if (!r.ok) { api.sfx.play('bad'); input.focus(); input.classList.remove('nope'); void input.offsetWidth; input.classList.add('nope'); } },
    destroy() { cancelAnimationFrame(raf); clearTimeout(typingTimer); root.innerHTML = ''; },
  };
}

function highlight(text, syl) {
  const n = normalize(text);
  const i = syl ? n.indexOf(syl) : -1;
  if (i < 0 || n.length !== text.length) return esc(text);
  return `${esc(text.slice(0, i))}<mark>${esc(text.slice(i, i + syl.length))}</mark>${esc(text.slice(i + syl.length))}`;
}

