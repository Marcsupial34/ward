// Aplicación: pantallas (inicio, sala, partida, resultados) y conexión.
import { RoomHost, MAX_PLAYERS } from './host.js';
import { openHost, openClient, randomCode, cleanCode } from './net.js';
import { loadLexicon } from './lexicon.js';
import { GAMES, gameById } from './games/index.js';
import { VIEWS } from './views.js';
import { h, esc, toast } from './ui.js';
import { VERSION } from './version.js';

const EMOJIS = ['😂', '🔥', '😱', '👏', '🤯', '💀'];
const screen = document.getElementById('screen');
const topbar = document.getElementById('topbar');

const S = {
  name: localStorage.getItem('ward-name') || '',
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
};
sessionStorage.setItem('ward-token', S.token);

function makeToken() {
  return (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now());
}

const hostNow = () => Date.now() + S.offset;
const playerName = (pid) => S.room?.players.find((p) => p.pid === pid)?.name ?? '¿?';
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
      break;
    case 'toast':
      toast(String(msg.msg || ''));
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
    S.you = S.host.join(S.token, S.name).pid;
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
    const r = S.host.join(String(d.token || '').slice(0, 64), d.name);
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
    onOpen: () => S.conn.send({ t: 'hello', token: S.token, name: S.name }),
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

function render() {
  renderTopbar();
  if (!S.room) return;
  const phase = S.room.phase;
  if (phase !== 'game' && S.view) { S.view.destroy(); S.view = null; S.viewKey = null; }
  if (phase === 'lobby') renderLobby();
  else if (phase === 'game') renderGame();
  else if (phase === 'results') renderResults();
}

function renderTopbar() {
  topbar.innerHTML = S.room
    ? h`<span class="logo">Ward</span><span class="room-chip">Sala <b>${S.room.code}</b></span><button class="btn-link" id="leave">Salir</button>`
    : `<span class="logo">Ward</span>`;
  const btn = topbar.querySelector('#leave');
  if (btn) {
    btn.onclick = () => {
      if (btn.dataset.armed) return leave();
      btn.dataset.armed = '1';
      btn.textContent = S.host ? '¿Cerrar la sala para todos?' : '¿Seguro?';
      setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = 'Salir'; } }, 3000);
    };
  }
}

function renderHome(error) {
  renderTopbar();
  const invite = cleanCode(new URLSearchParams(location.search).get('sala'));
  screen.innerHTML = `
    <div class="home">
      <div class="hero">
        <h1>Ward</h1>
        <p>Juegos de palabras para competir con amigos. Sin cuentas, solo un enlace.</p>
      </div>
      <div class="game-strip" aria-hidden="true"><div class="game-strip-inner">${[...GAMES, ...GAMES].map((g) => `<span>${g.emoji} ${esc(g.name)}</span>`).join('')}</div></div>
      ${error ? h`<div class="error">${error}</div>` : ''}
      ${invite ? h`<div class="invite">Te han invitado a la sala <b>${invite}</b></div>` : ''}
      <label class="field"><span>Tu apodo</span>
        <input id="name" maxlength="16" autocomplete="nickname" placeholder="Ej. Marta" value="${esc(S.name)}" /></label>
      ${invite ? `<button class="btn btn-primary big" id="join-invite">Entrar en la sala</button>` : ''}
      <button class="btn ${invite ? '' : 'btn-primary'} big" id="create">Crear sala</button>
      <div class="join-row">
        <input id="code" maxlength="4" placeholder="CÓDIGO" autocapitalize="characters" autocomplete="off" spellcheck="false" />
        <button class="btn" id="join">Unirse</button>
      </div>
      <div class="card soon-card"><b>📅 Reto Diario</b><span class="muted">Próximamente: un reto al día igual para todos.</span></div>
      <p class="muted small center">Prototipo · 5 juegos: Rareza Extrema, Bomba de Sílabas, El Impostor, Cadena Mortal y Regla Rara</p>
    </div>`;
  const nameEl = screen.querySelector('#name');
  const codeEl = screen.querySelector('#code');
  codeEl.addEventListener('input', () => { codeEl.value = cleanCode(codeEl.value); });
  screen.querySelector('#create').onclick = createRoom;
  screen.querySelector('#join').onclick = () => {
    const c = cleanCode(codeEl.value);
    if (c.length !== 4) { codeEl.focus(); return toast('El código tiene 4 letras'); }
    joinRoom(c);
  };
  codeEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') screen.querySelector('#join').click(); });
  const ji = screen.querySelector('#join-invite');
  if (ji) ji.onclick = () => joinRoom(invite);
  nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') (ji || screen.querySelector('#create')).click(); });
  if (!S.name) nameEl.focus();
}

function readName() {
  const el = screen.querySelector('#name');
  const n = (el?.value ?? S.name).trim().slice(0, 16);
  if (!n) { el?.focus(); toast('Pon un apodo para jugar'); return false; }
  S.name = n;
  localStorage.setItem('ward-name', n);
  return true;
}

function loading(text) {
  screen.innerHTML = h`<div class="loading"><div class="spinner"></div><p>${text}</p></div>`;
}

function renderLobby() {
  const r = S.room;
  const game = gameById(r.gameId);
  const host = isHost();
  const players = r.players;
  screen.innerHTML = `
    <div class="lobby">
      <div class="code-card">
        <div class="muted small">Código de sala</div>
        <div class="code">${esc(r.code)}</div>
        <button class="btn btn-primary" id="share">📋 Copiar enlace de invitación</button>
      </div>
      <h3 class="sub">Jugadores <span class="muted">${players.filter((p) => p.connected).length}/${MAX_PLAYERS}</span></h3>
      <ul class="players">${players.map((p) => h`<li class="${p.connected ? '' : 'off'}"><span class="avatar" style="background:${avatarColor(p.name)}">${initial(p.name)}</span>${p.name}${p.pid === r.hostId ? ' 👑' : ''}${p.pid === S.you ? ' (tú)' : ''}${p.connected ? '' : ' · desconectado'}</li>`).join('')}</ul>
      <h3 class="sub">Juego</h3>
      <div class="games">${GAMES.map((g) => `
        <button class="game-card ${g.id === r.gameId ? 'selected' : ''} ${g.available ? '' : 'disabled'}" data-game="${g.id}" style="--accent:${g.color}" ${host && g.available ? '' : 'tabindex="-1"'}>
          <span class="game-emoji">${g.emoji}</span>
          <span class="game-name">${esc(g.name)}</span>
          <span class="game-tag">${esc(g.tagline)}</span>
          <span class="game-meta">${g.available ? `${esc(g.players)} jugadores · ${esc(g.duration)}` : 'Próximamente'}</span>
        </button>`).join('')}</div>
      ${game.configSchema.map((f) => `
        <div class="config-row"><span>${esc(f.label)}</span><div class="seg">${f.options.map((o) => `
          <button class="seg-btn ${r.config[f.key] === o.v ? 'on' : ''}" data-key="${f.key}" data-value="${o.v}" ${host ? '' : 'disabled'}>${esc(o.label)}</button>`).join('')}</div></div>`).join('')}
      ${host
        ? `<button class="btn btn-primary big" id="start">Empezar ${esc(game.name)}</button>
           <p class="muted small center">Eres el anfitrión: la sala vive en este navegador. No cierres esta pestaña ni la dejes en segundo plano mucho rato.</p>`
        : `<p class="waiting">Esperando a que el anfitrión empiece…</p>`}
    </div>`;
  screen.querySelector('#share').onclick = shareLink;
  if (host) {
    screen.querySelectorAll('.game-card').forEach((b) => {
      b.onclick = () => { const g = gameById(b.dataset.game); if (g.available) send({ t: 'select', gameId: g.id }); else toast(`${g.name} llega pronto`); };
    });
    screen.querySelectorAll('.seg-btn').forEach((b) => { b.onclick = () => send({ t: 'config', key: b.dataset.key, value: Number(b.dataset.value) }); });
    screen.querySelector('#start').onclick = () => send({ t: 'start' });
  }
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
      isAway: (pid) => !!S.room?.players.find((p) => p.pid === pid)?.away,
      hostNow,
    });
    S.viewKey = key;
  }
  if (S.game) S.view.update(S.game);
}

function renderResults() {
  const res = S.room.results;
  const g = gameById(res.gameId);
  const host = isHost();
  const top = res.ranking.slice(0, 3);
  const order = [top[1], top[0], top[2]].filter(Boolean);
  screen.innerHTML = `
    <div class="results" style="--accent:${g.color}">
      <h2 class="center">${g.emoji} ${esc(g.name)}</h2>
      <div class="podium">${order.map((e) => {
        const place = res.ranking.indexOf(e) + 1;
        return h`<div class="step place-${String(place)}"><span class="avatar" style="background:${avatarColor(playerName(e.pid))}">${initial(playerName(e.pid))}</span><span class="pname">${playerName(e.pid)}</span><span class="pscore">${String(e.score)}${res.scoreLabel ? ' ' + res.scoreLabel : ''}</span><div class="block">${['🥇', '🥈', '🥉'][place - 1]}</div></div>`;
      }).join('')}</div>
      <div class="awards">${res.awards.map((a) => h`<div class="award"><b>${a.title}</b><span>${playerName(a.pid)} · ${a.detail}</span></div>`).join('')}</div>
      <ol class="standings">${res.ranking.map((e) => h`<li><span>${playerName(e.pid)}${e.pid === S.you ? ' (tú)' : ''}</span><b>${String(e.score)}</b></li>`).join('')}</ol>
      <button class="btn" id="share-result">📤 Compartir resultado</button>
      ${host
        ? `<button class="btn btn-primary big" id="again">🔁 Revancha</button><button class="btn big" id="lobby">Elegir otro juego</button>`
        : `<p class="waiting">El anfitrión elige: revancha u otro juego…</p>`}
    </div>`;
  confetti();
  screen.querySelector('#share-result').onclick = () => {
    const lines = res.ranking.map((e, i) => `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} ${playerName(e.pid)} — ${e.score}`);
    const best = res.awards.find((a) => a.title === 'Diccionario viviente');
    copyText(`${g.emoji} ${g.name} en Ward\n${lines.join('\n')}${best ? `\n💎 Palabra más rara: ${best.detail}` : ''}\n${inviteUrl()}`, 'Resultado copiado');
  };
  if (host) {
    screen.querySelector('#again').onclick = () => send({ t: 'start' });
    screen.querySelector('#lobby').onclick = () => send({ t: 'lobby' });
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
    try { await navigator.share({ title: 'Ward', text: `¡Únete a mi sala de Ward! Código ${S.code}`, url }); return; } catch { /* cancelado */ }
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

const PALETTE = ['#a78bfa', '#f87171', '#34d399', '#fbbf24', '#60a5fa', '#f472b6', '#22d3ee', '#fb923c'];
function avatarColor(name) {
  let x = 0;
  for (const c of String(name)) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[x % PALETTE.length];
}
function initial(name) { return [...String(name).trim()][0]?.toUpperCase() || '?'; }

let confettiFor = null;
function confetti() {
  const key = `${S.room?.matchId}:${S.room?.gameId}`;
  if (confettiFor === key) return; // una vez por partida
  confettiFor = key;
  const box = document.createElement('div');
  box.className = 'confetti';
  box.innerHTML = Array.from({ length: 80 }, () => {
    const c = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    return `<i style="left:${Math.random() * 100}%;background:${c};animation-duration:${2 + Math.random() * 2.5}s;animation-delay:${Math.random() * 0.8}s"></i>`;
  }).join('');
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 6000);
}

function floatEmoji(e, who) {
  const el = document.createElement('div');
  el.className = 'float-emoji';
  el.style.left = `${10 + Math.random() * 70}%`;
  el.innerHTML = h`<span>${e}</span><small>${who}</small>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function setupReactions() {
  const bar = document.getElementById('reactions');
  bar.innerHTML = EMOJIS.map((e) => `<button aria-label="Reaccionar ${e}">${e}</button>`).join('');
  bar.querySelectorAll('button').forEach((b, i) => {
    b.addEventListener('pointerdown', (ev) => ev.preventDefault()); // no quitar el foco del teclado
    b.onclick = () => { if (S.room) send({ t: 'react', e: EMOJIS[i] }); };
  });
}

// Antitrampas suave: avisar si alguien se va de la pestaña durante la partida
document.addEventListener('visibilitychange', () => { if (S.room) send({ t: 'away', v: document.hidden }); });
window.addEventListener('beforeunload', (e) => { if (S.host && S.room?.players.length > 1) { e.preventDefault(); e.returnValue = ''; } });

setupReactions();
renderHome();

// Exponer para pruebas automáticas
window.__ward = S;
