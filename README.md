# Ward · juegos de palabras con amigos

Prototipo jugable del "Proyecto Léxico": salas privadas por enlace, sin cuentas, y el primer juego, **Rareza Extrema**.

## Cómo se juega
1. Abre la web, pon tu apodo y pulsa **Crear sala**.
2. Comparte el enlace (o el código de 4 letras) con tus amigos. Entran solo con un apodo.
3. Elige rondas y ritmo y pulsa **Empezar**. En cada ronda hay una regla ("Contiene BR", "Empieza por E y acaba en O"…) y unos segundos para escribir una palabra válida.
4. Cuanto más rara la palabra, más puntos (1–100). Si dos personas escriben la misma, ambas valen 0. El más rápido con una palabra de rareza > 50 gana +5.

## Cómo está hecho
- Web estática, sin paso de compilación (módulos ES). Se publica tal cual con GitHub Pages.
- Tiempo real con [PeerJS](https://peerjs.com) (WebRTC). El navegador del **anfitrión hace de servidor autoritativo**: lleva el reloj, valida las palabras, puntúa y decide qué ve cada jugador. Por eso el anfitrión no debe cerrar la pestaña.
- `js/host.js` – la sala (jugadores, reconexión, cambio de juego). Pensada para moverse tal cual a un servidor (PartyKit / Node) más adelante.
- `js/games/` – cada juego es un "cartucho" con la misma interfaz (`create`, `onAction`, `onTick`, `getStateForPlayer`, `getFinalResults`), más su vista en `*-view.js`. Añadir un juego = añadir dos archivos y registrarlos en `js/games/index.js` y `js/views.js`.
- `js/lexicon.js` – normalización (sin tildes, respetando la ñ), validación y rareza.
- `data/es.txt` – diccionario: primero las palabras ordenadas de más a menos frecuente, luego `#`, luego las válidas sin frecuencia (rarísimas). Se genera con `scripts/build_dict.py`.

## Probar en local
```sh
python3 -m http.server 8080   # y abre http://localhost:8080
```
Abre varias pestañas para simular jugadores.

## Créditos de datos
- Lista de palabras: [an-array-of-spanish-words](https://github.com/words/an-array-of-spanish-words) (MIT).
- Frecuencias: [FrequencyWords](https://github.com/hermitdave/FrequencyWords) de Hermit Dave, basado en OpenSubtitles (CC BY-SA 4.0). `data/es.txt` es una obra derivada bajo la misma licencia.
