// Catálogo de cartuchos. Para añadir un juego: crea js/games/<id>.js (lado servidor)
// y js/games/<id>-view.js (lado cliente) y regístralos aquí y en views.js.
//
// Interfaz de un cartucho (inspirada en IGameModule del documento maestro):
//   id, name, icon, color, tagline, players, duration, available, minPlayers
//   configSchema: [{ key, label, options: [{ v, label }], default }]
//   create(ctx) -> instancia, con ctx = { config, lexicon, temas, now, activePlayerIds() }
// La instancia expone:
//   onJoin(pid)                          jugador nuevo o reconectado
//   onAction(pid, payload, now)          -> { changed, reply? }  (reply va solo a ese jugador)
//   onTick(now)                          -> true si cambió el estado
//   getStateForPlayer(pid)               estado filtrado (los secretos nunca salen del anfitrión)
//   getFinalResults()                    -> { ranking: [{ pid, score }], awards: [...] }
//   isOver                               true al terminar
import rareza from './rareza.js';
import regla from './regla.js';
import bomba from './bomba.js';
import impostor from './impostor.js';
import futbol from './impostor-futbol.js';
import cadena from './cadena.js';
import manos from './manos.js';

const soon = (id, name, icon, color, tagline, players, duration) =>
  ({ id, name, icon, color, tagline, players, duration, available: false, configSchema: [] });

export const GAMES = [
  rareza,
  bomba,
  impostor,
  futbol,
  cadena,
  manos,
  soon('conexion', 'Conexión Única', 'puzzle', '#4f8ff0', 'Da pistas únicas: las repetidas se cancelan.', '3–10', '~5 min'),
  regla,
];

export const gameById = (id) => GAMES.find((g) => g.id === id);

export function defaultConfig(game) {
  return Object.fromEntries((game.configSchema || []).map((f) => [f.key, f.default]));
}
