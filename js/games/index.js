// Catálogo de cartuchos. Para añadir un juego: crea js/games/<id>.js (lado servidor)
// y js/games/<id>-view.js (lado cliente) y regístralos aquí y en views.js.
//
// Interfaz de un cartucho (inspirada en IGameModule del documento maestro):
//   id, name, emoji, color, tagline, players, duration, available, minPlayers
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

const soon = (id, name, emoji, color, tagline, players, duration) =>
  ({ id, name, emoji, color, tagline, players, duration, available: false, configSchema: [] });

export const GAMES = [
  rareza,
  regla,
  soon('bomba', 'Bomba de Sílabas', '💣', '#f87171', 'Escribe una palabra con la sílaba antes de que explote.', '2–10', '~4 min'),
  soon('impostor', 'El Impostor', '🕵️', '#34d399', 'Todos tienen la palabra secreta… menos uno.', '4–12', '~6 min'),
  soon('cadena', 'Cadena Mortal', '⛓️', '#fbbf24', 'Encadena palabras por la última letra con mutadores.', '2–8', '~4 min'),
  soon('conexion', 'Conexión Única', '🧩', '#60a5fa', 'Da pistas únicas: las repetidas se cancelan.', '3–10', '~5 min'),
];

export const gameById = (id) => GAMES.find((g) => g.id === id);

export function defaultConfig(game) {
  return Object.fromEntries((game.configSchema || []).map((f) => [f.key, f.default]));
}
