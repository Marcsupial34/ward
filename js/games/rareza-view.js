// Vista de Rareza Extrema por temas (lado jugador).
import { normalize } from '../lexicon.js';
import { h, esc } from '../ui.js';
import { icon, hearts } from '../icons.js';
import { entryRow, playReveal, makeTicker, standingsHTML, STEP } from './fx.js';

export default function createRarezaView(root, api) {
  // api: { send(payload), me(), playerName(pid), isAway(pid), hostNow() }
  root.innerHTML = `
    <div class="arena" style="--accent:#8b7cf6">
      <header class="arena-top">
        <div class="arena-meta"><span class="round"></span><span class="secs"></span></div>
        <div class="timer"><div class="timer-bar"></div></div>
        <div class="rule-label">Tema</div>
        <div class="rule"></div>
        <form class="answer" autocomplete="off">
          <input class="answer-input" maxlength="30" autocomplete="off" autocorrect="off"
            autocapitalize="none" spellcheck="false" enterkeyhint="send" placeholder="Tu respuesta…" aria-label="Tu respuesta" />
          <button class="btn btn-primary" type="submit">Enviar</button>
        </form>
        <div class="feedback" aria-live="polite"></div>
        <button class="btn force" type="button" hidden>Enviar igualmente (la votarán los demás)</button>
      </header>
      <section class="arena-mid"></section>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const input = $('.answer-input');
  const form = $('.answer');
  const feedback = $('.feedback');
  const force = $('.force');
  const mid = $('.arena-mid');
  let state = null;
  let lastKey = '';
  let raf = 0;
  let lastSent = '';
  let stopReveal = null;
  const tick = makeTicker(api.sfx);

  for (const ev of ['paste', 'drop']) input.addEventListener(ev, (e) => { e.preventDefault(); say('Aquí se teclea: pegar no está permitido', 'bad'); });
  input.addEventListener('input', () => { force.hidden = true; if (feedback.classList.contains('bad')) say(''); });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!state || state.phase !== 'play' || state.mine) return;
    if (normalize(input.value).length < 2) return say('Escribe una respuesta', 'bad');
    lastSent = input.value;
    api.send({ type: 'submit', word: input.value });
    say('Comprobando…', 'hint');
  });
  force.addEventListener('click', () => {
    if (!state || state.phase !== 'play' || state.mine) return;
    api.send({ type: 'submit', word: lastSent, force: true });
    force.hidden = true;
  });

  mid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-vote]');
    if (!b) return;
    api.send({ type: 'vote', target: b.dataset.target, v: b.dataset.vote === '1' });
  });

  function say(msg, kind = '') { feedback.textContent = msg; feedback.className = 'feedback ' + kind; }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!state) return;
    const now = api.hostNow();
    const bar = $('.timer-bar');
    const secs = $('.secs');
    const phaseTimer = (start, end) => {
      const left = Math.max(0, end - now);
      bar.style.width = `${(left / (end - start)) * 100}%`;
      bar.classList.toggle('urgent', left < 4000);
      return left;
    };
    if (state.phase === 'intro') {
      bar.style.width = '100%';
      secs.textContent = '';
    } else if (state.phase === 'play') {
      const left = phaseTimer(state.playStart, state.deadline);
      secs.textContent = `${Math.ceil(left / 1000)} s`;
      if (!state.mine) tick(left);
    } else if (state.phase === 'vote') {
      secs.textContent = `Votación · ${Math.ceil(phaseTimer(state.voteEnd - 12000, state.voteEnd) / 1000)} s`;
    } else if (state.phase === 'reveal') {
      bar.style.width = '0%';
      const left = Math.max(0, state.revealEnd - now);
      secs.textContent = state.round < state.rounds ? `Siguiente ronda en ${Math.ceil(left / 1000)}` : 'Resultados…';
    }
  }
  raf = requestAnimationFrame(loop);

  function update(s) {
    state = s;
    $('.round').textContent = `Ronda ${s.round}/${s.rounds}`;
    $('.rule').textContent = s.rule.text;
    const key = `${s.round}:${s.phase}`;
    const phaseChanged = key !== lastKey;
    lastKey = key;

    input.disabled = !(s.phase === 'play' || s.phase === 'intro') || !!s.mine;
    form.querySelector('button').disabled = !(s.phase === 'play' && !s.mine);
    if (phaseChanged && s.phase === 'intro') { input.value = ''; say(''); force.hidden = true; }
    if (phaseChanged && s.phase === 'play') input.focus();
    if (s.mine) { input.value = s.mine; force.hidden = true; }
    if (s.phase !== 'play') force.hidden = true;

    if (s.phase === 'intro') {
      if (phaseChanged) mid.innerHTML = `<div class="intro"><p>Ronda ${s.round} de ${s.rounds}</p><p class="muted">Piensa en la respuesta más rara que se te ocurra…</p></div>`;
    } else if (s.phase === 'play') {
      const ids = Object.keys(s.scores);
      mid.innerHTML = `
        <p class="muted center">${s.mine ? `Tu respuesta: <b>${esc(s.mine)}</b>. Esperando al resto…` : 'Cuanto más rara, más puntos. Si alguien dice la misma, ambos 0.'}</p>
        <div class="chips">${ids.map((pid) => `<span class="chip ${s.submitted.includes(pid) ? 'done' : ''}">${api.avatarHTML(pid)} ${s.submitted.includes(pid) ? icon('check', 'mk') : ''}${esc(api.playerName(pid))}${api.isAway(pid) ? ' · se fue de la pestaña' : ''}</span>`).join('')}</div>`;
    } else if (s.phase === 'vote') {
      if (phaseChanged) { input.blur(); say(''); api.sfx.play('whoosh'); }
      mid.innerHTML = renderVote(s, api);
    } else if (s.phase === 'reveal') {
      if (phaseChanged) { input.blur(); say(''); mid.innerHTML = renderReveal(s, api); stopReveal?.(); stopReveal = playReveal(mid, api); api.sfx.play('reveal'); }
    }
  }

  return {
    update,
    reply(r) {
      say(r.msg, r.ok ? 'good' : 'bad');
      api.sfx.play(r.ok ? 'good' : 'bad');
      if (r.ok) { input.classList.remove('ok'); void input.offsetWidth; input.classList.add('ok'); }
      force.hidden = !(r.code === 'unknown' && state?.phase === 'play');
      if (!r.ok) input.focus();
    },
    destroy() { cancelAnimationFrame(raf); stopReveal?.(); root.innerHTML = ''; },
  };
}

function renderVote(s, api) {
  const me = api.me();
  return `
    <h3 class="sub center">¿Valen estas respuestas para «${esc(s.rule.text)}»?</h3>
    <p class="muted small center">No están en mi lista. Si hay empate entre «vale» y «no vale», se acepta.</p>
    <ul class="votes">${s.pending.map((p) => {
      const mine = p.author === me;
      return `<li class="vote-row">
        <span class="who">${esc(api.playerName(p.author))}</span>
        <span class="word">${esc(p.word)}</span>
        ${mine ? '<span class="muted small">tu respuesta</span>' : `
        <span class="vote-btns">
          <button class="vote ${p.myVote === true ? 'on' : ''}" data-vote="1" data-target="${esc(p.author)}" aria-label="Vale">${icon('thumbsUp')}</button>
          <button class="vote ${p.myVote === false ? 'on' : ''}" data-vote="0" data-target="${esc(p.author)}" aria-label="No vale">${icon('thumbsDown')}</button>
        </span>`}
        <span class="muted small">${p.count}/${p.needed}</span>
      </li>`;
    }).join('')}</ul>`;
}

function renderReveal(s, api) {
  const r = s.reveal;
  const best = r.entries.find((e) => e.pid === r.bestPid);
  const order = [...r.entries].reverse(); // de menos a más: la mejor sale la última
  const rows = order.map((e, i) => entryRow(e, i, api, { best: e.pid === r.bestPid, note: e.status === 'accepted' ? icon('ballot', 'mk') : '' })).join('');
  const after = (order.length * STEP + 0.2).toFixed(2);
  const empty = r.empty.map((pid) => `<li class="entry none" style="animation-delay:${after}s"><span class="who">${api.avatarHTML(pid)} ${esc(api.playerName(pid))}</span><span class="word">—</span><span></span><span class="pts">0</span></li>`).join('');
  const legend = [
    r.entries.some((e) => e.collided) && [icon('burst', 'mk bad'), 'Choque: misma respuesta que otro jugador, anulada.'],
    r.entries.some((e) => e.status === 'accepted') && [icon('ballot', 'mk'), 'No estaba en la lista, pero la aceptasteis por votación.'],
    r.entries.some((e) => e.status === 'rejected') && [icon('x', 'mk bad'), 'Rechazada por votación.'],
    r.entries.some((e) => e.bonus) && [icon('bolt', 'mk bonus'), '+5 por ser el más rápido con una respuesta de rareza > 50.'],
  ].filter(Boolean).map(([ic, t]) => `<p class="muted small legend-line">${ic} ${esc(t)}</p>`).join('');
  return `
    <ul class="entries">${rows}${empty}</ul>
    ${best ? `<div class="highlight late" style="animation-delay:${after}s">${icon('gem', 'mk gem')} La más rara: <b>${esc(best.word)}</b> <span class="muted">(${Number(best.rarity) || 0}/100)</span></div>` : `<div class="highlight late" style="animation-delay:${after}s">Nadie puntuó esta ronda</div>`}
    <div class="late" style="animation-delay:${after}s">${legend}
    ${r.ideas.length ? `<p class="ideas">${icon('bulb', 'mk')} Nadie dijo: ${r.ideas.map((i) => h`<b>${i.word}</b> (${String(i.rarity)})`).join(', ')}</p>` : ''}
    <h3 class="sub">Clasificación</h3>
    <ol class="standings">${standingsHTML(s.scores, api)}</ol></div>`;
}
