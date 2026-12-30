// Ilustraciones 3D propias de los temas (img/temas/<icono>.webp). Se generan con
// scripts/iconos_temas/iconos.py. La cabecera de cada tema en data/impostor.txt dice
// cuál usa: "## Tema | icono | color".
export const TOPIC_ICONS = ['misterio', 'navidad', 'huella', 'despertador', 'cocina', 'anime', 'claqueta', 'guindilla', 'carta', 'pulso', 'baloncesto', 'familia', 'mochila', 'sombrero', 'bandera', 'futbol', 'famosa', 'escudo', 'mando', 'bolsa', 'percha', 'globo', 'cascos', 'copa', 'robot', 'casete', 'bocadillo', 'chip', 'maletin', 'autobus', 'sombrilla', 'globos', 'palomitas', 'camiseta', 'club'];

export function topicIcon(name) {
  const id = TOPIC_ICONS.includes(name) ? name : 'misterio';
  return `<img class="tic" src="img/temas/${id}.webp" width="320" height="320" alt="" decoding="sync" draggable="false">`;
}
