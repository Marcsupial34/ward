// Vista de Cadena Mortal (lado jugador): reglas como fichas que se iluminan mientras se escribe.
import { normalize } from '../lexicon.js';
import { h, esc } from '../ui.js';
import { icon, hearts } from '../icons.js';
import { makeTicker } from './fx.js';

/** Estado de una ficha para la palabra w (normalizada): null = aún sin decidir */
function tileState(tile, w) {
  if (!w) return null;
  switch (tile.kind) {
    case 'start': return w.startsWith(tile.v) ? true : (tile.v.startsWith(w) ? null : false);
    case 'min': return w.length >= tile.v ? true : null;
    case 'no': return !w.includes(tile.v);
    case 'has': return w.includes(tile.v) ? true : null;
    case 'max': return w.length <= tile.v ? true : false;
    case 'end': return w.endsWith(tile.v) ? true : null;
    default: return null;
  }
}

function tileHTML(t, isNew) {
  const up = String(t.v).toUpperCase();
  const body = {
    start: `<span class="tile-big">${esc(up)}<span class="dots">…</span></span><span class="tile-label">empieza por</span>`,
    min: `<span class="tile-big">${esc(up)}<small>+</small></span><span class="tile-label">letras</span>`,
    no: `<span class="tile-big crossed">${esc(up)}</span><span class="tile-label">prohibida</span>`,
    has: `<span class="tile-big ringed">${esc(up)}</span><span class="tile-label">obligatoria</span>`,
    time: `<span class="tile-big">${esc(up)}<small>s</small></span><span class="tile-label">rápido</span>`,
    max: `<span class="tile-big">${esc(up)}<small>−</small></span><span class="tile-label">máx. letras</span>`,
    end: `<span class="tile-big"><span class="dots">…</span>${esc(up)}</span><span class="tile-label">acaba en</span>`,
  }[t.kind];
  return `<div class="tile tile-${t.kind} ${isNew ? 'is-new' : ''}" data-id="${esc(t.id)}">${body}<span class="tile-mark"></span></div>`;
}

export default function createCadenaView(root, api) {
  root.innerHTML = `
    <div class="arena cadena" style="--accent:#e9b23f">
      <header class="arena-top">
        <div class="arena-meta"><span class="turn-line"></span><span class="secs"></span></div>
        <div class="timer"><div class="timer-bar"></div></div>
        <div class="chain"></div>
        <div class="tiles"></div>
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
  const tick = makeTicker(api.sfx, 3);
  let lastTyping = 0, typingTimer = 0, lastTurnKey = '', lastEventKey = '', tilesKey = '', raf = 0;

  for (const ev of ['paste', 'drop']) input.addEventListener(ev, (e) => { e.preventDefault(); say('Aquí se teclea: pegar no está permitido', 'bad'); });
  input.addEventListener('input', () => {
    if (!myTurn()) return;
    if (feedback.classList.contains('bad')) say('');
    paintTiles(input.value);
    const send = () => { lastTyping = Date.now(); api.send({ type: 'typing', text: input.value }); };
    clearTimeout(typingTimer);
    if (Date.now() - lastTyping > 120) send(); else typingTimer = setTimeout(send, 120);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!myTurn()) return;
    const w = normalize(input.value);
    const failing = tiles(state).find((t) => tileState(t, w) !== true && t.kind !== 'time');
    if (failing) { flashTile(failing.id); return say(failing.kind === 'start' ? `Tiene que empezar por ${failing.v.toUpperCase()}` : failing.text || 'No cumple las reglas', 'bad'); }
    clearTimeout(typingTimer);
    api.send({ type: 'submit', word: input.value });
  });

  const myTurn = () => state && state.phase === 'play' && state.current === api.me();
  function say(msg, kind = '') { feedback.textContent = msg; feedback.className = 'feedback ' + kind; }

  function tiles(s) {
    return [{ id: 'start', kind: 'start', v: s.need, text: `Empieza por ${s.need.toUpperCase()}` }, ...s.mutators];
  }

  function paintTiles(text) {
    if (!state) return;
    const w = normalize(text || '');
    for (const t of tiles(state)) {
      const el = root.querySelector(`.tile[data-id="${CSS.escape(t.id)}"]`);
      if (!el) continue;
      const st = tileState(t, w);
      el.classList.toggle('ok', st === true);
      el.classList.toggle('bad', st === false);
    }
  }

  function flashTile(id) {
    const el = root.querySelector(`.tile[data-id="${CSS.escape(id)}"]`);
    if (!el) return;
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!state) return;
    const bar = $('.timer-bar');
    if (state.phase === 'play') {
      const left = Math.max(0, state.deadline - api.hostNow());
      bar.style.width = `${(left / (state.deadline - state.turnStart)) * 100}%`;
      bar.classList.toggle('urgent', left < 2500);
      $('.secs').textContent = `${(left / 1000).toFixed(1)} s`;
      tick(left);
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
      : s.phase === 'fail' ? `${icon('burst', 'mk bad')} ¡Cadena rota!`
      : mine ? '<b class="you">¡Te toca!</b>' : h`Turno de <b>${api.playerName(s.current)}</b>`;

    // cadena: la última palabra con su final resaltado
    const chain = s.chain.slice(-3);
    $('.chain').innerHTML = chain.map((c, i) => {
      if (i < chain.length - 1) return `<span class="link">${esc(c.word)}</span>`;
      const w = c.word, n = s.need.length;
      const cut = normalize(w).length === w.length ? w.length - n : w.length;
      return `<span class="link last">${esc(w.slice(0, cut))}<b class="tail">${esc(w.slice(cut))}</b></span>`;
    }).join(`<span class="arrow">${icon('link')}</span>`);

    const ts = tiles(s);
    const key = ts.map((t) => t.id + t.v).join('|');
    if (key !== tilesKey) {
      tilesKey = key;
      $('.tiles').innerHTML = ts.map((t) => tileHTML(t, t.id === s.newMutator)).join('');
    }
    paintTiles(mine ? input.value : s.typing);

    $('.live-typing').innerHTML = !mine && s.phase === 'play' ? (s.typing ? esc(s.typing) : '<span class="muted small">pensando…</span>') : '&nbsp;';

    const turnKey = `${s.current}:${s.turnStart}:${s.phase}`;
    if (turnKey !== lastTurnKey) {
      lastTurnKey = turnKey;
      input.value = '';
      paintTiles('');
      if (s.phase === 'play' && mine) { input.disabled = false; input.focus(); say(''); api.sfx.play('turn'); }
    }
    input.disabled = !(s.phase === 'play' && mine);
    input.placeholder = mine ? `${s.need.toUpperCase()}…` : 'Espera tu turno';
    form.querySelector('button').disabled = input.disabled;
    form.hidden = !(s.phase === 'play' && mine);

    const ev = s.last;
    const evKey = ev ? JSON.stringify(ev) + s.turnStart : '';
    if (ev && evKey !== lastEventKey) {
      lastEventKey = evKey;
      const el = $('.last-event');
      el.innerHTML = ev.fail
        ? `${icon('clock', 'mk bad')} <b>${esc(api.playerName(ev.pid))}</b> no encontró palabra con ${esc(ev.need.toUpperCase())}${ev.out ? ' y queda eliminado' : ''}`
        : `${icon('check', 'mk good')} <b>${esc(api.playerName(ev.pid))}</b>: ${esc(ev.word)}`;
      const nm = s.mutators.find((m) => m.id === s.newMutator);
      if (nm) el.innerHTML += `<div class="mut-new">${icon('alert', 'mk')} Nueva regla: <b>${esc(nm.text)}</b></div>`;
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
      if (ev.fail) api.sfx.play(ev.pid === api.me() ? 'boom' : 'clash');
      else api.sfx.play(ev.pid === api.me() ? 'good' : 'pop');
      if (nm) setTimeout(() => api.sfx.play('whoosh'), 250);
    }

    $('.table').innerHTML = s.players.map((p) => `
      <div class="seat ${p.pid === s.current && s.phase !== 'intro' ? 'current' : ''} ${p.lives <= 0 ? 'dead' : ''} ${p.pid === api.me() ? 'me' : ''}">
        ${p.lives > 0 ? api.avatarHTML(p.pid) : `<span class="avatar dead-av">${icon('skull')}</span>`}
        <span class="seat-name">${esc(api.playerName(p.pid))}${api.isAway(p.pid) ? icon('eye', 'mk away') : ''}</span>
        <span class="hearts">${p.lives > 0 ? hearts(p.lives) : 'Eliminado'}</span>
        <span class="muted small">${Number(p.words) || 0} palabra${p.words === 1 ? '' : 's'}</span>
      </div>`).join('');
  }

  return {
    update,
    reply(r) {
      say(r.msg, r.ok ? 'good' : 'bad');
      if (!r.ok) { api.sfx.play('bad'); input.focus(); input.classList.remove('nope'); void input.offsetWidth; input.classList.add('nope'); }
    },
    destroy() { cancelAnimationFrame(raf); clearTimeout(typingTimer); root.innerHTML = ''; },
  };
}
