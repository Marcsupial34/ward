// Iconos de línea propios (SVG 24×24, trazo de 2 px). Sin emojis en la interfaz.
// Uso: icon('bomb') o icon('heart', 'fill') → cadena HTML.

const P = {
  // juegos
  gem: '<path d="M6 4h12l4 5-10 11L2 9z"/><path d="M2 9h20M9 4l3 5 3-5M12 9v11"/>',
  bomb: '<circle cx="10" cy="14" r="7"/><path d="M14.5 8.5l2-2M16 5l1.5 1.5"/><path d="M19 3.5l.6-1.5M21 5.5l1.5-.6M20.5 3.5l1-1"/><path d="M7 12a3 3 0 0 1 3-3"/>',
  mask: '<path d="M3 7c3-1.5 6-2 9-2s6 .5 9 2c0 7-4 12-9 12S3 14 3 7z"/><path d="M7 11c1-.8 2.2-.8 3 0M14 11c1-.8 2.2-.8 3 0"/><path d="M10 15.5c1.3.7 2.7.7 4 0"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  letters: '<path d="M3 18l4.5-12L12 18M4.7 14h5.6"/><path d="M15 9.5c.8-.7 1.7-1 2.8-1 1.8 0 3.2 1 3.2 3V18"/><path d="M21 13.5c-.9-.5-1.8-.7-2.9-.7-1.9 0-3.1 1-3.1 2.6S16.2 18 18 18c1.3 0 2.4-.6 3-1.6"/>',
  puzzle: '<path d="M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  // interfaz
  volume: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
  share: '<path d="M12 15V3M7.5 7.5L12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3"/><path d="M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6H3z"/><path d="M14 6v12" stroke-dasharray="2 2.5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/>',
  // estados y marcadores
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/><path d="M12 14v4M8 21h8M9 18h6"/>',
  heart: '<path d="M12 20s-8-4.7-8-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.8C20 15.3 12 20 12 20z"/>',
  skull: '<path d="M5 11a7 7 0 1 1 14 0c0 2.2-1 3.6-2 4.4V19H7v-3.6C6 14.6 5 13.2 5 11z"/><circle cx="9.3" cy="11.5" r="1.4"/><circle cx="14.7" cy="11.5" r="1.4"/><path d="M10 19v-2M14 19v-2"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2h4"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M8.5 14.5A6 6 0 1 1 15.5 14.5c-.9.8-1.5 1.7-1.5 3.5h-4c0-1.8-.6-2.7-1.5-3.5z"/>',
  ballot: '<path d="M4 13h16v8H4z"/><path d="M7 13V4h10v9"/><path d="M9.5 8.5l2 2 3-3.5"/>',
  pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M14 6l4 4"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  burst: '<path d="M12 2l2 5.5 5-3-2.5 5.5L22 12l-5.5 2 3 5-5.5-2.5L12 22l-2-5.5-5 3 2.5-5.5L2 12l5.5-2-3-5 5.5 2.5z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  question: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17v.5"/>',
  drum: '<ellipse cx="12" cy="9" rx="8" ry="3"/><path d="M4 9v7c0 1.7 3.6 3 8 3s8-1.3 8-3V9"/><path d="M8 2l3 5M16 2l-3 5"/>',
  // reacciones
  thumbsUp: '<path d="M7 10v10H4V10z"/><path d="M7 10l4-7c1.5 0 2.5 1 2.2 2.6L12.5 9H19a2 2 0 0 1 2 2.3l-1.2 6.8A2 2 0 0 1 17.8 20H7"/>',
  thumbsDown: '<path d="M7 14V4H4v10z"/><path d="M7 14l4 7c1.5 0 2.5-1 2.2-2.6L12.5 15H19a2 2 0 0 0 2-2.3l-1.2-6.8A2 2 0 0 0 17.8 4H7"/>',
  flame: '<path d="M12 22c4 0 7-2.8 7-6.8 0-3.7-2.5-6.2-4.2-8.7-.4 2.4-1.5 3.8-2.8 4.5C12 7.6 10.5 4.3 8.5 2.5 8.7 6.5 5 9.6 5 15.2 5 19.2 8 22 12 22z"/><path d="M12 22c-1.7 0-3-1.2-3-3 0-2.2 2-3.3 2.5-5 1.5 1.2 3.5 2.8 3.5 5 0 1.8-1.3 3-3 3z"/>',
  laugh: '<circle cx="12" cy="12" r="9"/><path d="M7.5 13.5h9a4.5 4.5 0 0 1-9 0z"/><path d="M8 9.5l2 .5M16 9.5l-2 .5"/>',
  wow: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="15.5" r="2"/><path d="M8.5 9.5v.5M15.5 9.5v.5"/>',
  clap: '<path d="M8 13l-2.5-3a1.4 1.4 0 0 1 2.1-1.8L10 11"/><path d="M10 11L6.8 6.5a1.4 1.4 0 0 1 2.2-1.7L13 10"/><path d="M13 10l-2-3.2a1.4 1.4 0 0 1 2.3-1.5L17 11c1.8 3 1 6.5-1.6 8.3-2.5 1.7-5.6 1-7.4-1.3L5 14.3a1.4 1.4 0 0 1 2.1-1.8L9 14.5"/><path d="M17 3.5l-.5 1.8M20 5.5l-1.6 1M21 9h-1.8"/>',
};

export const ICONS = Object.keys(P);

export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.sparkle}</svg>`;
}

/** Vidas: corazones rellenos (vivas) */
export function hearts(n) {
  return Array.from({ length: Math.max(0, n) }, () => icon('heart', 'life')).join('');
}

/** Reacciones disponibles (id → icono) */
export const REACTIONS = [
  ['haha', 'laugh'],
  ['fire', 'flame'],
  ['wow', 'wow'],
  ['clap', 'clap'],
  ['like', 'thumbsUp'],
  ['rip', 'skull'],
];

/** Colores de avatar (el avatar es un monograma con la inicial del apodo) */
export const AVATAR_COLORS = ['#8b7cf6', '#ef6b6b', '#2fbf8f', '#e9b23f', '#4f8ff0', '#e0659c', '#25b5c9', '#f08a3e', '#7c8796', '#a3c43a', '#b06ad9', '#d9705a'];
