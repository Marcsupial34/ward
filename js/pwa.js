// Instalación como app: registra el service worker y guarda la invitación del navegador.
let prompt = null;
const listeners = [];
const changed = () => listeners.forEach((f) => f());

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; changed(); });
window.addEventListener('appinstalled', () => { prompt = null; changed(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { /* sin modo sin conexión */ });

const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** 'boton' si el navegador permite instalar, 'ios' si hay que hacerlo a mano, null si no procede */
export const canInstall = () => (installed() ? null : prompt ? 'boton' : ios() ? 'ios' : null);
export async function install() {
  const p = prompt; if (!p) return;
  prompt = null; p.prompt(); await p.userChoice.catch(() => {}); changed();
}
export const onInstallChange = (f) => listeners.push(f);
