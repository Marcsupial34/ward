// Vista de Bomba de Sílabas (lado jugador).
import { normalize } from '../lexicon.js';
import { h, esc } from '../ui.js';
import { PANEL } from './bomba.js';

export default function createBombaView(root, api) {
  // api: { send(payload), me(), playerName(pid), isAway(pid), hostNow() }
  root.innerHTML = `
    <div class="arena bomba" style="--accent:#f87171">
      <header class="arena-top">
        <div class="bomb-stage">
          <div class="bomb" aria-hidden="true">💣</div>
          <div class="syllable"></div>
        </div>
        <div class="turn-line"></div>
        <div class="live-typing" aria-live="off"></div>
        <form class="answer" autocomplete="off">
          <input class="answer-input" maxlength="30" autocomplete="off" autocorrect="off"
            autocapitalize="none" spellcheck="false" enterkeyhint="send" placeholder="Palabra con la sílaba…" aria-label="Tu palabra" />
          <button class="btn btn-primary" type="submit">Enviar</button>
        </form>
        <div class="feedback" aria-live="polite"></div>
      </header>
      <div class="last-event"></div>
      <section class="table"></section>
      <section class="letters"></section>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const input = $('.answer-input');
  const form = $('.answer');
  const feedback = $('.feedback');
  let state = null;
  let lastTyping = 0;
  let typingTimer = 0;
  let lastTurnKey = '';
  let lastEventKey = '';
  let raf = 0;

  for (const ev of ['paste', 'drop']) input.addEventListener(ev, (e) => { e.preventDefault(); say('Aquí se teclea, nada de pegar 😉', 'bad'); });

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
    if (!state) return;
    const bomb = $('.bomb');
    if (state.phase === 'play') {
      // late más rápido cuanto más tiempo lleva el turno (no revela cuándo explota)
      const t = (api.hostNow() - state.turnStart) / 1000;
      bomb.style.animationDuration = `${Math.max(0.25, 1 - t * 0.08)}s`;
    }
  }
  raf = requestAnimationFrame(loop);

  function highlight(text, syl) {
    const n = normalize(text);
    const i = syl ? n.indexOf(syl) : -1;
    if (i < 0 || n.length !== text.length) return esc(text);
    return `${esc(text.slice(0, i))}<mark>${esc(text.slice(i, i + syl.length))}</mark>${esc(text.slice(i + syl.length))}`;
  }

  function update(s) {
    const prev = state;
    state = s;
    const mine = s.current === api.me();
    const root2 = $('.arena');
    root2.classList.toggle('my-turn', s.phase === 'play' && mine);
    root2.classList.toggle('exploded', s.phase === 'boom');
    $('.syllable').textContent = s.phase === 'intro' ? '¡Prepárate!' : s.syllable.toUpperCase();
    const name = api.playerName(s.current);
    $('.turn-line').innerHTML = s.phase === 'intro' ? h`Empieza <b>${name}</b>`
      : s.phase === 'boom' ? '💥 ¡BOOM!'
      : mine ? '<b class="you">¡Te toca!</b> Escribe una palabra que contenga la sílaba'
      : h`Turno de <b>${name}</b>`;
    $('.live-typing').innerHTML = !mine && s.phase === 'play' && s.typing ? highlight(s.typing, s.syllable) : '&nbsp;';

    const turnKey = `${s.current}:${s.turnStart}:${s.phase}`;
    if (turnKey !== lastTurnKey) {
      lastTurnKey = turnKey;
      input.value = '';
      if (s.phase === 'play' && mine) { input.disabled = false; input.focus(); say(''); }
    }
    input.disabled = !(s.phase === 'play' && mine);
    form.querySelector('button').disabled = input.disabled;

    // último suceso
    const ev = s.last;
    const evKey = ev ? JSON.stringify(ev) + s.turnStart : '';
    if (ev && evKey !== lastEventKey) {
      lastEventKey = evKey;
      const el = $('.last-event');
      el.innerHTML = ev.boom
        ? h`💥 A <b>${api.playerName(ev.pid)}</b> le explotó con ${ev.syllable.toUpperCase()}${ev.out ? ' y queda eliminado 💀' : ''}`
        : `✅ <b>${esc(api.playerName(ev.pid))}</b>: ${highlight(ev.word, ev.syllable)}${ev.bonus ? ' · ¡abecedario completo, +1 ❤️!' : ''}`;
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
      if (ev.boom && ev.pid === api.me()) navigator.vibrate?.(250);
    }

    $('.table').innerHTML = s.players.map((p) => h`
      <div class="seat ${p.pid === s.current && s.phase !== 'intro' ? 'current' : ''} ${p.lives <= 0 ? 'dead' : ''} ${p.pid === api.me() ? 'me' : ''}">
        <span class="seat-name">${p.pid === s.current && p.lives > 0 ? '💣 ' : ''}${api.playerName(p.pid)}${api.isAway(p.pid) ? ' 👀' : ''}</span>
        <span class="hearts">${p.lives > 0 ? '❤️'.repeat(p.lives) : '💀'}</span>
        <span class="muted small">${String(p.words)} palabra${p.words === 1 ? '' : 's'}</span>
      </div>`).join('');

    if (s.myLetters) {
      const used = new Set(s.myLetters);
      $('.letters').innerHTML = `<div class="muted small center">Usa las 21 letras para ganar una vida extra</div>
        <div class="letter-grid">${PANEL.map((l) => `<span class="${used.has(l) ? 'on' : ''}">${l.toUpperCase()}</span>`).join('')}</div>`;
    } else {
      $('.letters').innerHTML = '<p class="muted small center">Estás mirando: entrarás en la siguiente partida.</p>';
    }
    void prev;
  }

  return {
    update,
    reply(r) { say(r.msg, r.ok ? 'good' : 'bad'); if (!r.ok) input.focus(); },
    destroy() { cancelAnimationFrame(raf); clearTimeout(typingTimer); root.innerHTML = ''; },
  };
}
