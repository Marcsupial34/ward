// Vista de Cadena Mortal (lado jugador): la palabra dicha se luce un momento y se deshace;
// solo se queda la letra por la que tiene que empezar el siguiente (y la prohibida, si la hay).
import { normalize } from '../lexicon.js';
import { h, esc } from '../ui.js';
import { icon, hearts } from '../icons.js';
import { anim, shake, setHTML, wait, SPRING } from '../motion.js';
import { attack } from './cadena.js';
import { makeTicker } from './fx.js';

const secs = (n) => `${String(n).replace('.', ',')} s`;

export default function createCadenaView(root, api) {
  root.innerHTML = `
    <div class="arena cadena" style="--accent:#0b7d8f">
      <header class="arena-top">
        <div class="arena-meta"><span class="turn-line"></span><span class="secs"></span></div>
        <div class="timer"><div class="timer-bar"></div><div class="robado"></div></div>
        <div class="eslabon"><div class="pide"></div><div class="grito" aria-live="polite"></div></div>
        <div class="robo"></div>
        <div class="escribe">
          <div class="live-typing"></div>
          <form class="answer" autocomplete="off">
            <input class="answer-input" maxlength="30" autocomplete="off" autocorrect="off"
              autocapitalize="none" spellcheck="false" enterkeyhint="send" aria-label="Tu palabra" />
            <button class="btn btn-primary" type="submit">Enviar</button>
          </form>
          <div class="feedback" aria-live="polite"></div>
        </div>
      </header>
      <section class="table"></section>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const input = $('.answer-input');
  const form = $('.answer');
  const feedback = $('.feedback');
  const asked = $('.pide'), said = $('.grito');
  let state = null;
  const tick = makeTicker(api.sfx, 3);
  let lastTyping = 0, typingTimer = 0, lastTurnKey = '', failKey = '', raf = 0;
  let shownWord = 0; // número de la última palabra enseñada
  let show = 0;      // la animación en curso; si llega otra palabra, la anterior se abandona

  for (const ev of ['paste', 'drop']) input.addEventListener(ev, (e) => { e.preventDefault(); say('Aquí se teclea: pegar no está permitido', 'bad'); });
  input.addEventListener('input', () => {
    if (!myTurn()) return;
    preview();
    const send = () => { lastTyping = Date.now(); api.send({ type: 'typing', text: input.value }); };
    clearTimeout(typingTimer);
    if (Date.now() - lastTyping > 120) send(); else typingTimer = setTimeout(send, 120);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!myTurn()) return;
    const w = normalize(input.value), { need, trap } = state;
    if (!w.startsWith(need)) return reject(`Tiene que empezar por ${need.toUpperCase()}`);
    if (trap.ban && w.includes(trap.ban)) return reject(`No puede llevar la ${trap.ban.toUpperCase()}`);
    clearTimeout(typingTimer);
    api.send({ type: 'submit', word: input.value });
  });

  const myTurn = () => state && state.phase === 'play' && state.current === api.me();
  function say(msg, kind = '') { feedback.textContent = msg; feedback.className = 'feedback ' + kind; }
  function reject(msg) {
    say(msg, 'bad'); api.sfx.play('bad'); input.focus();
    input.classList.remove('nope'); void input.offsetWidth; input.classList.add('nope');
  }

  function nextPlayer() {
    const ps = state.players, i = ps.findIndex((p) => p.pid === state.current);
    for (let k = 1; k < ps.length; k++) { const p = ps[(i + k) % ps.length]; if (p.lives > 0) return p.pid; }
    return null;
  }

  /** Mientras escribo: si me salto una regla, aviso; si no, cómo voy a fastidiar al siguiente */
  function preview() {
    const w = normalize(input.value), { need, trap } = state;
    if (w && !w.startsWith(need.slice(0, w.length))) return say(`Tiene que empezar por ${need.toUpperCase()}`, 'bad');
    if (trap.ban && w.includes(trap.ban)) return say(`No puede llevar la ${trap.ban.toUpperCase()}`, 'bad');
    const { steal: wanted, ban } = attack(input.value, state.syllableMode);
    const steal = Math.min(wanted, state.maxSteal);
    const what = [steal && `${secs(steal)} menos`, ban && `sin la ${ban.toUpperCase()}`].filter(Boolean).join(' y ');
    const to = nextPlayer();
    say(what ? `${to ? api.playerName(to) : 'Siguiente palabra'}: ${what}` : '', 'ataque');
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!state) return;
    const bar = $('.timer-bar'), stolen = $('.robado');
    if (state.phase === 'play') {
      const total = state.deadline - state.turnStart;
      const left = Math.min(total, Math.max(0, state.deadline - api.hostNow()));
      bar.style.width = `${(left / (state.base * 1000)) * 100}%`;
      bar.classList.toggle('urgent', left < 2500);
      stolen.style.width = `${(state.trap.steal / state.base) * 100}%`;
      $('.secs').textContent = `${(left / 1000).toFixed(1).replace('.', ',')} s`;
      tick(left);
    } else { bar.style.width = state.phase === 'intro' ? '100%' : '0%'; stolen.style.width = 0; $('.secs').textContent = ''; }
  }
  raf = requestAnimationFrame(loop);

  /** Pinta la palabra en grande con el trozo que hereda el siguiente en oro */
  function paintWord(s) {
    const { word, pid } = s.prev, a = s.needAt, b = a + s.need.length;
    const who = pid ? (pid === api.me() ? 'Tú' : api.playerName(pid)) : 'Primera palabra';
    said.innerHTML = `<span class="grito-quien">${esc(who)}</span><span class="grito-palabra" style="font-size:min(58px, calc(150vw / ${Math.max(6, word.length)}), ${Math.round(860 / word.length)}px)"><span>${esc(word.slice(0, a))}</span><b>${esc(word.slice(a, b))}</b><span>${esc(word.slice(b))}</span></span>`;
    said.style.visibility = '';
    asked.style.visibility = 'hidden';
    anim(said, [{ transform: 'scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: SPRING });
  }

  /** La palabra se deshace y su final vuela hasta la ficha de «Empieza por» */
  async function dissolve(id) {
    const tail = said.querySelector('b'), tile = asked.querySelector('.ficha');
    const f = tail.getBoundingClientRect(), t = tile.getBoundingClientRect();
    const fly = `translate(${t.left + t.width / 2 - f.left - f.width / 2}px, ${t.top + t.height / 2 - f.top - f.height / 2}px)`;
    const o = { duration: 260, fill: 'both', easing: 'ease-in' };
    for (const el of said.querySelectorAll('.grito-quien, .grito-palabra span')) anim(el, [{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(7px)', transform: 'translateY(-14px)' }], o);
    await anim(tail, [{ transform: 'none' }, { transform: fly }], o);
    if (id !== show || !root.contains(said)) return;
    said.style.visibility = 'hidden';
    asked.style.visibility = '';
    anim(asked, [{ transform: 'scale(.8)' }, { transform: 'none' }], { duration: 380, easing: SPRING });
    api.sfx.play('tile');
  }

  function paintAsked(s) {
    asked.innerHTML = `<div class="pide-caja"><span class="ficha">${esc(s.need)}</span>Empieza por</div>${s.trap.ban ? `<div class="pide-caja sin"><span class="ficha">${esc(s.trap.ban)}</span>Prohibida</div>` : ''}`;
  }

  async function newWord(s) {
    const id = ++show;
    paintAsked(s);
    paintWord(s);
    if (s.phase === 'intro') return; // en la cuenta atrás se queda puesta
    await wait(620);
    if (id === show && root.contains(said)) dissolve(id);
  }

  const failText = (f) => {
    const me = f.pid === api.me();
    return `${me ? 'Te has quedado' : `<b>${esc(api.playerName(f.pid))}</b> se ha quedado`} sin tiempo${f.out ? (me ? ' y quedas fuera' : ' y queda fuera') : ''}`;
  };

  function update(s) {
    const before = state;
    state = s;
    const mine = s.current === api.me(), playing = s.phase === 'play';
    $('.arena').classList.toggle('my-turn', playing && mine);
    setHTML($('.turn-line'), s.phase === 'intro' ? (mine ? '<b class="you">Empiezas tú</b>' : h`Empieza <b>${api.playerName(s.current)}</b>`)
      : s.fail ? failText(s.fail)
      : mine ? '<b class="you">¡Te toca!</b>' : h`Turno de <b>${api.playerName(s.current)}</b>`);

    if (s.wordNo !== shownWord) {
      shownWord = s.wordNo;
      if (s.prev.pid) api.sfx.play(s.prev.pid === api.me() ? 'good' : 'pop');
      newWord(s);
    } else if (before?.phase === 'intro' && playing) dissolve(++show);

    const { by, steal, ban } = s.trap;
    const you = by === api.me() ? 's' : '', whom = mine ? 'te' : 'le';
    const what = [steal && `${whom} quita${you} ${secs(steal)}`, ban && `${whom} prohíbe${you} la ${ban.toUpperCase()}`].filter(Boolean).join(' y ');
    let note = '';
    if (s.fail?.by) note = `${icon('burst', 'mk bad')}${s.fail.pid === api.me() ? 'Te' : 'Se'} la ${you ? 'has jugado tú' : `ha jugado ${esc(api.playerName(by))}`}`;
    else if (playing && what && by !== s.current) note = you ? what[0].toUpperCase() + what.slice(1) : `${esc(api.playerName(by))} ${what}`;
    setHTML($('.robo'), note);

    const turnKey = `${s.current}:${s.turnStart}:${s.phase}`;
    if (turnKey !== lastTurnKey) {
      lastTurnKey = turnKey;
      input.value = '';
      say('');
      input.disabled = !(playing && mine);
      form.hidden = input.disabled;
      if (playing && mine) { input.focus(); api.sfx.play('turn'); }
    }
    input.placeholder = `${s.need.toUpperCase()}…`;
    form.querySelector('button').disabled = input.disabled;
    const live = $('.live-typing');
    live.hidden = playing && mine;
    live.innerHTML = playing && !mine ? (s.typing ? esc(s.typing) : '<span class="muted">Pensando…</span>') : '';

    const key = s.fail ? `${s.fail.pid}:${s.deadline}` : '';
    if (key && key !== failKey) {
      shake($('.eslabon'), s.fail.pid === api.me() ? 16 : 9, 500);
      api.sfx.play(s.fail.pid === api.me() ? 'boom' : 'clash');
      if (s.fail.pid === api.me()) navigator.vibrate?.([80, 40, 160]);
    }
    failKey = key;

    setHTML($('.table'), s.players.map((p) => `
      <div class="seat ${p.pid === s.current && s.phase !== 'intro' ? 'current' : ''} ${p.lives <= 0 ? 'dead' : ''} ${p.pid === api.me() ? 'me' : ''}">
        ${p.lives > 0 ? api.avatarHTML(p.pid) : `<span class="avatar dead-av">${icon('skull')}</span>`}
        <span class="seat-name">${p.pid === api.me() ? 'Tú' : esc(api.playerName(p.pid))}${api.isAway(p.pid) ? icon('eye', 'mk away') : ''}</span>
        <span class="hearts">${p.lives > 0 ? hearts(p.lives) : 'Fuera'}</span>
      </div>`).join(''));
  }

  return {
    update,
    reply(r) { if (!r.ok) reject(r.msg); },
    destroy() { show++; cancelAnimationFrame(raf); clearTimeout(typingTimer); root.innerHTML = ''; },
  };
}
