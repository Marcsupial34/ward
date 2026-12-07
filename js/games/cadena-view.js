// Vista de Cadena Mortal (lado jugador).
import { normalize } from '../lexicon.js';
import { h, esc } from '../ui.js';

export default function createCadenaView(root, api) {
  root.innerHTML = `
    <div class="arena cadena" style="--accent:#fbbf24">
      <header class="arena-top">
        <div class="arena-meta"><span class="turn-line"></span><span class="secs"></span></div>
        <div class="timer"><div class="timer-bar"></div></div>
        <div class="chain"></div>
        <div class="need-line"></div>
        <div class="mutators"></div>
        <div class="live-typing">&nbsp;</div>
        <form class="answer" autocomplete="off">
          <input class="answer-input" maxlength="30" autocomplete="off" autocorrect="off"
            autocapitalize="none" spellcheck="false" enterkeyhint="send" aria-label="Tu palabra" />
          <button class="btn btn-primary" type="submit">Enviar</button>
        </form>
        <div class="feedback" aria-live="polite"></div>
      </header>
      <div class="last-event"></div>
      <section class="table"></section>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const input = $('.answer-input');
  const form = $('.answer');
  const feedback = $('.feedback');
  let state = null;
  let lastTyping = 0, typingTimer = 0, lastTurnKey = '', lastEventKey = '', raf = 0;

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
    if (!w.startsWith(state.need)) return say(`Tiene que empezar por ${state.need.toUpperCase()}`, 'bad');
    clearTimeout(typingTimer);
    api.send({ type: 'submit', word: input.value });
  });

  const myTurn = () => state && state.phase === 'play' && state.current === api.me();
  function say(msg, kind = '') { feedback.textContent = msg; feedback.className = 'feedback ' + kind; }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!state) return;
    const bar = $('.timer-bar');
    if (state.phase === 'play') {
      const left = Math.max(0, state.deadline - api.hostNow());
      bar.style.width = `${(left / (state.deadline - state.turnStart)) * 100}%`;
      bar.classList.toggle('urgent', left < 2500);
      $('.secs').textContent = `${(left / 1000).toFixed(1)} s`;
    } else { bar.style.width = state.phase === 'intro' ? '100%' : '0%'; $('.secs').textContent = ''; }
  }
  raf = requestAnimationFrame(loop);

  function update(s) {
    state = s;
    const mine = s.current === api.me();
    const arena = $('.arena');
    arena.classList.toggle('my-turn', s.phase === 'play' && mine);
    arena.classList.toggle('exploded', s.phase === 'fail');
    $('.turn-line').innerHTML = s.phase === 'intro' ? h`Empieza <b>${api.playerName(s.current)}</b>`
      : s.phase === 'fail' ? '💥 ¡Cadena rota!'
      : mine ? '<b class="you">¡Te toca!</b>' : h`Turno de <b>${api.playerName(s.current)}</b>`;
    const chain = s.chain.slice(-4);
    $('.chain').innerHTML = chain.map((c, i) => `<span class="link ${i === chain.length - 1 ? 'last' : ''}">${esc(c.word)}</span>`).join('<span class="arrow">→</span>');
    $('.need-line').innerHTML = h`Empieza por <b class="need">${s.need.toUpperCase()}</b><span class="muted small"> (${s.needKind})</span>`;
    $('.mutators').innerHTML = s.mutators.map((m) => `<span class="mut ${m === s.newMutator ? 'new' : ''}">${esc(m)}</span>`).join('');
    $('.live-typing').innerHTML = !mine && s.phase === 'play' && s.typing ? esc(s.typing) : '&nbsp;';

    const turnKey = `${s.current}:${s.turnStart}:${s.phase}`;
    if (turnKey !== lastTurnKey) {
      lastTurnKey = turnKey;
      input.value = '';
      if (s.phase === 'play' && mine) { input.disabled = false; input.focus(); say(''); }
    }
    input.disabled = !(s.phase === 'play' && mine);
    input.placeholder = mine ? `Palabra que empiece por ${s.need.toUpperCase()}…` : 'Espera tu turno';
    form.querySelector('button').disabled = input.disabled;

    const ev = s.last;
    const evKey = ev ? JSON.stringify(ev) + s.turnStart : '';
    if (ev && evKey !== lastEventKey) {
      lastEventKey = evKey;
      const el = $('.last-event');
      el.innerHTML = ev.fail
        ? h`⏰ <b>${api.playerName(ev.pid)}</b> no encontró palabra con ${ev.need.toUpperCase()}${ev.out ? ' y queda eliminado 💀' : ''}`
        : h`✅ <b>${api.playerName(ev.pid)}</b>: ${ev.word}`;
      if (s.newMutator) el.innerHTML += h`<div class="mut-new">⚠️ Nueva regla: <b>${s.newMutator}</b></div>`;
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
      if (ev.fail && ev.pid === api.me()) navigator.vibrate?.(250);
    }

    $('.table').innerHTML = s.players.map((p) => h`
      <div class="seat ${p.pid === s.current && s.phase !== 'intro' ? 'current' : ''} ${p.lives <= 0 ? 'dead' : ''} ${p.pid === api.me() ? 'me' : ''}">
        <span class="seat-name">${p.pid === s.current && p.lives > 0 ? '⛓️ ' : ''}${api.playerName(p.pid)}${api.isAway(p.pid) ? ' 👀' : ''}</span>
        <span class="hearts">${p.lives > 0 ? '❤️'.repeat(p.lives) : '💀'}</span>
        <span class="muted small">${String(p.words)} palabra${p.words === 1 ? '' : 's'}</span>
      </div>`).join('');
  }

  return {
    update,
    reply(r) { say(r.msg, r.ok ? 'good' : 'bad'); if (!r.ok) input.focus(); },
    destroy() { cancelAnimationFrame(raf); clearTimeout(typingTimer); root.innerHTML = ''; },
  };
}
