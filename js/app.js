// Aplicación: pantallas (inicio, sala, partida, resultados) y conexión.
import { RoomHost, MAX_PLAYERS, AVATARS } from './host.js';
import { sfx } from './sfx.js';
import { openHost, openClient, randomCode, cleanCode } from './net.js';
import { loadLexicon } from './lexicon.js';
import { GAMES, gameById } from './games/index.js';
import { VIEWS } from './views.js';
import { h, esc, toast } from './ui.js';
import { VERSION } from './version.js';
import { icon, REACTIONS, AVATAR_COLORS } from './icons.js';
import { topicIcon } from './topic-icons.js';
const screen = document.getElementById('screen');
const topbar = document.getElementById('topbar');

const S = {
  name: localStorage.getItem('ward-name') || '',
  avatar: validAvatar(localStorage.getItem('ward-avatar')),
  token: sessionStorage.getItem('ward-token') || makeToken(),
  code: null,
  you: null,
  room: null,
  game: null,
  offset: 0,
  host: null, // RoomHost si este navegador es el anfitrión
  conns: new Map(),
  conn: null,
  view: null,
  viewKey: null,
  retries: 0,
  topicsOpen: null, // desplegable de temas de la sala (null = valor por defecto)
  lobbyGame: null,
};
sessionStorage.setItem('ward-token', S.token);

function validAvatar(v) {
  const n = Number(v);
  return v !== null && v !== '' && AVATARS.includes(n) ? n : null;
}

function makeToken() {
  return (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now());
}

const hostNow = () => Date.now() + S.offset;
const playerName = (pid) => S.room?.players.find((p) => p.pid === pid)?.name ?? '¿?';
const playerAvatar = (pid) => S.room?.players.find((p) => p.pid === pid)?.avatar ?? 0;
/** Avatar: monograma con la inicial del apodo sobre el color elegido */
function monogram(name, colorIdx, cls = '') {
  const c = AVATAR_COLORS[colorIdx] || AVATAR_COLORS[0];
  return `<span class="avatar ${cls}" style="--av:${c}">${esc(initial(name))}</span>`;
}
function avatarHTML(pid, cls = '') {
  return monogram(playerName(pid), playerAvatar(pid), cls);
}
const isHost = () => S.room && S.room.hostId === S.you;

function send(msg) {
  if (S.host) S.host.message(S.you, msg);
  else S.conn?.send(msg);
}

function receive(msg) {
  if (!msg || typeof msg !== 'object') return;
  switch (msg.t) {
    case 'state':
      S.offset = msg.now - Date.now();
      S.you = msg.you; S.room = msg.room; S.game = msg.game; S.retries = 0;
      if (msg.room.version && msg.room.version !== VERSION) versionBanner();
      else hideBanner();
      render();
      break;
    case 'reply':
      S.view?.reply(msg);
      break;
    case 'react':
      floatEmoji(msg.e, playerName(msg.pid));
      sfx.play('pop');
      break;
    case 'toast':
      toast(String(msg.msg || ''));
      sfx.play('bad');
      break;
    case 'error':
      leave(msg.msg);
      break;
  }
}

/* ---------- Anfitrión ---------- */

async function createRoom() {
  if (!readName()) return;
  loading('Abriendo sala y cargando el diccionario…');
  try {
    const lexP = loadLexicon('data/es.txt');
    const temasP = fetch('data/temas.json').then((r) => r.json());
    const impP = fetch('data/impostor.txt').then((r) => r.text());
    let opened = null;
    for (let i = 0; i < 6 && !opened; i++) {
      try { opened = await openHost(randomCode(), onIncoming); } catch (e) { if (e.message !== 'taken') throw e; }
    }
    if (!opened) throw new Error('No se pudo reservar un código');
    const [lexicon, temas, impostor] = await Promise.all([lexP, temasP, impP]);
    S.code = opened.code;
    S.peer = opened.peer;
    S.host = new RoomHost({ code: S.code, resources: { lexicon, temas, impostor }, send: hostSend });
    S.you = S.host.join(S.token, S.name, S.avatar).pid;
    S.host.broadcast();
    setInterval(() => S.host.tick(), 150);
    setUrl(S.code);
  } catch (e) {
    console.error(e);
    renderHome('No se pudo crear la sala. Revisa tu conexión e inténtalo otra vez.');
  }
}

function hostSend(pid, msg) {
  if (pid === S.you) queueMicrotask(() => receive(JSON.parse(JSON.stringify(msg))));
  else { const c = S.conns.get(pid); if (c?.open) c.send(msg); }
}

function onIncoming(conn) {
  let pid = null;
  conn.on('data', (d) => {
    if (pid) return S.host?.message(pid, d);
    if (d?.t !== 'hello' || !S.host) return;
    const r = S.host.join(String(d.token || '').slice(0, 64), d.name, d.avatar);
    if (r.error) { conn.send({ t: 'error', msg: r.error }); setTimeout(() => conn.close(), 500); return; }
    pid = r.pid;
    const old = S.conns.get(pid);
    S.conns.set(pid, conn);
    if (old && old !== conn) old.close();
    S.host.broadcast();
  });
  conn.on('close', () => {
    if (pid && S.conns.get(pid) === conn) { S.conns.delete(pid); S.host?.disconnect(pid); }
  });
}

/* ---------- Invitado ---------- */

function joinRoom(code) {
  if (!readName()) return;
  S.code = code;
  loading(`Entrando en la sala ${code}…`);
  connect();
}

function connect() {
  S.conn?.close();
  S.conn = openClient(S.code, {
    onOpen: () => S.conn.send({ t: 'hello', token: S.token, name: S.name, avatar: S.avatar }),
    onMessage: receive,
    onClose: () => reconnect(),
    onError: (e) => {
      if (!S.room) {
        renderHome(e.message === 'not-found' ? `La sala ${S.code} no existe o el anfitrión la cerró.` : 'No se pudo conectar con la sala. Inténtalo otra vez.');
        S.code = null;
      } else if (e.message === 'not-found') leave('El anfitrión ha cerrado la sala.');
      else reconnect();
    },
  });
}

function reconnect() {
  if (!S.code || S.host) return;
  if (S.retries++ >= 10) return leave('Se perdió la conexión con la sala.');
  banner('Reconectando…');
  setTimeout(() => { if (S.code) connect(); }, 2500);
}

function leave(reason) {
  S.conn?.close(); S.conn = null;
  if (S.host) { for (const c of S.conns.values()) c.close(); S.peer?.destroy(); location.href = location.pathname + keepParams(); return; }
  S.view?.destroy(); S.view = null; S.viewKey = null;
  S.code = null; S.room = null; S.game = null;
  setUrl(null);
  hideBanner();
  renderHome(reason);
}

/* ---------- Pantallas ---------- */

let lastScreen = '';
/** Cambia de pantalla con transición suave cuando cambia la fase de la sala */
function swap(key, fn) {
  if (key !== lastScreen && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    lastScreen = key;
    document.startViewTransition(fn);
  } else { lastScreen = key; fn(); }
}

function render() {
  renderTopbar();
  if (!S.room) return;
  const phase = S.room.phase;
  if (phase !== 'game' && S.view) { S.view.destroy(); S.view = null; S.viewKey = null; }
  const key = `${phase}:${S.room.matchId}`;
  if (phase === 'lobby') swap(key, renderLobby);
  else if (phase === 'game') { if (lastScreen !== key) swap(key, renderGame); else renderGame(); }
  else if (phase === 'results') swap(key, renderResults);
  countdownWatch();
  notifyJoins();
}

function renderTopbar() {
  const mute = `<button class="icon-btn" id="mute" aria-label="${sfx.muted ? 'Activar sonido' : 'Silenciar'}">${icon(sfx.muted ? 'mute' : 'volume')}</button>`;
  topbar.innerHTML = S.room
    ? h`<span class="logo">aword<i></i></span><span class="room-chip">Sala <b>${S.room.code}</b></span>` + mute + `<button class="btn-link" id="leave">Salir</button>`
    : `<span class="logo">aword<i></i></span><span class="spacer"></span>${mute}`;
  topbar.querySelector('#mute').onclick = () => { sfx.muted = !sfx.muted; renderTopbar(); if (!sfx.muted) sfx.play('pop'); };
  const btn = topbar.querySelector('#leave');
  if (btn) {
    btn.onclick = () => {
      if (btn.dataset.armed) return leave();
      btn.dataset.armed = '1';
      btn.textContent = S.host ? '¿Cerrar la sala?' : '¿Seguro?';
      setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = 'Salir'; } }, 3000);
    };
  }
}

function renderHome(error) {
  lastScreen = 'home';
  renderTopbar();
  if (S.avatar === null) { S.avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)]; localStorage.setItem('ward-avatar', String(S.avatar)); }
  const invite = cleanCode(new URLSearchParams(location.search).get('sala'));
  const playable = GAMES.filter((g) => g.available);
  screen.innerHTML = `
    <div class="home">
      <div class="hero">
        <div class="hero-badges">${playable.map((g, i) => `<span style="--i:${i};--accent:${g.color}">${icon(g.icon)}</span>`).join('')}</div>
        <h1>aword<i></i></h1>
        <p>Juegos de palabras para competir con amigos.<br>Sin cuentas, sin descargas: solo un enlace.</p>
      </div>
      ${error ? h`<div class="error">${error}</div>` : ''}
      ${invite ? `<div class="invite">${icon('ticket')} Te han invitado a la sala <b>${esc(invite)}</b></div>` : ''}
      <div class="profile card">
        <button class="avatar-pick" id="avatar-btn" aria-label="Cambiar avatar">${monogram(S.name || '?', S.avatar, 'xl')}<span class="edit">${icon('edit')}</span></button>
        <label class="field grow"><span>Tu apodo</span>
          <input id="name" maxlength="16" autocomplete="nickname" placeholder="Ej. Marta" value="${esc(S.name)}" /></label>
      </div>
      <div class="avatar-grid" id="avatar-grid" hidden>${AVATARS.map((a) => `<button class="${a === S.avatar ? 'on' : ''}" data-a="${a}" style="--av:${AVATAR_COLORS[a]}" aria-label="Color ${a + 1}"></button>`).join('')}</div>
      ${invite ? `<button class="btn btn-primary big" id="join-invite">Entrar en la sala ${esc(invite)} ${icon('arrow')}</button>` : ''}
      <button class="btn ${invite ? '' : 'btn-primary'} big" id="create">${icon('plus')} Crear sala</button>
      <div class="join-row">
        <input id="code" maxlength="4" placeholder="CÓDIGO" autocapitalize="characters" autocomplete="off" spellcheck="false" />
        <button class="btn" id="join">Unirse</button>
      </div>
      <h3 class="sub">Juegos</h3>
      <div class="home-games">${playable.map((g) => `
        <button class="home-game" data-game="${g.id}" style="--accent:${g.color}">
          <span class="game-ico">${icon(g.icon)}</span>
          <span><b>${esc(g.name)}</b><small>${esc(g.tagline)}</small></span>
        </button>`).join('')}</div>
      <div class="steps">
        <div><b>1</b><span>Crea una sala</span></div>
        <div><b>2</b><span>Pasa el enlace al grupo</span></div>
        <div><b>3</b><span>¡A jugar!</span></div>
      </div>
      <div class="card soon-card"><b>${icon('calendar')} Reto Diario</b><span class="muted">Próximamente: un reto al día igual para todos.</span></div>
    </div>`;
  const nameEl = screen.querySelector('#name');
  const codeEl = screen.querySelector('#code');
  const grid = screen.querySelector('#avatar-grid');
  screen.querySelector('#avatar-btn').onclick = () => { grid.hidden = !grid.hidden; sfx.play('click'); };
  grid.onclick = (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    S.avatar = Number(b.dataset.a); localStorage.setItem('ward-avatar', String(S.avatar));
    grid.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    screen.querySelector('#avatar-btn .avatar').style.setProperty('--av', AVATAR_COLORS[S.avatar]);
    grid.hidden = true; sfx.play('pop');
  };
  const paintInitials = () => { const t = initial(nameEl.value || '?'); screen.querySelector('#avatar-btn .avatar').textContent = t; grid.querySelectorAll('button').forEach((x) => { x.textContent = t; }); };
  paintInitials();
  nameEl.addEventListener('input', paintInitials);
  codeEl.addEventListener('input', () => { codeEl.value = cleanCode(codeEl.value); });
  screen.querySelector('#create').onclick = () => { sfx.play('click'); createRoom(); };
  screen.querySelector('#join').onclick = () => {
    const c = cleanCode(codeEl.value);
    if (c.length !== 4) { codeEl.focus(); sfx.play('bad'); return toast('El código tiene 4 letras'); }
    sfx.play('click');
    joinRoom(c);
  };
  screen.querySelectorAll('.home-game').forEach((b) => { b.onclick = () => howToSheet(gameById(b.dataset.game)); });
  codeEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') screen.querySelector('#join').click(); });
  const ji = screen.querySelector('#join-invite');
  if (ji) ji.onclick = () => { sfx.play('click'); joinRoom(invite); };
  nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') (ji || screen.querySelector('#create')).click(); });
  if (!S.name) nameEl.focus();
}

function readName() {
  const el = screen.querySelector('#name');
  const n = (el?.value ?? S.name).trim().slice(0, 16);
  if (!n) { el?.focus(); sfx.play('bad'); toast('Pon un apodo para jugar'); return false; }
  S.name = n;
  localStorage.setItem('ward-name', n);
  return true;
}

function loading(text) {
  screen.innerHTML = h`<div class="loading"><div class="loader"><span></span><span></span><span></span></div><p>${text}</p></div>`;
}

/** Hoja inferior con las reglas de un juego */
function howToSheet(g) {
  document.querySelector('.sheet-wrap')?.remove();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet" role="dialog" aria-label="Cómo se juega ${esc(g.name)}" style="--accent:${g.color}">
      <div class="sheet-grip"></div>
      <div class="sheet-head"><span class="game-ico">${icon(g.icon)}</span><div><h2>${esc(g.name)}</h2><span class="muted small">${esc(g.players)} jugadores · ${esc(g.duration)}</span></div></div>
      <ol class="howto">${(g.howTo || [g.tagline]).map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
      <button class="btn btn-primary">¡Entendido!</button>
    </div>`;
  document.body.appendChild(wrap);
  sfx.play('whoosh');
  const close = () => { wrap.classList.add('out'); setTimeout(() => wrap.remove(), 250); };
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('.btn')) close(); });
}

function renderLobby() {
  const r = S.room;
  const game = gameById(r.gameId);
  const host = isHost();
  const players = r.players;
  const online = players.filter((p) => p.connected).length;
  // la sala se repinta entera con cada cambio: se conservan foco y desplazamiento, sin repetir la animación
  const again = !!screen.querySelector('.lobby');
  const gamesX = again ? screen.querySelector('.games').scrollLeft : 0;
  const focused = screen.contains(document.activeElement) ? focusSelector(document.activeElement) : null;
  // las ilustraciones ya cargadas se reutilizan para que no parpadeen al marcar temas
  const loaded = new Map([...screen.querySelectorAll('.topic .tic')].map((im) => [im.getAttribute('src'), im]));
  screen.innerHTML = `
    <div class="lobby ${again ? 'still' : ''}" style="--accent:${game.color}">
      <div class="code-card">
        <div class="muted small">Código de sala</div>
        <div class="code">${[...r.code].map((c, i) => `<span style="--i:${i}">${esc(c)}</span>`).join('')}</div>
        <button class="btn btn-primary" id="share">${icon('share')} Invitar amigos</button>
      </div>
      <h3 class="sub">Jugadores <span class="count-pill">${online}/${MAX_PLAYERS}</span></h3>
      <ul class="players">${players.map((p) => `<li class="${p.connected ? '' : 'off'} ${p.pid === S.you ? 'me' : ''}">${avatarHTML(p.pid)}<span>${esc(p.name)}${p.pid === r.hostId ? ` <span class="host-mark" title="Anfitrión">${icon('crown')}</span>` : ''}${p.pid === S.you ? ' <small>(tú)</small>' : ''}</span></li>`).join('')}
        ${online < 3 ? `<li class="ghost"><span class="avatar">${icon('plus')}</span><span>Esperando amigos…</span></li>` : ''}</ul>
      <h3 class="sub">Juego</h3>
      <div class="games">${GAMES.map((g) => `
        <button class="game-card ${g.id === r.gameId ? 'selected' : ''} ${g.available ? '' : 'disabled'}" data-game="${g.id}" style="--accent:${g.color}" ${host && g.available ? '' : 'tabindex="-1"'}>
          <span class="game-ico">${icon(g.icon)}</span>
          <span class="game-name">${esc(g.name)}</span>
          <span class="game-tag">${esc(g.tagline)}</span>
          <span class="game-meta">${g.available ? `${esc(g.players)} jugadores · ${esc(g.duration)}` : 'Próximamente'}</span>
        </button>`).join('')}</div>
      <div class="settings card">
        <div class="settings-head"><b>${esc(game.name)}</b><button class="btn-link" id="howto">¿Cómo se juega?</button></div>
        ${game.configSchema.map((f) => `
          <div class="config-row"><span>${esc(f.label)}</span><div class="seg">${f.options.map((o) => `
            <button class="seg-btn ${r.config[f.key] === o.v ? 'on' : ''}" data-key="${f.key}" data-value="${o.v}" ${host ? '' : 'disabled'}>${esc(o.label)}</button>`).join('')}</div></div>`).join('')}
        ${r.topics ? topicsHTML(r.topics, r.config[game.topicKey] || [], host) : ''}
      </div>
      ${host
        ? `<p class="muted small center host-note">${icon('info')} Eres el anfitrión: la sala vive en este navegador. No cierres esta pestaña ni la dejes mucho rato en segundo plano.</p>
           <div class="start-dock"><button class="btn btn-primary big start-btn" id="start">${icon('play')} Empezar ${esc(game.name)}</button></div>`
        : `<p class="waiting"><span class="dots"><i></i><i></i><i></i></span> Esperando a que el anfitrión empiece</p>`}
    </div>`;
  screen.querySelectorAll('.topic .tic').forEach((im) => { const old = loaded.get(im.getAttribute('src')); if (old) im.replaceWith(old); });
  screen.querySelector('#share').onclick = shareLink;
  screen.querySelector('#howto').onclick = () => howToSheet(game);
  if (host) {
    screen.querySelectorAll('.game-card').forEach((b) => {
      b.onclick = () => { const g = gameById(b.dataset.game); if (g.available) { sfx.play('click'); if (g.id !== r.gameId) S.topicsOpen = null; send({ t: 'select', gameId: g.id }); } else toast(`${g.name} llega pronto`); };
    });
    screen.querySelectorAll('.seg-btn').forEach((b) => { b.onclick = () => { sfx.play('click'); send({ t: 'config', key: b.dataset.key, value: Number(b.dataset.value) }); }; });
    screen.querySelectorAll('.topic').forEach((b) => { b.onclick = () => { sfx.play('click'); send({ t: 'topic', name: b.dataset.topic }); }; });
    screen.querySelectorAll('.topics-tools button').forEach((b) => { b.onclick = () => { sfx.play('click'); send({ t: 'topic', all: b.dataset.all === '1' }); }; });
    screen.querySelector('#start').onclick = () => { sfx.play('go'); send({ t: 'start' }); };
  }
  const toggle = screen.querySelector('.topics-toggle');
  if (toggle) toggle.onclick = () => {
    S.topicsOpen = !topicsOpen();
    sfx.play('click');
    toggle.setAttribute('aria-expanded', S.topicsOpen);
    toggle.parentElement.classList.toggle('open', S.topicsOpen);
    screen.querySelector('.topics-panel').hidden = !S.topicsOpen;
  };
  const strip = screen.querySelector('.games');
  const newGame = S.lobbyGame !== r.gameId;
  S.lobbyGame = r.gameId;
  if (again && !newGame) strip.scrollLeft = gamesX;
  else {
    const sel = strip.querySelector('.game-card.selected');
    strip.scrollLeft = sel.offsetLeft - strip.offsetLeft - 16;
    if (again && host && toggle) screen.querySelector('.settings').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  if (focused) screen.querySelector(focused)?.focus({ preventScroll: true });
}

/** Selector para volver a encontrar un botón de la sala tras repintarla */
function focusSelector(el) {
  if (el.id) return `#${el.id}`;
  const attrs = [...el.attributes].filter((a) => a.name.startsWith('data-'));
  if (attrs.length) return attrs.map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  return el.classList.contains('topics-toggle') ? '.topics-toggle' : null;
}

/** Desplegable de temas: el anfitrión marca los que quiera; el resto lo abre solo para mirar */
function topicsHTML(topics, selected, host) {
  const on = new Set(selected);
  const chosen = topics.filter((t) => on.has(t.name));
  const count = !on.size ? 'Ninguno elegido' : on.size === topics.length ? `Todos (${topics.length})` : `${on.size} de ${topics.length} elegidos`;
  const open = topicsOpen();
  return `
    <section class="topics ${open ? 'open' : ''}">
      <button class="topics-toggle" type="button" aria-expanded="${open}" aria-controls="topics-panel">
        <span class="topics-title"><b>Elige los temas</b><small class="${on.size ? 'muted' : 'none'}">${count}</small></span>
        <span class="topics-peek">${chosen.slice(0, 3).map((t) => `<i>${topicIcon(t.icon)}</i>`).join('')}${chosen.length > 3 ? `<small>+${chosen.length - 3}</small>` : ''}</span>
        ${icon('chevron', 'chev')}
      </button>
      <div class="topics-panel" id="topics-panel" ${open ? '' : 'hidden'}>
        ${host ? '<div class="topics-tools"><button type="button" data-all="1">Marcar todos</button><button type="button" data-all="0">Quitar todos</button></div>' : ''}
        <div class="topic-grid">${topics.map((t) => `
          <button type="button" class="topic ${on.has(t.name) ? 'on' : ''}" data-topic="${esc(t.name)}" aria-pressed="${on.has(t.name)}" style="--tc:${topicColor(t)}" ${host ? '' : 'disabled'}>
            ${t.adult ? '<span class="topic-age">+18</span>' : ''}
            <span class="topic-check">${icon('check')}</span>
            <span class="topic-ico">${topicIcon(t.icon)}</span>
            <span class="topic-name">${esc(t.name.replace(/\s*\(\+18\)/, ''))}</span>
          </button>`).join('')}</div>
      </div>
    </section>`;
}
const topicColor = (t) => (/^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#8b7cf6');
/** Abierto de entrada para el anfitrión, cerrado para los invitados, hasta que cada uno lo cambie */
const topicsOpen = () => S.topicsOpen ?? isHost();

let joinCount = null;
function notifyJoins() {
  const n = S.room?.players.filter((p) => p.connected).length ?? 0;
  if (joinCount !== null && n > joinCount) sfx.play('join');
  joinCount = n;
}

function renderGame() {
  const key = `${S.room.gameId}:${S.room.matchId}`;
  if (!S.view || S.viewKey !== key) {
    S.view?.destroy();
    screen.innerHTML = '<div id="game-root"></div>';
    S.view = VIEWS[S.room.gameId](screen.querySelector('#game-root'), {
      send: (payload) => send({ t: 'action', payload }),
      me: () => S.you,
      playerName,
      playerAvatar,
      avatarHTML,
      isAway: (pid) => !!S.room?.players.find((p) => p.pid === pid)?.away,
      hostNow,
      sfx,
    });
    S.viewKey = key;
  }
  if (S.game) S.view.update(S.game);
}

/* Cuenta atrás 3-2-1 común a los juegos que tienen fase de intro */
let cdRaf = 0, cdLast = null;
function countdownWatch() {
  const g = S.game;
  const active = S.room?.phase === 'game' && g?.phase === 'intro' && g.playStart;
  let el = document.getElementById('countdown');
  if (!active) { el?.remove(); cancelAnimationFrame(cdRaf); cdRaf = 0; cdLast = null; return; }
  if (!el) { el = document.createElement('div'); el.id = 'countdown'; document.body.appendChild(el); }
  if (cdRaf) return;
  const tick = () => {
    const left = (S.game?.playStart ?? 0) - hostNow();
    const n = Math.ceil(left / 1000);
    if (left <= 0 || S.game?.phase !== 'intro') {
      if (cdLast !== 0) { el.innerHTML = '<span class="go">¡YA!</span>'; sfx.play('go'); cdLast = 0; }
      cdRaf = 0;
      setTimeout(() => el.remove(), 600);
      return;
    }
    if (n !== cdLast && n <= 3) { el.innerHTML = `<span>${n}</span>`; sfx.play('count'); cdLast = n; }
    cdRaf = requestAnimationFrame(tick);
  };
  cdRaf = requestAnimationFrame(tick);
}

function countUp(el, to, ms = 900) {
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    el.textContent = Math.round(to * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderResults() {
  const res = S.room.results;
  const g = gameById(res.gameId);
  const host = isHost();
  const top = res.ranking.slice(0, 3);
  const order = [top[1], top[0], top[2]].filter(Boolean);
  const winner = res.ranking[0]?.pid;
  screen.innerHTML = `
    <div class="results" style="--accent:${g.color}">
      <div class="results-head"><span class="game-ico">${icon(g.icon)}</span><h2>${esc(g.name)}</h2></div>
      ${winner ? `<div class="winner-line">${icon('trophy')} Gana <b>${esc(playerName(winner))}</b></div>` : ''}
      <div class="podium">${order.map((e) => {
        const place = res.ranking.indexOf(e) + 1;
        return `<div class="step place-${place}">${place === 1 ? `<span class="crown">${icon('crown')}</span>` : ''}${avatarHTML(e.pid, 'podium-av')}<span class="pname">${esc(playerName(e.pid))}</span><span class="pscore"><b data-count="${Number(e.score) || 0}">0</b>${res.scoreLabel ? ' ' + esc(res.scoreLabel) : ''}</span><div class="block"><span>${place}</span></div></div>`;
      }).join('')}</div>
      <div class="awards">${res.awards.map((a, i) => `<div class="award" style="--i:${i}">${avatarHTML(a.pid)}<div><b>${esc(a.title)}</b><span>${esc(playerName(a.pid))} · ${esc(a.detail)}</span></div></div>`).join('')}</div>
      <ol class="standings">${res.ranking.map((e, i) => `<li class="${e.pid === S.you ? 'me' : ''}"><span class="pos">${i + 1}</span>${avatarHTML(e.pid)}<span class="grow">${esc(playerName(e.pid))}${e.pid === S.you ? ' <small>(tú)</small>' : ''}</span><b>${Number(e.score) || 0}</b></li>`).join('')}</ol>
      <button class="btn" id="share-result">${icon('share')} Compartir resultado</button>
      ${host
        ? `<button class="btn btn-primary big" id="again">${icon('repeat')} Revancha</button><button class="btn big" id="lobby">${icon('grid')} Elegir otro juego</button>`
        : `<p class="waiting"><span class="dots"><i></i><i></i><i></i></span> El anfitrión elige: revancha u otro juego</p>`}
    </div>`;
  screen.querySelectorAll('[data-count]').forEach((el) => setTimeout(() => countUp(el, Number(el.dataset.count)), 600));
  if (confetti()) sfx.play(winner === S.you ? 'win' : 'reveal');
  screen.querySelector('#share-result').onclick = () => {
    const lines = res.ranking.map((e, i) => `${i + 1}. ${playerName(e.pid)} — ${e.score}`);
    const best = res.awards.find((a) => a.title === 'Diccionario viviente');
    copyText(`${g.name} en Aword\n${lines.join('\n')}${best ? `\nPalabra más rara: ${best.detail}` : ''}\n${inviteUrl()}`, 'Resultado copiado');
  };
  if (host) {
    screen.querySelector('#again').onclick = () => { sfx.play('go'); send({ t: 'start' }); };
    screen.querySelector('#lobby').onclick = () => { sfx.play('click'); send({ t: 'lobby' }); };
  }
}

/* ---------- Detalles ---------- */

function inviteUrl() {
  return `${location.origin}${location.pathname}?sala=${S.code}${keepParams('&')}`;
}

function keepParams(sep = '?') {
  const ph = new URLSearchParams(location.search).get('peerhost');
  return ph ? `${sep}peerhost=${encodeURIComponent(ph)}` : '';
}

function setUrl(code) {
  const url = code ? `?sala=${code}${keepParams('&')}` : location.pathname + keepParams();
  history.replaceState(null, '', url);
}

async function shareLink() {
  const url = inviteUrl();
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'Aword', text: `¡Únete a mi sala de Aword! Código ${S.code}`, url }); return; } catch { /* cancelado */ }
  }
  copyText(url, 'Enlace copiado. ¡Pégalo en el grupo!');
}

async function copyText(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg); } catch { prompt('Copia esto:', text); }
}

function banner(text) {
  let b = document.getElementById('banner');
  if (!b) { b = document.createElement('div'); b.id = 'banner'; document.body.appendChild(b); }
  b.textContent = text;
}
function versionBanner() {
  banner('Hay una versión nueva del juego: toca aquí para recargar');
  const b = document.getElementById('banner');
  b.style.cursor = 'pointer';
  b.onclick = () => location.reload();
}
function hideBanner() { document.getElementById('banner')?.remove(); }

const PALETTE = AVATAR_COLORS;
function initial(name) { return [...String(name).trim()][0]?.toUpperCase() || '?'; }

let confettiFor = null;
function confetti() {
  const key = `${S.room?.matchId}:${S.room?.gameId}`;
  if (confettiFor === key) return false; // una vez por partida
  confettiFor = key;
  const box = document.createElement('div');
  box.className = 'confetti';
  box.innerHTML = Array.from({ length: 80 }, () => {
    const c = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    return `<i style="left:${Math.random() * 100}%;background:${c};animation-duration:${2 + Math.random() * 2.5}s;animation-delay:${Math.random() * 0.8}s"></i>`;
  }).join('');
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 6000);
  return true;
}

function floatEmoji(e, who) {
  const el = document.createElement('div');
  el.className = 'float-emoji';
  el.style.left = `${10 + Math.random() * 70}%`;
  const r = REACTIONS.find(([id]) => id === e);
  if (!r) return;
  el.innerHTML = `<span>${icon(r[1])}</span><small>${esc(who)}</small>`;
  el.style.setProperty('--drift', `${(Math.random() - 0.5) * 80}px`);
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function setupReactions() {
  const bar = document.getElementById('reactions');
  bar.innerHTML = REACTIONS.map(([id, ic]) => `<button aria-label="Reaccionar ${id}" data-r="${id}">${icon(ic)}</button>`).join('');
  bar.querySelectorAll('button').forEach((b, i) => {
    b.addEventListener('pointerdown', (ev) => ev.preventDefault()); // no quitar el foco del teclado
    b.onclick = () => { if (S.room) send({ t: 'react', e: REACTIONS[i][0] }); };
  });
}

// Antitrampas suave: avisar si alguien se va de la pestaña durante la partida
document.addEventListener('visibilitychange', () => { if (S.room) send({ t: 'away', v: document.hidden }); });
window.addEventListener('beforeunload', (e) => { if (S.host && S.room?.players.length > 1) { e.preventDefault(); e.returnValue = ''; } });

setupReactions();
renderHome();

// Exponer para pruebas automáticas
window.__ward = S;
