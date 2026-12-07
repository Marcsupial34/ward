// Transporte en tiempo real con PeerJS (WebRTC). El servidor público de PeerJS solo
// presenta a los navegadores; después los mensajes van directos entre ellos.
// Para pruebas locales: ?peerhost=localhost:9000 usa un PeerServer propio.
/* global Peer */

const PREFIX = 'ward-lexico-v1-';

function peerOptions() {
  const h = new URLSearchParams(location.search).get('peerhost');
  if (!h) return { debug: 1 };
  const [host, port] = h.split(':');
  return { host, port: Number(port || 9000), path: '/', secure: false, debug: 1 };
}

const ALPHABET = 'ABCDEFGHJKLMNPRSTUVWXYZ'; // sin I, O, Q para no confundir
export function randomCode() {
  let c = '';
  for (let i = 0; i < 4; i++) c += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return c;
}

export function cleanCode(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
}

/** Abre la sala como anfitrión. Resuelve { peer, code } o lanza 'taken' si el código existe. */
export function openHost(code, onConnection) {
  return new Promise((resolve, reject) => {
    const peer = new Peer(PREFIX + code, peerOptions());
    let opened = false;
    peer.on('open', () => { opened = true; resolve({ peer, code }); });
    peer.on('connection', onConnection);
    peer.on('error', (err) => {
      if (!opened) { peer.destroy(); reject(err.type === 'unavailable-id' ? new Error('taken') : err); }
      else console.warn('peer error', err.type, err);
    });
    // si se cae la conexión con el servidor de señalización, reintenta (las partidas siguen)
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => peer.reconnect(), 1000); });
  });
}

/** Se conecta a la sala de un anfitrión. Devuelve { send, close } y llama a los handlers. */
export function openClient(code, { onOpen, onMessage, onClose, onError }) {
  const peer = new Peer(peerOptions());
  let conn = null;
  let closed = false;
  const fail = (e) => { if (!closed) { closed = true; onError?.(e); peer.destroy(); } };
  const timer = setTimeout(() => { if (!conn?.open) fail(new Error('timeout')); }, 15000);
  peer.on('open', () => {
    conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
    conn.on('open', () => { clearTimeout(timer); onOpen?.(); });
    conn.on('data', (d) => onMessage?.(d));
    conn.on('close', () => { if (!closed) { closed = true; onClose?.(); peer.destroy(); } });
    conn.on('error', fail);
  });
  peer.on('error', (err) => fail(err.type === 'peer-unavailable' ? new Error('not-found') : err));
  return {
    send: (msg) => { if (conn?.open) conn.send(msg); },
    close: () => { closed = true; clearTimeout(timer); peer.destroy(); },
  };
}
