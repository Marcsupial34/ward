// Vista de El Impostor (lado jugador): reparto de cartas, pistas, votación y veredicto.
import { h, esc } from '../ui.js';
import { icon } from '../icons.js';
import { topicIcon } from '../topic-icons.js';
import { art, fichas } from '../art.js';
import { verdictMs } from './impostor.js';
import { anim, wait, setHTML, tilt, shake, SPRING, IN } from '../motion.js';

export default function createImpostorView(root, api, accent = '#0e8a5a') {
  // api: { send(payload), me(), playerName(pid), avatarHTML(pid), isAway(pid), hostNow(), sfx }
  root.innerHTML = `
    <div class="arena impostor" style="--accent:${accent}">
      <header class="arena-top">
        <div class="arena-meta"><span class="round"></span><span class="secs"></span></div>
        <div class="timer"><div class="timer-bar"></div></div>
        <button class="secreto" type="button" aria-label="Mostrar u ocultar tu palabra" hidden></button>
        <form class="answer" autocomplete="off" hidden>
          <input class="answer-input" maxlength="24" autocomplete="off" autocorrect="off"
            autocapitalize="none" spellcheck="false" enterkeyhint="send" aria-label="Tu respuesta" />
          <button class="btn btn-primary" type="submit">Enviar</button>
        </form>
        <div class="feedback" aria-live="polite"></div>
      </header>
      <section class="arena-mid"></section>
      <div class="foco"></div>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const input = $('.answer-input');
  const form = $('.answer');
  const feedback = $('.feedback');
  const secret = $('.secreto');
  const mid = $('.arena-mid');
  const foco = $('.foco');
  let state = null;
  let lastKey = '';
  let raf = 0;
  let phaseAt = 0;       // cuándo empezó a correr el reloj de esta fase
  let clueCount = 0;
  let scene = 0;         // cada escena animada cancela la anterior
  let stopTilt = null;
  let peekTimer = 0;     // en persona la carta se vuelve a tapar sola
  let shotOpen = false;  // terminó el careo y ya se puede disparar la bala final

  const name = (pid) => (pid === api.me() ? 'Tú' : esc(api.playerName(pid)));

  secret.addEventListener('click', () => {
    const covered = secret.classList.toggle('tapado');
    api.sfx.play('tile');
    clearTimeout(peekTimer);
    if (!state?.talk) return;
    paintSecret(state);
    if (!covered) peekTimer = setTimeout(() => { secret.classList.add('tapado'); if (state) paintSecret(state); }, 4000);
  });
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
    if (v && state?.phase === 'vote') { api.send({ type: 'vote', target: v.dataset.vote }); api.sfx.play('stamp'); }
    const rb = e.target.closest('.ready-btn');
    if (rb) { api.send({ type: 'ready' }); rb.disabled = true; rb.textContent = 'Esperando al resto'; api.sfx.play('click'); }
    const sk = e.target.closest('.saltar');
    if (sk) { sk.disabled = true; api.sfx.play('click'); api.send({ type: 'skip', deal: Number(sk.dataset.deal) }); }
    const act = e.target.closest('[data-talk]');
    if (act && !act.disabled) {
      act.disabled = true;
      api.sfx.play('stamp');
      const kind = act.dataset.talk;
      api.send(kind === 'said' ? { type: 'said', n: state.clues.length } : kind === 'next' ? { type: 'next', round: state.round } : { type: 'judge', ok: kind === 'hit' });
    }
    const c = e.target.closest('.reparto .carta');
    if (c && !c.dataset.busy) flip(c);
  });

  function say(msg, kind = '') { feedback.textContent = msg; feedback.className = 'feedback ' + kind; }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!state) return;
    $('.timer').hidden = !!state.untimed;
    if (state.untimed) { $('.secs').textContent = ''; return; }
    const now = api.hostNow();
    const left = Math.max(0, state.phaseEnd - now);
    const total = Math.max(1, state.phaseEnd - phaseAt);
    const running = now >= phaseAt && state.phase !== 'over' && state.phase !== 'result';
    $('.timer-bar').style.width = state.phase === 'result' || state.phase === 'over' || (state.phase === 'shot' && !shotOpen) ? '0%' : `${Math.min(100, (left / total) * 100)}%`;
    $('.timer-bar').classList.toggle('urgent', left < 4000);
    $('.secs').textContent = running ? `${Math.ceil(left / 1000)} s` : '';
  }
  raf = requestAnimationFrame(loop);

  /* ---------- Cartas ---------- */

  const backFace = () => `<span class="cara-c dorso">${art('mascara-oro')}</span>`;
  /** Las dos cartas son igual de claras y suenan igual: de reojo no se sabe a quién le tocó */
  function myFace(s) {
    if (s.impostor) return `<span class="cara-c frente malo">${art('mascara-negra')}<b style="font-size:29px">Eres el impostor</b><small>Tema: ${esc(s.category)}</small></span>`;
    const long = Math.max(...s.word.split(/\s+/).map((w) => w.length));
    return `<span class="cara-c frente">${topicIcon(s.categoryIcon)}<small>${esc(s.category)}</small><b style="font-size:${Math.min(35, Math.round(330 / Math.max(8, long)))}px;font-stretch:${long > 9 ? 82 : 106}%">${esc(s.word)}</b></span>`;
  }

  async function flip(c) {
    const inner = c.querySelector('.carta-in');
    const open = c.classList.toggle('abierta');
    c.dataset.busy = '1';
    api.sfx.play('flip');
    const a = open ? 0 : 180, b = open ? 180 : 0;
    inner.style.setProperty('--giro', `${b}deg`);
    spin(inner, a, b);
    await anim(c, [{ transform: 'none' }, { transform: 'translateY(-16px) scale(1.07)', offset: 0.35 }, { transform: 'none' }], { duration: 760, easing: 'ease-in-out' });
    delete c.dataset.busy;
    if (open && c.isConnected) {
      if (!c.dataset.seen) { c.dataset.seen = '1'; api.sfx.play('tile'); }
      const rb = mid.querySelector('.ready-btn'); if (rb) rb.hidden = false;
      const sk = mid.querySelector('.saltar'); if (sk) sk.hidden = false;
      const pie = mid.querySelector('.pie p');
      if (pie) pie.innerHTML = state.impostor ? 'No sabes la palabra. Escucha las pistas y disimula.'
        : state.mode === 'camaleon' ? 'Memorízala. Alguien tiene otra parecida y no lo sabe. Puedes ser tú.' : 'Memorízala. Hay alguien que no la tiene.';
    }
  }
  function spin(inner, a, b) {
    inner.animate([{ transform: `rotateY(${a}deg)` }, { transform: `rotateY(${a + (b - a) * 1.08}deg)`, offset: 0.72 }, { transform: `rotateY(${b}deg)` }], { duration: 720, easing: 'cubic-bezier(.5, 0, .2, 1)' });
  }

  async function deal(s) {
    const run = ++scene;
    mid.innerHTML = `<div class="reparto">
        <div class="corro">${s.players.map((p) => `<span data-p="${esc(p)}">${api.avatarHTML(p)}</span>`).join('')}</div>
        ${s.spectator ? '<p class="guia">Estás mirando: entras en la siguiente partida.</p>' : `
        <button type="button" class="carta" aria-label="Girar tu carta" data-busy="1" style="visibility:hidden"><span class="carta-in">${backFace()}${myFace(s)}</span></button>
        <div class="pie"><p class="guia">Toca tu carta cuando nadie mire tu pantalla.</p><button class="btn btn-primary ready-btn" hidden>Lista</button>${s.canSkip ? `<button class="btn-link saltar" data-deal="${s.deal}" hidden>Saltar este nombre</button>` : ''}</div>`}
      </div>`;
    const card = mid.querySelector('.carta');
    const spots = [...mid.querySelectorAll('.corro > span')];
    const box = mid.querySelector('.corro').getBoundingClientRect();
    await wait(260);
    for (const sp of spots) { // una carta para cada uno
      if (run !== scene) return;
      const m = document.createElement('i'); m.className = 'mini-carta'; sp.appendChild(m);
      const r = m.getBoundingClientRect();
      api.sfx.play('deal');
      anim(m, [{ transform: `translate(${box.left + box.width / 2 - r.left}px, 230px) rotate(-200deg) scale(2.6)`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'none' }], 430);
      await wait(Math.min(150, 900 / spots.length));
    }
    if (run !== scene || !card) return;
    await wait(200);
    if (run !== scene) return;
    const mine = mid.querySelector(`.corro [data-p="${CSS.escape(api.me())}"] .mini-carta`);
    const r1 = (mine || card).getBoundingClientRect(), r2 = card.getBoundingClientRect();
    if (mine) mine.style.visibility = 'hidden';
    card.style.visibility = '';
    api.sfx.play('whoosh');
    stopTilt?.(); stopTilt = tilt(card, card.querySelector('.carta-in'));
    await anim(card, [
      { transform: `translate(${r1.left + r1.width / 2 - r2.left - r2.width / 2}px, ${r1.top + r1.height / 2 - r2.top - r2.height / 2}px) scale(${r1.width / r2.width}) rotate(-14deg)` },
      { transform: 'none' }], { duration: 850, easing: SPRING });
    delete card.dataset.busy;
  }

  /* ---------- Mesa de pistas y votación ---------- */

  function table(s) {
    const me = api.me();
    if (!mid.querySelector('.clue-table')) {
      mid.innerHTML = `<div class="voz" hidden></div><p class="guia"></p><ul class="clue-table">${s.players.map((p) => `<li class="clue-row" data-p="${esc(p)}">${api.avatarHTML(p)}<span class="who"></span><span class="clues">${'<span class="slot"></span>'.repeat(s.laps)}</span><span class="accion"></span></li>`).join('')}</ul>`;
    }
    const speaking = s.talk && s.phase === 'clues';
    mid.querySelector('.voz').hidden = !speaking;
    mid.querySelector('.guia').hidden = speaking;
    if (speaking) setHTML(mid.querySelector('.voz'), speaker(s));
    setHTML(mid.querySelector('.guia'), guide(s));
    for (const row of mid.querySelectorAll('.clue-row')) {
      const pid = row.dataset.p, vote = s.phase === 'vote';
      row.classList.toggle('current', s.phase === 'clues' && s.current === pid);
      row.classList.toggle('elegido', vote && s.myVote === pid);
      setHTML(row.querySelector('.who'), `${name(pid)}${api.isAway(pid) ? icon('eye', 'mk away') : ''}${vote && s.voted.includes(pid) ? ` <span class="voto-ok">${icon('check', 'mk')}voto listo</span>` : ''}`);
      row.querySelectorAll('.slot').forEach((slot, i) => {
        const c = s.clues.find((x) => x.pid === pid && x.lap === i + 1);
        setHTML(slot, c ? (c.said ? `<span class="dicha" title="Pista dicha">${icon('check')}</span>` : c.text ? h`<span class="clue">${c.text}</span>` : '<span class="clue none">sin pista</span>')
          : s.phase === 'clues' && s.current === pid && s.lap === i + 1 ? '<span class="writing"><i></i><i></i><i></i></span>' : '<span class="hueco-p"></span>');
        slot.firstElementChild.style.display = slot.firstElementChild.classList.contains('clue') ? 'inline-block' : '';
      });
      setHTML(row.querySelector('.accion'), vote && !s.spectator && pid !== me ? `<button class="vote-pick" data-vote="${esc(pid)}" aria-pressed="${s.myVote === pid}">${s.myVote === pid ? 'Tu voto' : 'Votar'}</button>` : '');
    }
  }

  /** En persona: a quién le toca hablar. El texto es el mismo para todos, también para el impostor */
  function speaker(s) {
    const mine = s.current === api.me();
    return `${api.avatarHTML(s.current)}
      <h2>${mine ? 'Te toca hablar' : `Habla ${name(s.current)}`}</h2>
      <p>${mine ? 'Di en voz alta una pista de una sola palabra.' : 'Escucha bien su pista.'}</p>
      ${s.spectator ? '' : `<button class="btn ${mine ? 'btn-primary' : ''}" data-talk="said" data-n="${s.clues.length}">${mine ? 'Ya la he dicho' : 'Ya la ha dicho'}</button>`}`;
  }

  function guide(s) {
    if (s.phase === 'vote' && s.talk && !s.spectator) return '<b>¿Quién es el impostor?</b> Debatidlo en voz alta y vota a uno. Se cuentan cuando hayáis votado todos.';
    if (s.phase === 'vote') return s.spectator ? 'Están votando quién es el impostor.' : '<b>¿Quién es el impostor?</b> Vota a uno. Si hay empate, no se va nadie.';
    if (s.current === api.me()) return s.impostor ? '<b>Te toca.</b> Suelta una pista que cuele.' : '<b>Te toca.</b> Ni tan clara que el impostor la pille, ni tan rara que sospechen de ti.';
    return `Le toca a <b>${name(s.current)}</b>`;
  }

  /* ---------- Veredicto ---------- */

  function aim(el, on = true) {
    if (el) { const r = el.getBoundingClientRect(); foco.style.setProperty('--x', `${r.left + r.width / 2}px`); foco.style.setProperty('--y', `${r.top + r.height / 2}px`); }
    foco.classList.toggle('on', on);
  }

  /** Recuento voto a voto, el foco busca y se le da la vuelta a la carta del expulsado */
  async function verdict(votes, expelled, guilty, run) {
    const list = Object.entries(votes);
    const budget = verdictMs(list.length, !!expelled);
    const t0 = performance.now();
    scrollTo({ top: 0, behavior: 'smooth' });
    mid.innerHTML = `<div class="veredicto"><h2>Recuento de votos</h2><div class="banquillo">${state.players.map((p) => `<div class="reo" data-p="${esc(p)}">${api.avatarHTML(p)}<b>${name(p)}</b><span class="votos"></span></div>`).join('')}</div></div>`;
    const ver = mid.querySelector('.veredicto'), title = ver.querySelector('h2');
    const reo = (p) => ver.querySelector(`.reo[data-p="${CSS.escape(p)}"]`);
    const setTitle = (t) => { title.innerHTML = t; anim(title, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 420); };
    await wait(650);
    for (const [from, to] of list) {
      if (run !== scene) return;
      const src = reo(from)?.querySelector('.avatar'), dst = reo(to)?.querySelector('.votos');
      if (!src || !dst) continue;
      const w = document.createElement('span'); w.innerHTML = api.avatarHTML(from); dst.appendChild(w);
      const a = src.getBoundingClientRect(), b = w.getBoundingClientRect();
      const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2;
      w.style.display = 'inline-block';
      anim(w, [{ transform: `translate(${dx}px, ${dy}px) scale(1.7)` }, { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 26}px) scale(1.5)`, offset: 0.5 }, { transform: 'none' }], 460).then(() => { if (run === scene) api.sfx.play('tile'); });
      await wait(260);
    }
    await wait(650);
    if (run !== scene) return;
    if (!expelled) {
      setTitle('Empate. No se va nadie');
      api.sfx.play('lights');
      await wait(1500);
      return;
    }
    // el foco pasea y va frenando hasta pararse en el más votado
    setTitle('El más votado es…');
    api.sfx.play('drum');
    const all = [...ver.querySelectorAll('.reo')], end = all.indexOf(reo(expelled));
    const steps = Math.max(7, all.length + 2);
    aim(all[(((end - steps) % all.length) + all.length) % all.length]);
    for (let i = steps - 1; i >= 0; i--) {
      await wait(70 + 130 * (1 - i / steps) ** 2.2);
      if (run !== scene) return aim(null, false);
      aim(all[(((end - i) % all.length) + all.length) % all.length]);
      if (i) api.sfx.play('tick');
    }
    api.sfx.play('lights');
    all.forEach((x) => x.classList.add(x === all[end] ? 'marcado' : 'fuera'));
    setTitle(expelled === api.me() ? 'Eres tú' : name(expelled));
    await wait(750);
    if (run !== scene) return aim(null, false);
    // su carta
    aim(null, false);
    const bench = ver.querySelector('.banquillo');
    await anim(bench, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.92)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
    bench.remove();
    if (run !== scene) return;
    const card = document.createElement('div'); card.className = 'carta';
    card.innerHTML = `<span class="carta-in">${backFace()}${guilty ? `<span class="cara-c frente malo">${art('mascara-negra')}<b style="font-size:27px">Impostor</b></span>` : `<span class="cara-c frente">${topicIcon(state.categoryIcon)}<b style="font-size:27px">Inocente</b></span>`}</span>`;
    ver.appendChild(card);
    const inner = card.querySelector('.carta-in');
    api.sfx.play('deal');
    await anim(card, [{ transform: 'translateY(70px) scale(.5) rotate(-10deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: SPRING });
    // amago antes de girarla
    await anim(inner, [{ transform: 'rotateY(0)' }, { transform: 'rotateY(38deg)' }, { transform: 'rotateY(20deg)' }], { duration: 600, easing: 'ease-in-out', fill: 'forwards' });
    if (run !== scene) return;
    inner.getAnimations().forEach((a) => a.cancel());
    inner.style.setProperty('--giro', '180deg');
    api.sfx.play('flip');
    await anim(inner, [{ transform: 'rotateY(20deg)', easing: IN }, { transform: 'rotateY(192deg)', offset: 0.7 }, { transform: 'rotateY(180deg)' }], { duration: 460 });
    if (run !== scene) return;
    api.sfx.play(guilty ? 'stamp' : 'lose');
    if (guilty) shake(card, 9, 420);
    const who = expelled === api.me() ? null : name(expelled);
    setTitle(guilty ? (who ? `${who} era impostor` : 'Te han pillado') : (who ? `${who} era inocente` : 'Eras inocente'));
    await wait(Math.max(500, budget - (performance.now() - t0) - 200));
  }

  async function shotScene(s) {
    const run = ++scene;
    shotOpen = false;
    await verdict(s.votes, s.expelled, true, run);
    if (run !== scene || state.phase !== 'shot') return;
    shotOpen = true;
    phaseAt = api.hostNow();
    const mine = state.expelled === api.me();
    const round = () => { $('.round').textContent = $('.round').textContent.replace(/veredicto$/i, (t) => (t[0] === 'V' ? 'Última bala' : 'última bala')); };
    if (state.talk) {
      const judge = !state.spectator && !state.impostor && !mine;
      mid.querySelector('.veredicto')?.insertAdjacentHTML('beforeend', mine
        ? '<p class="guia"><b>Te queda una bala.</b> Di en voz alta cuál crees que es la palabra. Si aciertas, ganas tú.</p>'
        : `<p class="guia"><b>${name(state.expelled)}</b> tiene que decir en voz alta la palabra secreta. Si acierta, gana.</p>${judge ? '<div class="juicio"><button class="btn" data-talk="miss">Ha fallado</button><button class="btn" data-talk="hit">Ha acertado</button></div>' : ''}`);
      round();
      return;
    }
    mid.querySelector('.veredicto')?.insertAdjacentHTML('beforeend', mine
      ? '<p class="guia"><b>Te queda una bala.</b> Si adivinas la palabra secreta, ganas tú.</p>'
      : `<p class="guia">Le queda una bala: si <b>${name(state.expelled)}</b> adivina la palabra, gana.</p>`);
    round();
    paintForm();
  }

  async function resultScene(s) {
    const run = ++scene, r = s.reveal;
    if (!r.verdictSeen) await verdict(r.votes, r.expelled, r.caught, run);
    if (run !== scene || !mid.isConnected) return;
    aim(null, false);
    $('.round').textContent = $('.round').textContent.replace(/veredicto$/i, (t) => (t[0] === 'V' ? 'Resultado' : 'resultado'));
    const imps = r.impostors.map(name);
    const iAmImp = r.impostors.includes(api.me());
    const won = r.impostors.includes(api.me()) === r.impWins;
    let why;
    if (!r.expelled) why = 'Hubo empate en la votación y nadie fue expulsado.';
    else if (!r.caught) why = r.expelled === api.me() ? 'Te echaron a ti, que eras inocente.' : `Echasteis a ${esc(api.playerName(r.expelled))}, que era inocente.`;
    else if (r.guessed) why = iAmImp ? 'Te pillaron, pero acertaste la palabra con tu última bala.' : 'Lo pillasteis, pero acertó la palabra con su última bala.';
    else if (s.talk) why = iAmImp ? 'Tu última bala no era la palabra.' : 'Su última bala no era la palabra.';
    else why = r.shot ? `${iAmImp ? 'Tu' : 'Su'} última bala, «${esc(r.shot)}», no era la palabra.` : 'Se acabó el tiempo sin decir la palabra.';
    const ranking = Object.entries(s.scores).sort((a, b) => b[1] - a[1]);
    mid.innerHTML = `
      <div class="outcome">
        <h2>${r.impWins ? (imps.length > 1 ? 'Ganan los impostores' : 'Gana el impostor') : 'Impostor cazado'}</h2>
        <div class="mal">${r.impostors.map((p) => `<span>${api.avatarHTML(p)}${art('mascara-negra')}${name(p)}</span>`).join('')}</div>
        <p>${why}</p>
        <p class="muted">La palabra era</p>
        ${fichas(r.word, 0.55)}
        ${s.mode === 'camaleon' ? `<p class="muted">El impostor tenía <b>${esc(r.decoy)}</b></p>` : ''}
      </div>
      ${s.rounds > 1 ? `<ol class="standings late" style="animation-delay:1.4s">${ranking.map(([p, sc], i) => `<li class="${p === api.me() ? 'me' : ''}"><span class="pos">${i + 1}</span>${api.avatarHTML(p)}<span class="grow">${name(p)}</span><b>${Number(sc) || 0}</b></li>`).join('')}</ol>` : ''}
      ${s.talk && !s.spectator ? `<button class="btn btn-primary seguir" data-talk="next">${s.round < s.rounds ? 'Siguiente partida' : 'Ver el podio'}</button>` : ''}`;
    api.sfx.play(s.spectator ? 'reveal' : won ? 'win' : 'lose');
    [...r.word].slice(0, 14).forEach((_, i) => setTimeout(() => { if (run === scene) api.sfx.play('tile'); }, 600 + i * 55));
  }

  /* ---------- Estado ---------- */

  function paintForm() {
    const s = state;
    if (s.talk) { form.hidden = true; return; }
    const mine = (s.phase === 'clues' && s.current === api.me()) || (s.phase === 'shot' && s.expelled === api.me() && shotOpen);
    const opening = mine && form.hidden;
    form.hidden = !mine;
    if (!opening) return;
    input.value = '';
    input.placeholder = s.phase === 'clues' ? 'Tu pista, una palabra' : 'La palabra secreta era…';
    input.focus({ preventScroll: true });
    api.sfx.play('turn');
  }

  function paintSecret(s) {
    secret.hidden = s.phase !== 'clues' && s.phase !== 'vote';
    if (s.talk && !s.spectator && secret.classList.contains('tapado')) { // boca abajo no se distingue al impostor
      setHTML(secret, `${art('mascara-oro', 'mini')}<span><small>Tu carta, boca abajo</small><strong>Toca para verla</strong></span>${icon('eye')}`);
      return;
    }
    setHTML(secret, s.spectator ? `<span><small>Tema: ${esc(s.category)}</small><b>Estás mirando</b></span>`
      : s.impostor ? `${art('mascara-negra', 'mini')}<span><small>Tema: ${esc(s.category)}</small><b>Eres el impostor</b></span>${icon('eye')}`
      : `${topicIcon(s.categoryIcon)}<span><small>${esc(s.category)}</small><b>${esc(s.word)}</b></span>${icon('eye')}`);
  }

  function update(s) {
    state = s;
    const key = `${s.round}.${s.deal}:${s.phase}:${s.current}:${s.lap}`;
    const changed = key !== lastKey;
    const phaseChanged = changed && lastKey.split(':').slice(0, 2).join() !== key.split(':').slice(0, 2).join();
    lastKey = key;
    if (changed) {
      phaseAt = s.phase === 'shot' ? s.phaseEnd - 15000 : api.hostNow();
      say('');
      if (s.phase !== 'shot') shotOpen = false;
    }
    // durante el recuento no se adelanta si hay bala final: eso delataría al expulsado
    const judging = (s.phase === 'shot' && !shotOpen) || (s.phase === 'result' && !s.reveal.verdictSeen);
    const phaseName = judging ? 'veredicto' : { roles: 'reparto', clues: `pistas, vuelta ${s.lap} de ${s.laps}`, vote: 'votación', shot: 'última bala', result: 'resultado' }[s.phase] || '';
    $('.round').textContent = `${s.rounds > 1 ? `Partida ${s.round} de ${s.rounds}: ` : ''}${phaseName}`.replace(/^./, (c) => c.toUpperCase());
    if (s.talk && phaseChanged) { clearTimeout(peekTimer); secret.classList.add('tapado'); }
    paintSecret(s);

    if (s.phase === 'roles') {
      if (phaseChanged) { deal(s); if (s.skipped) say('Nombre saltado. Cartas nuevas.'); }
    } else if (s.phase === 'clues' || s.phase === 'vote') {
      if (phaseChanged) {
        scene++; stopTilt?.(); stopTilt = null;
        if (s.phase === 'vote') { input.blur(); api.sfx.play('whoosh'); }
      }
      const fresh = !mid.querySelector('.clue-table');
      table(s);
      if (fresh) mid.querySelectorAll('.clue-row').forEach((r, i) => anim(r, [{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: i * 45 }));
      if (s.clues.length > clueCount) api.sfx.play('stamp');
    } else if (s.phase === 'shot') {
      if (phaseChanged) shotScene(s);
    } else if (s.phase === 'result' && phaseChanged) {
      input.blur();
      resultScene(s);
    }
    paintForm();
    clueCount = s.clues.length;
  }

  return {
    update,
    reply(r) {
      say(r.msg, r.ok ? 'good' : 'bad');
      if (r.ok) return;
      api.sfx.play('bad'); input.focus(); input.classList.remove('nope'); void input.offsetWidth; input.classList.add('nope');
    },
    destroy() { scene++; clearTimeout(peekTimer); cancelAnimationFrame(raf); stopTilt?.(); root.innerHTML = ''; },
  };
}
