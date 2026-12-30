// Vistas de cada cartucho (lado jugador)
import rareza from './games/rareza-view.js';
import regla from './games/regla-view.js';
import bomba from './games/bomba-view.js';
import impostor from './games/impostor-view.js';
import futbol from './games/impostor-futbol.js';
import cadena from './games/cadena-view.js';
import manos from './games/manos-view.js';

export const VIEWS = { rareza, regla, bomba, impostor, cadena, manos,
  'impostor-futbol': (root, api) => impostor(root, api, futbol.color) };
