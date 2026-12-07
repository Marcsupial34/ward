// Vista de Rareza Extrema (lado jugador).
import { ruleTest } from './rareza-rules.js';
import { normalize } from '../lexicon.js';
import { h, esc } from '../ui.js';

export default function createRarezaView(root, api) {
  // api: { send(payload), me(), playerName(pid), hostNow() }
  root.innerHTML = `
    <div class="arena" style="--accent:#a78bfa">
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

  // Antitrampas: nada de pegar o arrastrar texto
  for (const ev of ['paste', 'drop']) input.addEventListener(ev, (e) => { e.preventDefault(); say('Aquí se teclea, nada de pegar 😉', 'bad'); });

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
      const big = mid.querySelector('.countdown');
      if (big) big.textContent = Math.ceil(left / 1000) || '¡Ya!';
    } else if (state.phase === 'play') {
      const total = state.deadline - state.playStart;
      const left = Math.max(0, state.deadline - now);
      bar.style.width = `${(left / total) * 100}%`;
      bar.classList.toggle('urgent', left < 4000);
      secs.textContent = `${Math.ceil(left / 1000)} s`;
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
      if (phaseChanged) mid.innerHTML = `<div class="intro"><p>Prepárate…</p><div class="countdown">3</div></div>`;
    } else if (s.phase === 'play') {
      const ids = Object.keys(s.scores);
      mid.innerHTML = `
        <p class="muted center">${s.mine ? `Tu palabra: <b>${esc(s.mine)}</b>. Esperando al resto…` : 'Nadie ve tu palabra hasta el final. Si dos coincidís, ambos 0 puntos.'}</p>
        <div class="chips">${ids.map((pid) => h`<span class="chip ${s.submitted.includes(pid) ? 'done' : ''}">${s.submitted.includes(pid) ? '✓ ' : ''}${api.playerName(pid)}${api.isAway(pid) ? ' 👀 se fue de la pestaña' : ''}</span>`).join('')}</div>`;
    } else if (s.phase === 'reveal') {
      if (phaseChanged) {
        input.blur();
        say('');
        mid.innerHTML = renderReveal(s, api);
      }
    }
  }

  return {
    update,
    reply(r) { say(r.msg, r.ok ? 'good' : 'bad'); if (!r.ok) input.focus(); },
    destroy() { cancelAnimationFrame(raf); root.innerHTML = ''; },
  };
}

function renderReveal(s, api) {
  const r = s.reveal;
  const best = r.entries.find((e) => e.pid === r.bestPid);
  const rows = r.entries.map((e) => h`
    <li class="entry ${e.collided ? 'collided' : ''} ${e.pid === r.bestPid ? 'best' : ''} ${e.pid === api.me() ? 'me' : ''}">
      <span class="who">${api.playerName(e.pid)}</span>
      <span class="word">${e.word}</span>
      <span class="rarity"><span class="rarity-bar" style="width:${e.rarity}%"></span><span class="rarity-num">${e.rarity}</span></span>
      <span class="pts">${e.collided ? '💥 0' : `+${e.points}`}${e.bonus ? ' ⚡' : ''}</span>
    </li>`).join('');
  const empty = r.empty.map((pid) => h`<li class="entry none"><span class="who">${api.playerName(pid)}</span><span class="word">—</span><span></span><span class="pts">0</span></li>`).join('');
  const standings = Object.entries(s.scores).sort((a, b) => b[1] - a[1])
    .map(([pid, sc], i) => h`<li><span>${String(i + 1)}. ${api.playerName(pid)}</span><b>${String(sc)}</b></li>`).join('');
  return `
    ${best ? h`<div class="highlight">💎 Palabra más rara: <b>${best.word}</b> <span class="muted">(${String(best.rarity)}/100)</span></div>` : '<div class="highlight">Nadie puntuó esta ronda 😅</div>'}
    <ul class="entries">${rows}${empty}</ul>
    ${r.entries.some((e) => e.collided) ? '<p class="muted small">💥 = choque: misma palabra que otro jugador, anulada.</p>' : ''}
    ${r.entries.some((e) => e.bonus) ? '<p class="muted small">⚡ = +5 por ser el más rápido con una palabra de rareza &gt; 50.</p>' : ''}
    <h3 class="sub">Clasificación</h3>
    <ol class="standings">${standings}</ol>`;
}
