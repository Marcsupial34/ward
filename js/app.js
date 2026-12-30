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
import { art, gameArt } from './art.js';
import { Particles } from './particles.js';
import { anim, SPRING } from './motion.js';
import { canInstall, install, onInstallChange } from './pwa.js';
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
    const futP = fetch('data/futbol.txt').then((r) => r.text());
    const sitP = fetch('data/situaciones.txt').then((r) => r.text());
    let opened = null;
    for (let i = 0; i < 6 && !opened; i++) {
      try { opened = await openHost(randomCode(), onIncoming); } catch (e) { if (e.message !== 'taken') throw e; }
    }
    if (!opened) throw new Error('No se pudo reservar un código');
    const [lexicon, temas, impostor, futbol, situaciones] = await Promise.all([lexP, temasP, impP, futP, sitP]);
    S.code = opened.code;
    S.peer = opened.peer;
    S.host = new RoomHost({ code: S.code, resources: { lexicon, temas, impostor, futbol, situaciones }, send: hostSend });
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
  keepAwake();
}

function renderTopbar() {
  const mute = `<button class="icon-btn" id="mute" aria-label="${sfx.muted ? 'Activar sonido' : 'Silenciar'}">${icon(sfx.muted ? 'mute' : 'volume')}</button>`;
  topbar.innerHTML = S.room
    ? h`<span class="logo">aword<i></i></span><span class="room-chip">Sala <b>${S.room.code}</b></span>` + mute + `<button class="btn-link" id="leave">Salir</button>`
    : `<span class="spacer"></span>${mute}`;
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
      <div class="entrada">
        <div class="hero">
          <h1 aria-label="Aword">${LOGO.map((l, i) => `<button type="button" tabindex="-1" aria-hidden="true" style="--i:${i};--g:${[-24, 16, -12, 26, -18, 40][i]}deg">${art(`logo-${l}`)}</button>`).join('')}</h1>
          <p>Juegos de palabras para picarte con tus amigos. Entran con un enlace, sin cuenta.</p>
        </div>
        ${error ? h`<div class="error" role="alert">${error}</div>` : ''}
        ${invite ? `<div class="invite">${icon('ticket')}<span>Te han invitado a la sala <b>${esc(invite)}</b></span></div>` : ''}
        <div class="profile">
          <button class="avatar-pick" id="avatar-btn" aria-label="Cambiar color">${monogram(S.name || '?', S.avatar, 'xl')}<span class="edit">${icon('edit')}</span></button>
          <label class="field grow"><span>Tu apodo</span>
            <input id="name" maxlength="16" autocomplete="nickname" placeholder="Ej. Marta" value="${esc(S.name)}" /></label>
        </div>
        <div class="avatar-grid" id="avatar-grid" hidden>${AVATARS.map((a) => `<button class="${a === S.avatar ? 'on' : ''}" data-a="${a}" aria-label="Color ${a + 1}">${monogram('?', a)}</button>`).join('')}</div>
        ${invite ? `<button class="btn btn-primary big" id="join-invite">Entrar en la sala</button>` : ''}
        <button class="btn ${invite ? '' : 'btn-primary'} big" id="create">Crear sala</button>
        <p class="join-t">¿Ya tienes el código de una sala?</p>
        <div class="join-row">
          <label class="code-in"><input id="code" maxlength="4" aria-label="Código de sala" autocapitalize="characters" autocomplete="off" spellcheck="false" />${'<span class="hueco" aria-hidden="true"></span>'.repeat(4)}</label>
          <button class="btn" id="join">Unirse</button>
        </div>
      </div>
      <div>
        <h2 class="sub">Los juegos</h2>
        <div class="home-games">${playable.map((g) => `
          <button class="portada" data-game="${g.id}" style="--accent:${g.color}">${gameArt(g)}<b>${esc(g.name)}</b><small>${esc(g.tagline)}</small></button>`).join('')}</div>
        <div id="install"></div>
      </div>
    </div>`;
  renderInstall();
  screen.querySelectorAll('.hero h1 button').forEach((b) => b.addEventListener('pointerdown', () => {
    sfx.play('pop');
    anim(b, [{ transform: 'none' }, { transform: `translateY(-38%) rotate(${Math.random() < 0.5 ? -16 : 16}deg)`, easing: 'ease-in', offset: 0.35 }, { transform: 'none' }], { duration: 700, easing: SPRING });
  }));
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
  const paintInitials = () => { const t = initial(nameEl.value || '?'); screen.querySelectorAll('.entrada .avatar').forEach((x) => { x.textContent = t; }); };
  paintInitials();
  nameEl.addEventListener('input', paintInitials);
  const slots = [...screen.querySelectorAll('.hueco')];
  const paintCode = () => slots.forEach((x, i) => { const c = codeEl.value[i] || ''; if (x.textContent !== c) x.textContent = c; x.classList.toggle('lleno', !!c); x.classList.toggle('sig', i === codeEl.value.length); });
  paintCode();
  codeEl.addEventListener('input', () => { const n = slots.filter((x) => x.textContent).length; codeEl.value = cleanCode(codeEl.value); if (codeEl.value.length > n) sfx.play('tile'); paintCode(); });
  screen.querySelector('#create').onclick = () => { sfx.play('click'); createRoom(); };
  screen.querySelector('#join').onclick = () => {
    const c = cleanCode(codeEl.value);
    if (c.length !== 4) { codeEl.focus(); sfx.play('bad'); return toast('El código tiene 4 letras'); }
    sfx.play('click');
    joinRoom(c);
  };
  screen.querySelectorAll('.home-games .portada').forEach((b) => { b.onclick = () => howToSheet(gameById(b.dataset.game)); });
  codeEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') screen.querySelector('#join').click(); });
  const ji = screen.querySelector('#join-invite');
  if (ji) ji.onclick = () => { sfx.play('click'); joinRoom(invite); };
  nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') (ji || screen.querySelector('#create')).click(); });
  if (!S.name && matchMedia('(pointer: fine)').matches) nameEl.focus();
}

const LOGO = ['a', 'w', 'o', 'r', 'd', 'punto'];

/** Invitación a instalar la app (solo donde se puede y si aún no está instalada) */
function renderInstall() {
  const box = document.getElementById('install');
  if (!box) return;
  const how = canInstall();
  box.innerHTML = how ? `<div class="card install"><img src="img/icono-192.png" alt=""><div class="grow"><b>Aword en tu móvil</b><span class="muted small">${how === 'ios' ? 'En Safari, pulsa Compartir y luego «Añadir a pantalla de inicio».' : 'A pantalla completa y con su icono.'}</span></div>${how === 'ios' ? '' : '<button class="btn">Instalar</button>'}</div>` : '';
  const b = box.querySelector('.btn');
  if (b) b.onclick = () => { sfx.play('click'); install(); };
}
onInstallChange(renderInstall);

function readName() {
  const el = screen.querySelector('#name');
  const n = (el?.value ?? S.name).trim().slice(0, 16);
  if (!n) { el?.focus(); sfx.play('bad'); toast('Pon un apodo para jugar'); return false; }
  S.name = n;
  localStorage.setItem('ward-name', n);
  return true;
}

function loading(text) {
  screen.innerHTML = h`<div class="loading"><div class="loader" aria-hidden="true"><span class="ficha" style="--i:0">a</span><span class="ficha" style="--i:1">w</span><span class="ficha" style="--i:2">o</span><span class="ficha" style="--i:3">r</span><span class="ficha" style="--i:4">d</span></div><p>${text}</p></div>`;
}

/** Hoja inferior con las reglas de un juego */
function howToSheet(g) {
  document.querySelector('.sheet-wrap')?.remove();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet" role="dialog" aria-label="Cómo se juega ${esc(g.name)}" style="--accent:${g.color}">
      <div class="sheet-head">${gameArt(g)}<div><h2>${esc(g.name)}</h2><span>De ${esc(g.players.replace('–', ' a '))} jugadores, unos ${esc(g.duration.replace('~', ''))}</span></div></div>
      <ol class="howto">${(g.howTo || [g.tagline]).map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
      <button class="btn btn-primary">Entendido</button>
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
      <div class="lado">
      <div class="code-card">
        <div class="code" role="img" aria-label="Código de sala ${esc(r.code)}">${[...r.code].map((c, i) => `<span class="ficha" style="--i:${i};--g:${[-20, 14, -10, 22][i]}deg">${esc(c)}</span>`).join('')}</div>
        <button class="btn ${online > 1 ? '' : 'btn-primary'}" id="share">${icon('share')} Invitar amigos</button>
      </div>
      <h2 class="sub">En la sala<span class="count-pill">${online} de ${MAX_PLAYERS}</span></h2>
      <ul class="players">${players.map((p) => `<li class="${p.connected ? '' : 'off'}"><span class="cara">${avatarHTML(p.pid)}${p.pid === r.hostId ? `<span class="host-mark" title="Anfitrión">${icon('crown')}</span>` : ''}</span><span>${p.pid === S.you ? 'Tú' : esc(p.name)}</span></li>`).join('')}
        ${Array.from({ length: Math.max(0, 4 - players.length) }, () => `<li class="ghost"><span class="avatar"></span><span>Libre</span></li>`).join('')}</ul>
      </div>
      <div>
      <h2 class="sub">Elige el juego</h2>
      <div class="games">${GAMES.filter((g) => g.available).map((g) => `
        <button class="portada ${g.id === r.gameId ? 'selected' : ''}" data-game="${g.id}" style="--accent:${g.color}" ${host ? '' : 'tabindex="-1"'} aria-pressed="${g.id === r.gameId}">${gameArt(g)}<b>${esc(g.name)}</b><small>De ${esc(g.players.replace('–', ' a '))} jugadores</small></button>`).join('')}</div>
      <div class="settings card">
        <div class="settings-head"><b>${esc(game.name)}</b><button class="btn-link" id="howto">¿Cómo se juega?</button></div>
        ${game.configSchema.map((f) => `
          <div class="config-row"><span>${esc(f.label)}</span><div class="seg">${f.options.map((o) => `
            <button class="seg-btn ${r.config[f.key] === o.v ? 'on' : ''}" data-key="${f.key}" data-value="${o.v}" ${host ? '' : 'disabled'}>${esc(o.label)}</button>`).join('')}</div></div>${hintHTML(f, r.config[f.key])}`).join('')}
        ${r.topics ? topicsHTML(r.topics, r.config[game.topicKey] || [], host) : ''}
      </div>
      ${host
        ? `<p class="muted small center host-note">${icon('info')} La sala vive en tu navegador: no cierres esta pestaña mientras jugáis.</p>
           <div class="start-dock"><button class="btn btn-primary big start-btn" id="start">Empezar ${esc(game.name)}</button></div>`
        : `<p class="waiting"><span class="dots"><i></i><i></i><i></i></span> Esperando a que ${esc(playerName(r.hostId))} empiece</p>`}
      </div>
    </div>`;
  screen.querySelectorAll('.topic .tic').forEach((im) => { const old = loaded.get(im.getAttribute('src')); if (old) im.replaceWith(old); });
  screen.querySelector('#share').onclick = shareLink;
  screen.querySelector('#howto').onclick = () => howToSheet(game);
  if (host) {
    screen.querySelectorAll('.games .portada').forEach((b) => {
      b.onclick = () => { const g = gameById(b.dataset.game); sfx.play('click'); if (g.id !== r.gameId) { S.topicsOpen = null; send({ t: 'select', gameId: g.id }); } };
    });
    screen.querySelectorAll('.seg-btn').forEach((b) => { b.onclick = () => { sfx.play('click'); send({ t: 'config', key: b.dataset.key, value: Number(b.dataset.value) }); }; });
    screen.querySelectorAll('.topic').forEach((b) => { b.onclick = () => { sfx.play('tile'); send({ t: 'topic', name: b.dataset.topic }); }; });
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
    const sel = strip.querySelector('.portada.selected');
    strip.scrollLeft = sel.offsetLeft - strip.offsetLeft - 16;
    if (again && host && toggle) screen.querySelector('.settings').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  if (focused) screen.querySelector(focused)?.focus({ preventScroll: true });
}

/** Explicación de la opción elegida, si la tiene */
function hintHTML(field, value) {
  const hint = field.options.find((o) => o.v === value)?.hint;
  return hint ? `<p class="config-hint">${esc(hint)}</p>` : '';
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

/** Durante la partida la pantalla no se apaga sola: si se bloquea el móvil, se corta la conexión */
let awake = null;
async function keepAwake() {
  const want = S.room?.phase === 'game' && document.visibilityState === 'visible';
  if (!want) { awake?.then((l) => l?.release()).catch(() => {}); awake = null; return; }
  if (awake) return;
  awake = navigator.wakeLock?.request('screen').catch(() => null) ?? null;
  const lock = await awake;
  if (!lock) awake = null;
  else lock.addEventListener('release', () => { awake = null; });
}
document.addEventListener('visibilitychange', keepAwake);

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
      if (cdLast !== 0) { el.innerHTML = '<span class="go">Ya</span>'; sfx.play('go'); cdLast = 0; }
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
  const solo = res.ranking.length < 2;
  screen.innerHTML = `
    <div class="results" style="--accent:${g.color}">
      ${winner ? `<div class="ganador">${art('trofeo')}<h2>${winner === S.you ? '¡Has ganado!' : `Gana ${esc(playerName(winner))}`}</h2><p>${esc(g.name)}${res.note ? `. ${esc(res.note)}` : ''}</p></div>` : `<h2 class="center">${esc(g.name)}</h2>`}
      ${solo ? '' : `<div class="podium">${order.map((e) => {
        const place = res.ranking.indexOf(e) + 1;
        return `<div class="step place-${place}">${avatarHTML(e.pid)}<span class="pname">${esc(playerName(e.pid))}</span><span class="pscore"><b data-count="${Number(e.score) || 0}">0</b>${res.scoreLabel ? ' ' + esc(res.scoreLabel) : ''}</span><div class="block">${place}</div></div>`;
      }).join('')}</div>`}
      <div class="awards">${res.awards.map((a, i) => `<div class="award" style="--i:${i}">${avatarHTML(a.pid)}<div><b>${esc(a.title)}</b><span>${esc(playerName(a.pid))}, ${esc(a.detail)}</span></div></div>`).join('')}</div>
      ${res.ranking.length > 3 || solo ? `<ol class="standings">${res.ranking.map((e, i) => `<li class="${e.pid === S.you ? 'me' : ''}"><span class="pos">${i + 1}</span>${avatarHTML(e.pid)}<span class="grow">${esc(playerName(e.pid))}</span><b>${Number(e.score) || 0}</b></li>`).join('')}</ol>` : ''}
      <div class="acciones">
      ${host
        ? `<button class="btn btn-primary big" id="again">Revancha</button><button class="btn" id="lobby">Elegir otro juego</button>`
        : `<p class="waiting"><span class="dots"><i></i><i></i><i></i></span> ${esc(playerName(S.room.hostId))} elige: revancha u otro juego</p>`}
      <button class="btn" id="share-result">${icon('share')} Compartir resultado</button>
      </div>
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

function initial(name) { return [...String(name).trim()][0]?.toUpperCase() || '?'; }

let confettiFor = null;
function confetti() {
  const key = `${S.room?.matchId}:${S.room?.gameId}`;
  if (confettiFor === key) return false; // una vez por partida
  confettiFor = key;
  const c = document.createElement('canvas');
  c.className = 'fx full';
  document.body.appendChild(c);
  setTimeout(() => new Particles(c).confetti(['#ffc23d', '#fbf2de', '#ff5a3f', '#37d08a', '#4f8ff0']), 450);
  setTimeout(() => c.remove(), 6500);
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
