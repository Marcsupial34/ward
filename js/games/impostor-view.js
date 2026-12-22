// Vista de El Impostor (lado jugador).
import { h, esc } from '../ui.js';
import { icon, hearts } from '../icons.js';
import { topicIcon } from '../topic-icons.js';

export default function createImpostorView(root, api) {
  // api: { send(payload), me(), playerName(pid), isAway(pid), hostNow() }
  root.innerHTML = `
    <div class="arena impostor" style="--accent:#2fbf8f">
      <header class="arena-top">
        <div class="arena-meta"><span class="round"></span><span class="secs"></span></div>
        <div class="timer"><div class="timer-bar"></div></div>
        <button class="secret-card hidden-secret" type="button" aria-label="Mostrar u ocultar tu palabra">
          <span class="secret-label"></span>
          <span class="secret-word"></span>
          <span class="secret-hint muted small">Toca para ver / ocultar</span>
        </button>
        <form class="answer" autocomplete="off" hidden>
          <input class="answer-input" maxlength="24" autocomplete="off" autocorrect="off"
            autocapitalize="none" spellcheck="false" enterkeyhint="send" aria-label="Tu respuesta" />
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
  const card = $('.secret-card');
  const mid = $('.arena-mid');
  let state = null;
  let lastKey = '';
  let raf = 0;
  let phaseStart = { key: '', at: 0 };
  let clueCount = 0;
  let suspenseTimer = 0;

  card.addEventListener('click', () => card.classList.toggle('hidden-secret'));
  for (const ev of ['paste', 'drop']) input.addEventListener(ev, (e) => { e.preventDefault(); say('Aquí se teclea: pegar no está permitido', 'bad'); });
  input.addEventListener('input', () => { if (feedback.classList.contains('bad')) say(''); });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!state) return;
    const text = input.value.trim();
    if (!text) return;
    if (state.phase === 'clues') {
      if (/\s/.test(text)) return say('Solo una palabra', 'bad');
      api.send({ type: 'clue', text });
    } else if (state.phase === 'shot') {
      api.send({ type: 'shot', text });
    }
  });

  mid.addEventListener('click', (e) => {
    const v = e.target.closest('[data-vote]');
    if (v && state?.phase === 'vote') api.send({ type: 'vote', target: v.dataset.vote });
    if (e.target.closest('.ready-btn')) { api.send({ type: 'ready' }); e.target.closest('.ready-btn').disabled = true; api.sfx.play('click'); }
    const flip = e.target.closest('.flip');
    if (flip && !flip.classList.contains('open')) {
      flip.classList.add('open'); api.sfx.play('flip');
      setTimeout(() => api.sfx.play(state?.impostor ? 'clash' : 'reveal'), 350);
      const rb = mid.querySelector('.ready-btn'); if (rb) rb.hidden = false;
    }
  });

  function say(msg, kind = '') { feedback.textContent = msg; feedback.className = 'feedback ' + kind; }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!state) return;
    const left = Math.max(0, state.phaseEnd - api.hostNow());
    const total = Math.max(1, state.phaseEnd - phaseStart.at);
    $('.timer-bar').style.width = `${Math.min(100, (left / total) * 100)}%`;
    $('.timer-bar').classList.toggle('urgent', left < 4000);
    $('.secs').textContent = state.phase === 'over' ? '' : `${Math.ceil(left / 1000)} s`;
  }
  raf = requestAnimationFrame(loop);

  function update(s) {
    state = s;
    const me = api.me();
    const name = (pid) => api.playerName(pid);
    const key = `${s.round}:${s.phase}:${s.current}:${s.lap}`;
    const changed = key !== lastKey;
    lastKey = key;
    if (changed) phaseStart = { key, at: api.hostNow() };

    const phaseName = { roles: 'Reparto', clues: `Pistas · vuelta ${s.lap}/${s.laps}`, vote: 'Votación', shot: 'Bala final', result: 'Resultado' }[s.phase] || '';
    $('.round').textContent = `Partida ${s.round}/${s.rounds} · ${phaseName}`;

    // carta secreta
    if (s.spectator) {
      $('.secret-label').textContent = 'Estás mirando';
      $('.secret-word').textContent = 'Entras en la siguiente partida';
      card.classList.remove('hidden-secret');
    } else if (s.impostor) {
      $('.secret-label').textContent = `Temática: ${s.category}`;
      $('.secret-word').textContent = 'ERES EL IMPOSTOR';
    } else {
      $('.secret-label').textContent = `Temática: ${s.category} · tu palabra`;
      $('.secret-word').textContent = s.word;
    }
    card.classList.toggle('is-impostor', !!s.impostor);
    if (changed && s.phase === 'roles') card.classList.remove('hidden-secret');
    card.hidden = s.phase === 'roles' && !s.spectator;

    // campo de texto
    const myClueTurn = s.phase === 'clues' && s.current === me;
    const myShot = s.phase === 'shot' && s.expelled === me;
    form.hidden = !(myClueTurn || myShot);
    if (changed) {
      input.value = '';
      say('');
      if (myClueTurn) { input.placeholder = 'Tu pista (una sola palabra)'; input.focus(); api.sfx.play('turn'); }
      if (myShot) { input.placeholder = '¿Cuál era la palabra secreta?'; input.focus(); api.sfx.play('turn'); }
      if (s.phase === 'vote' || (s.phase === 'shot' && !myShot)) api.sfx.play('whoosh');
      if (!form.hidden === false) input.blur();
    }

    if (s.phase === 'roles') {
      if (changed) mid.innerHTML = `
        <div class="intro">
          ${s.spectator ? '' : flipCard(s)}
          <p>${s.impostor ? 'No sabes la palabra. Escucha las pistas y disimula.' : 'Memoriza tu palabra. Uno de vosotros no la tiene' + (s.mode === 'camaleon' ? '… o tiene otra parecida sin saberlo.' : '.')}</p>
          <p class="muted small">${s.nImpostors > 1 ? 'Hay 2 impostores.' : 'Hay 1 impostor.'} Cada uno dará ${s.laps} pistas de una palabra.</p>
          ${s.spectator ? '' : '<button class="btn btn-primary ready-btn" hidden>¡Listo!</button>'}
        </div>`;
    } else if (s.phase === 'clues' || s.phase === 'vote' || s.phase === 'shot') {
      mid.innerHTML = renderTable(s, api) + renderPhase(s, api);
      if (s.clues.length > clueCount && s.phase === 'clues' && !changed) api.sfx.play('pop');
    } else if (s.phase === 'result') {
      if (changed) {
        // suspense: redoble antes de destapar al impostor
        mid.innerHTML = `<div class="suspense"><div class="s-title">El impostor era…</div><div class="s-dots">${icon('drum')}</div></div>`;
        api.sfx.play('drum');
        clearTimeout(suspenseTimer);
        suspenseTimer = setTimeout(() => {
          if (!mid.isConnected || state?.phase !== 'result') return;
          mid.innerHTML = renderResult(state, api) + renderTable(state, api, true);
          const imp = state.reveal.impostors.includes(api.me());
          const won = imp ? state.reveal.impWins : !state.reveal.impWins;
          api.sfx.play(state.spectator ? 'reveal' : won ? 'win' : 'lose');
        }, 2200);
      }
    }
    clueCount = s.clues.length;
    void name;
  }

  return {
    update,
    reply(r) { say(r.msg, r.ok ? 'good' : 'bad'); api.sfx.play(r.ok ? 'good' : 'bad'); if (!r.ok) input.focus(); },
    destroy() { cancelAnimationFrame(raf); clearTimeout(suspenseTimer); root.innerHTML = ''; },
  };
}

function renderTable(s, api, revealed = false) {
  const me = api.me();
  const imps = revealed ? new Set(s.reveal.impostors) : new Set();
  const rows = s.players.map((pid) => {
    const mine = s.clues.filter((c) => c.pid === pid);
    const cells = [];
    for (let lap = 1; lap <= s.laps; lap++) {
      const c = mine.find((x) => x.lap === lap);
      if (c) cells.push(c.text ? h`<span class="clue">${c.text}</span>` : '<span class="clue none">—</span>');
      else if (s.phase === 'clues' && s.current === pid && s.lap === lap) cells.push(`<span class="clue writing">${icon('pen', 'mk')}…</span>`);
      else cells.push('<span class="clue empty"></span>');
    }
    const voteBtn = s.phase === 'vote' && !s.spectator && pid !== me
      ? `<button class="vote-pick ${s.myVote === pid ? 'on' : ''}" data-vote="${esc(pid)}">${s.myVote === pid ? `${icon('check', 'mk')} Votado` : 'Votar'}</button>` : '';
    const votedMark = s.phase === 'vote' && s.voted.includes(pid) ? ` <span class="muted small">${icon('check', 'mk')} votó</span>` : '';
    const votes = revealed ? `<span class="muted small">${s.reveal.tally[pid] || 0} ${s.reveal.tally[pid] === 1 ? 'voto' : 'votos'}</span>` : '';
    return `<li class="clue-row ${s.current === pid ? 'current' : ''} ${imps.has(pid) ? 'imp' : ''} ${pid === me ? 'me' : ''}">
      <span class="who">${api.avatarHTML(pid)} ${imps.has(pid) ? icon('mask', 'mk bad') : ''}${esc(api.playerName(pid))}${pid === me ? ' (tú)' : ''}${votedMark}</span>
      <span class="clues">${cells.join('')}</span>
      ${voteBtn}${votes}
    </li>`;
  }).join('');
  return `<ul class="clue-table">${rows}</ul>`;
}

function renderPhase(s, api) {
  if (s.phase === 'clues') {
    const who = s.current === api.me() ? '<b>Te toca:</b> da una pista de una palabra. Ni muy obvia (el impostor la pillaría) ni muy rara (sospecharán de ti).' : h`Esperando la pista de <b>${api.playerName(s.current)}</b>…`;
    return `<p class="center">${who}</p>`;
  }
  if (s.phase === 'vote') return '<p class="center">¿Quién es el impostor? Vota a uno. Si hay empate, nadie es expulsado.</p>';
  if (s.phase === 'shot') {
    return s.expelled === api.me()
      ? '<p class="center"><b>¡Te han pillado!</b> Última oportunidad: si adivinas la palabra secreta, robas la victoria.</p>'
      : h`<p class="center">¡Habéis pillado a <b>${api.playerName(s.expelled)}</b>! Tiene 15 s para adivinar la palabra y robar la victoria…</p>`;
  }
  return '';
}

function renderResult(s, api) {
  const r = s.reveal;
  const imps = r.impostors.map((p) => api.playerName(p)).join(' y ');
  let why;
  if (!r.expelled) why = 'Empate en la votación: nadie fue expulsado.';
  else if (!r.caught) why = h`Expulsasteis a ${api.playerName(r.expelled)}, que era inocente.`;
  else if (r.guessed) why = h`Pillasteis a ${api.playerName(r.expelled)}, pero adivinó la palabra («${r.shot}»). ¡Remontada!`;
  else why = `Pillasteis a ${esc(api.playerName(r.expelled))}${r.shot ? ` y falló con «${esc(r.shot)}»` : ' y no supo la palabra'}.`;
  return `
    <div class="outcome ${r.impWins ? 'imp-win' : 'cit-win'}">
      <div class="reveal-name">${r.impostors.map((p) => api.avatarHTML(p)).join('')}<b>${esc(imps)}</b></div>
      <div class="outcome-title">${r.impWins ? '¡Ganan los impostores!' : '¡Ganan los ciudadanos!'}</div>
      <p>${why}</p>
      <p>La palabra era <b>${esc(r.word)}</b>${s.mode === 'camaleon' ? ` · el impostor tenía <b>${esc(r.decoy)}</b>` : ''}.</p>
      <p>${r.impostors.length > 1 ? 'Impostores' : 'Impostor'}: <b>${esc(imps)}</b></p>
    </div>`;
}

function flipCard(s) {
  const front = s.impostor
    ? `<div class="flip-face flip-front impostor">${icon('mask', 'card-ic')}<b style="font-size:22px">ERES EL IMPOSTOR</b>${topicTag(s)}</div>`
    : `<div class="flip-face flip-front citizen">${topicTag(s)}<b style="font-size:30px">${esc(s.word)}</b><span class="muted small">tu palabra secreta</span></div>`;
  return `<div class="flip" role="button" aria-label="Girar tu carta"><div class="flip-inner">
    <div class="flip-face flip-back"><span class="big-q">${icon('question')}</span><span>Toca para ver tu carta</span><span class="muted small">que nadie mire tu pantalla</span></div>
    ${front}</div></div>`;
}

/** Tema de la partida con su icono */
function topicTag(s) {
  const color = /^#[0-9a-f]{6}$/i.test(s.categoryColor) ? s.categoryColor : '#8b7cf6';
  return `<span class="topic-tag" style="--tc:${color}">${topicIcon(s.categoryIcon)}${esc(s.category)}</span>`;
}
