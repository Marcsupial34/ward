// Vista de Manos Vacías (lado jugador): la situación, mi mano y la respuesta arriba
// (siempre a la vista aunque salga el teclado) y debajo las respuestas de todos.
import { h, esc } from '../ui.js';
import { icon } from '../icons.js';
import { anim, shake, setHTML, SPRING } from '../motion.js';
import { normalize } from '../lexicon.js';
import { answerKey, bolts } from './manos.js';
import { makeTicker, countUp, STEP } from './fx.js';

const rayos = (l) => `<span class="rayos">${icon('bolt').repeat(bolts(l))}</span>`;
const ficha = (l) => `<span class="ficha">${esc(l)}</span>`;

export default function createManosView(root, api) {
  root.innerHTML = `
    <div class="arena manos" style="--accent:#c25a00">
      <header class="arena-top">
        <div class="arena-meta"><span class="round"></span><span class="secs"></span></div>
        <div class="timer"><div class="timer-bar"></div></div>
        <div class="rule"></div>
        <div class="soltar">
          <div class="mi-mano" role="group" aria-label="Tus letras"></div>
          <form class="answer" autocomplete="off">
            <input class="answer-input" maxlength="40" autocomplete="off" autocorrect="off"
              autocapitalize="none" spellcheck="false" enterkeyhint="send" placeholder="Elige una letra…" aria-label="Tu respuesta" />
            <button class="btn btn-primary" type="submit">Soltar</button>
          </form>
          <div class="feedback" aria-live="polite"></div>
        </div>
      </header>
      <section class="ronda-manos">
        <ul class="dichas"></ul>
        <button class="btn paso" type="button"></button>
      </section>
      <section class="recuento" hidden></section>
      <section class="table"></section>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const form = $('.answer'), input = $('.answer-input'), feedback = $('.feedback');
  const handEl = $('.mi-mano'), list = $('.dichas'), rule = $('.rule');
  const tick = makeTicker(api.sfx, 3);
  let state = null, raf = 0;
  let chosen = null; // letra marcada: solo está en mi pantalla y se cambia cuando quiera
  let lastEvent = null, lastSituation = 0, lastPhase = '', lastHand = [], seenPlays = new Set();
  let noteTimer = 0, timers = [];

  scrollTo(0, 0); // si no, la primera respuesta queda debajo de la cabecera al venir de la sala

  const mine = (pid) => pid === api.me();
  function say(msg, kind = '') { clearTimeout(noteTimer); noteTimer = 0; feedback.textContent = msg; feedback.className = 'feedback ' + kind; }
  /** Aviso que se borra solo y deja paso a la ayuda de siempre */
  function note(msg, kind) { say(msg, kind); noteTimer = setTimeout(() => { noteTimer = 0; hint(); }, 3200); }
  function hint() {
    const s = state;
    if (!s) return;
    if (s.phase === 'play') say(chosen ? `Escribe algo que empiece por ${chosen.toUpperCase()}` : 'Elige una letra y responde', 'hint');
    else if (s.phase === 'settle') say(s.lastCard ? (mine(s.lastCard) ? 'Te has quedado sin letras. ¿Te lo dejan pasar?' : `${api.playerName(s.lastCard)} se ha quedado sin letras. ¿Valen sus respuestas?`) : 'Tres respuestas. ¿Valen todas?', 'hint');
    else say('');
  }

  /** Marca una letra (o ninguna). No compromete a nada */
  function choose(letter) {
    const changed = letter !== chosen;
    chosen = letter;
    for (const b of handEl.querySelectorAll('[data-letter]')) {
      const on = b.dataset.letter === letter;
      b.classList.toggle('elegida', on);
      b.setAttribute('aria-pressed', on);
    }
    input.placeholder = letter ? `${letter.toUpperCase()}…` : 'Elige una letra…';
    if (changed && !noteTimer) hint();
  }
  const typedLetter = () => answerKey(input.value)[0] ?? null;

  for (const ev of ['paste', 'drop']) input.addEventListener(ev, (e) => { e.preventDefault(); say('Aquí se teclea: pegar no está permitido', 'bad'); });

  // tocar una letra o «No vale» no quita el foco al texto: si no, el teclado del móvil se cerraría a cada toque
  for (const el of [handEl, list]) el.addEventListener('mousedown', (e) => e.preventDefault());
  handEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-letter]');
    if (!b || state?.phase !== 'play') return;
    const letter = b.dataset.letter === chosen ? null : b.dataset.letter;
    api.sfx.play('tile');
    if (typedLetter() !== letter) input.value = '';
    choose(letter);
    if (letter) input.focus({ preventScroll: true }); // dentro del toque: si no, iOS no saca el teclado
  });
  // si lo que escribo empieza por otra de mis letras, la marca la sigue («el» puede ser un artículo: espera)
  input.addEventListener('input', () => {
    const l = typedLetter();
    if (l && l !== chosen && state?.hand.includes(l) && !/^(e|l|u|el|la|lo|los|las|un|una|uno|unos|unas)$/.test(normalize(input.value))) choose(l);
    else if (feedback.classList.contains('bad')) hint();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state?.phase !== 'play') return;
    const key = answerKey(input.value);
    if (key.length < 2) return reject(chosen ? 'Escribe algo más' : 'Elige una letra y responde');
    if (!state.hand.includes(key[0])) return reject(`No tienes la ${key[0].toUpperCase()}`);
    api.send({ type: 'answer', word: input.value, situationNo: state.situationNo });
  });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-no]');
    if (b) { api.sfx.play('click'); api.send({ type: 'object', id: Number(b.dataset.no) }); }
  });
  $('.paso').addEventListener('click', () => { api.sfx.play('click'); api.send({ type: 'pass' }); });

  function reject(msg) {
    say(msg, 'bad'); api.sfx.play('bad'); input.focus();
    input.classList.remove('nope'); void input.offsetWidth; input.classList.add('nope');
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    const s = state;
    if (!s) return;
    const bar = $('.timer-bar'), secs = $('.secs'), now = api.hostNow();
    if (s.phase === 'intro') { bar.style.width = '100%'; bar.classList.remove('urgent'); secs.textContent = ''; return; }
    if (!s.end) return;
    const total = s.end - s.start;
    const left = Math.min(total, Math.max(0, s.end - now));
    bar.style.width = `${(left / total) * 100}%`;
    bar.classList.toggle('urgent', s.phase === 'play' && left < 5000);
    secs.textContent = s.phase === 'play' ? `${Math.ceil(left / 1000)} s`
      : s.phase === 'score' ? (s.last ? 'Resultados…' : `Siguiente ronda en ${Math.ceil(left / 1000)}`) : '';
    if (s.phase === 'play') tick(left);
  }
  raf = requestAnimationFrame(loop);

  function playRow(p) {
    const own = mine(p.pid), fresh = !seenPlays.has(p.id);
    const votes = p.no ? `<span class="van">${p.no} de ${p.needed}</span>` : '';
    return `<li class="dicho ${p.rejected ? 'mal' : ''} ${fresh ? 'nuevo' : ''}">
      ${ficha(p.letter)}
      <span class="dicho-txt"><b>${esc(p.word)}</b><small>${own ? 'Tú' : esc(api.playerName(p.pid))}</small></span>
      ${p.rejected ? '<span class="van">No vale</span>' : own ? votes : `${votes}<button type="button" class="no-vale ${p.mine ? 'on' : ''}" data-no="${p.id}" aria-pressed="${p.mine}">No vale</button>`}
    </li>`;
  }

  function paintTable(s) {
    const rows = s.plays.filter((p) => !p.rejected).map(playRow);
    while (rows.length < s.answers) rows.push('<li class="dicho libre"></li>');
    setHTML(list, rows.concat(s.plays.filter((p) => p.rejected).map(playRow)).join(''));
    for (const p of s.plays) seenPlays.add(p.id);
  }

  function paintHand(s) {
    const letters = [...s.hand].sort((a, b) => a.localeCompare(b, 'es'));
    setHTML(handEl, letters.map((l) => `<button type="button" class="naipe ${s.phase !== 'intro' && !lastHand.includes(l) ? 'vuelve' : ''}" data-letter="${l}" aria-label="${l.toUpperCase()}, ${bolts(l)} ${bolts(l) === 1 ? 'rayo' : 'rayos'}">${ficha(l)}${rayos(l)}</button>`).join('')
      || (s.phase === 'settle' || s.phase === 'play' ? '<p class="muted">Sin letras</p>' : ''));
    lastHand = [...s.hand];
    handEl.classList.toggle('quieta', s.phase !== 'play');
    choose(s.hand.includes(chosen) ? chosen : null);
  }

  function paintTally(s) {
    const box = $('.recuento');
    const out = s.tally.filter((t) => !t.hand.length).map((t) => (mine(t.pid) ? 'Tú' : api.playerName(t.pid)));
    box.innerHTML = h`<h3 class="sub center">${out[0] === 'Tú' ? '¡Te has quedado sin letras!' : `${out[0]} se queda sin letras`}</h3>` + `
      <ol class="cuentas">${s.tally.map((t, i) => `
        <li class="cuenta ${mine(t.pid) ? 'yo' : ''}" style="animation-delay:${(i * STEP).toFixed(2)}s">
          ${api.avatarHTML(t.pid)}
          <span class="cuenta-txt"><b>${mine(t.pid) ? 'Tú' : esc(api.playerName(t.pid))}</b><span class="restos">${t.hand.map((l) => ficha(l)).join('') || '<small>Manos vacías</small>'}</span></span>
          <span class="suma">${t.points ? `+${t.points}` : ''}</span>
          <span class="total"><b data-to="${t.total}">${t.total - t.points}</b><small>de ${s.limit}</small></span>
        </li>`).join('')}</ol>`;
    timers = [...box.querySelectorAll('[data-to]')].map((el, i) => setTimeout(() => { api.sfx.play(s.tally[i].points ? 'tile' : 'good'); countUp(el, Number(el.dataset.to), 600); }, i * STEP * 1000 + 250));
  }

  function showEvent(e) {
    const own = mine(e.pid), L = e.letter.toUpperCase();
    note(own ? `«${e.word}» no vale: recuperas la ${L}` : `«${e.word}» no vale: ${api.playerName(e.pid)} recupera la ${L}`, own ? 'bad' : 'hint');
    api.sfx.play(own ? 'bad' : 'clash');
    if (own) shake(handEl, 10, 450);
  }

  function update(s) {
    const first = !state;
    state = s;
    const phaseChanged = s.phase !== lastPhase;
    lastPhase = s.phase;
    $('.round').textContent = `Ronda ${s.round}`;

    const scoring = s.phase === 'score' || s.phase === 'over';
    $('.ronda-manos').hidden = scoring;
    $('.table').hidden = scoring;
    $('.recuento').hidden = !scoring;
    $('.soltar').hidden = scoring;

    if (s.phase === 'intro') setHTML(rule, 'Mira tus letras');
    else if (scoring) setHTML(rule, 'Recuento');
    else if (s.situationNo !== lastSituation) {
      lastSituation = s.situationNo;
      input.value = ''; // lo que estuviera a medias era para la anterior
      chosen = null;
      setHTML(rule, h`${s.situation}`);
      anim(rule, [{ transform: 'perspective(600px) rotateX(-90deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: SPRING });
      if (!first) api.sfx.play('flip');
    }

    if (s.plays.some((p) => !seenPlays.has(p.id))) api.sfx.play('stamp');
    paintTable(s);
    paintHand(s);
    form.hidden = s.phase === 'intro';
    input.readOnly = s.phase !== 'play' || !s.hand.length; // de solo lectura y no desactivado: el teclado sigue abierto entre situaciones
    form.querySelector('button').disabled = input.readOnly;
    if (phaseChanged && scoring) input.blur();
    if (phaseChanged && s.phase === 'intro') api.sfx.play('deal');
    if (phaseChanged && s.phase === 'score') paintTally(s);

    const pass = $('.paso'), passed = s.players.filter((p) => p.passed).length;
    pass.disabled = s.phase !== 'play';
    pass.setAttribute('aria-pressed', !!s.players.find((p) => mine(p.pid))?.passed);
    setHTML(pass, `${icon('repeat')} No se me ocurre nada${passed ? ` (${passed} de ${s.voters})` : ''}`);

    if (s.event && s.event.n !== lastEvent) { if (!first) showEvent(s.event); lastEvent = s.event.n; }
    else if (!noteTimer && !feedback.classList.contains('bad')) hint();

    setHTML($('.table'), s.players.map((p) => `
      <div class="seat ${mine(p.pid) ? 'me' : ''}">
        ${api.avatarHTML(p.pid)}
        <span class="seat-name">${mine(p.pid) ? 'Tú' : esc(api.playerName(p.pid))}${api.isAway(p.pid) ? icon('eye', 'mk away') : ''}</span>
        <span class="abanico" role="img" aria-label="${p.cards} letras">${'<i></i>'.repeat(Math.min(p.cards, 10))}</span>
        <small class="muted">${p.total} ${p.total === 1 ? 'rayo' : 'rayos'}</small>
      </div>`).join(''));
  }

  return {
    update,
    reply(r) {
      if (r.ok) { input.value = ''; choose(null); api.sfx.play('good'); return; }
      if (r.code === 'late') { api.sfx.play('bad'); return note(r.msg, 'bad'); }
      reject(r.msg);
    },
    destroy() { cancelAnimationFrame(raf); clearTimeout(noteTimer); timers.forEach(clearTimeout); root.innerHTML = ''; },
  };
}
