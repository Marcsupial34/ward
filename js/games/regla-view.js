// Vista de Regla Rara (lado jugador).
import { ruleTest } from './regla-rules.js';
import { normalize } from '../lexicon.js';
import { h, esc } from '../ui.js';
import { icon, hearts } from '../icons.js';
import { entryRow, playReveal, makeTicker, standingsHTML, STEP } from './fx.js';

export default function createReglaView(root, api) {
  // api: { send(payload), me(), playerName(pid), hostNow() }
  root.innerHTML = `
    <div class="arena" style="--accent:#25b5c9">
      <header class="arena-top">
        <div class="arena-meta"><span class="round"></span><span class="secs"></span></div>
        <div class="timer"><div class="timer-bar"></div></div>
        <div class="rule"></div>
        <form class="answer" autocomplete="off">
          <input class="answer-input" maxlength="30" autocomplete="off" autocorrect="off"
            autocapitalize="none" spellcheck="false" enterkeyhint="send" placeholder="Tu palabra…" aria-label="Tu palabra" />
          <button class="btn btn-primary" type="submit">Enviar</button>
        </form>
        <div class="feedback" aria-live="polite"></div>
      </header>
      <section class="arena-mid"></section>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const input = $('.answer-input');
  const form = $('.answer');
  const feedback = $('.feedback');
  const mid = $('.arena-mid');
  let state = null;
  let lastKey = '';
  let raf = 0;
  let stopReveal = null;
  const tick = makeTicker(api.sfx);

  // Antitrampas: nada de pegar o arrastrar texto
  for (const ev of ['paste', 'drop']) input.addEventListener(ev, (e) => { e.preventDefault(); say('Aquí se teclea: pegar no está permitido', 'bad'); });

  input.addEventListener('input', () => {
    if (!state || state.phase !== 'play') return;
    const n = normalize(input.value);
    if (n.length >= 2 && !ruleTest(state.rule, n)) say('No cumple la regla todavía', 'hint');
    else say('');
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!state || state.phase !== 'play' || state.mine) return;
    const n = normalize(input.value);
    if (n.length < 2) return say('Escribe una palabra', 'bad');
    if (!ruleTest(state.rule, n)) return say('No cumple la regla', 'bad');
    api.send({ type: 'submit', word: input.value });
    say('Comprobando…', 'hint');
  });

  function say(msg, kind = '') {
    feedback.textContent = msg;
    feedback.className = 'feedback ' + kind;
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!state) return;
    const now = api.hostNow();
    const bar = $('.timer-bar');
    const secs = $('.secs');
    if (state.phase === 'intro') {
      const left = Math.max(0, state.playStart - now);
      bar.style.width = '100%';
      secs.textContent = '';
    } else if (state.phase === 'play') {
      const total = state.deadline - state.playStart;
      const left = Math.max(0, state.deadline - now);
      bar.style.width = `${(left / total) * 100}%`;
      bar.classList.toggle('urgent', left < 4000);
      secs.textContent = `${Math.ceil(left / 1000)} s`;
      if (!state.mine) tick(left);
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

    const canType = s.phase === 'play' && !s.mine;
    input.disabled = !(s.phase === 'play' || s.phase === 'intro') || !!s.mine;
    form.querySelector('button').disabled = !canType;
    if (phaseChanged && s.phase === 'intro') { input.value = ''; say(''); }
    if (phaseChanged && s.phase === 'play') { input.focus(); }
    if (s.mine) { input.value = s.mine; }

    if (s.phase === 'intro') {
      if (phaseChanged) mid.innerHTML = `<div class="intro"><p>Ronda ${s.round} de ${s.rounds}</p><p class="muted">Una palabra, la más rara que cumpla la regla.</p></div>`;
    } else if (s.phase === 'play') {
      const ids = Object.keys(s.scores);
      mid.innerHTML = `
        <p class="muted center">${s.mine ? `Tu palabra: <b>${esc(s.mine)}</b>. Esperando al resto…` : 'Nadie ve tu palabra hasta el final. Si dos coincidís, ambos 0 puntos.'}</p>
        <div class="chips">${ids.map((pid) => `<span class="chip ${s.submitted.includes(pid) ? 'done' : ''}">${api.avatarHTML(pid)} ${s.submitted.includes(pid) ? icon('check', 'mk') : ''}${esc(api.playerName(pid))}${api.isAway(pid) ? ' · se fue de la pestaña' : ''}</span>`).join('')}</div>`;
    } else if (s.phase === 'reveal') {
      if (phaseChanged) {
        input.blur();
        say('');
        mid.innerHTML = renderReveal(s, api);
        stopReveal?.(); stopReveal = playReveal(mid, api); api.sfx.play('reveal');
      }
    }
  }

  return {
    update,
    reply(r) {
      say(r.msg, r.ok ? 'good' : 'bad'); api.sfx.play(r.ok ? 'good' : 'bad');
      if (r.ok) { input.classList.remove('ok'); void input.offsetWidth; input.classList.add('ok'); } else input.focus();
    },
    destroy() { cancelAnimationFrame(raf); stopReveal?.(); root.innerHTML = ''; },
  };
}

function renderReveal(s, api) {
  const r = s.reveal;
  const best = r.entries.find((e) => e.pid === r.bestPid);
  const order = [...r.entries].reverse();
  const rows = order.map((e, i) => entryRow(e, i, api, { best: e.pid === r.bestPid })).join('');
  const after = (order.length * STEP + 0.2).toFixed(2);
  const empty = r.empty.map((pid) => `<li class="entry none" style="animation-delay:${after}s"><span class="who">${api.avatarHTML(pid)} ${esc(api.playerName(pid))}</span><span class="word">—</span><span></span><span class="pts">0</span></li>`).join('');
  return `
    <ul class="entries">${rows}${empty}</ul>
    ${best ? `<div class="highlight late" style="animation-delay:${after}s">${icon('gem', 'mk gem')} Palabra más rara: <b>${esc(best.word)}</b> <span class="muted">(${Number(best.rarity) || 0}/100)</span></div>` : `<div class="highlight late" style="animation-delay:${after}s">Nadie puntuó esta ronda</div>`}
    <div class="late" style="animation-delay:${after}s">
    ${r.entries.some((e) => e.collided) ? `<p class="muted small legend-line">${icon('burst', 'mk bad')} Choque: misma palabra que otro jugador, anulada.</p>` : ''}
    ${r.entries.some((e) => e.bonus) ? `<p class="muted small legend-line">${icon('bolt', 'mk bonus')} +5 por ser el más rápido con una palabra de rareza &gt; 50.</p>` : ''}
    <h3 class="sub">Clasificación</h3>
    <ol class="standings">${standingsHTML(s.scores, api)}</ol></div>`;
}
