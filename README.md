# Aword · juegos de palabras con amigos

Prototipo jugable del "Proyecto Léxico": salas privadas por enlace, sin cuentas, y siete juegos:

- **Rareza Extrema**: sale un tema (animales ovíparos, nombres de mujer, capitales…) y gana más quien diga la respuesta válida más rara. Si alguien dice la misma, ambas valen 0. Lo que no está en la lista se vota entre todos.
- **Bomba de Sílabas**: os pasáis una bomba por turnos; escribe una palabra que contenga la sílaba antes de que explote (nadie sabe cuándo). Si te explota pierdes una vida; usar las 21 letras del panel da una vida extra.
- **El Impostor**: todos reciben la palabra secreta menos el impostor (en modo Camaleón recibe una parecida sin saberlo). Dos vueltas de pistas de una palabra, votación y, si pilláis al impostor, bala final: si adivina la palabra, gana. Con «En persona» las pistas se dicen en voz alta y no se escribe nada: el móvil enseña la carta, marca el turno y recoge los votos. Palabras en `data/impostor.txt` (se lee tal cual, sin regenerar nada). En la sala, el anfitrión elige en un desplegable qué temas pueden salir (ilustraciones en `img/temas`, hechas con `scripts/iconos_temas`).
- **Impostor Fútbol**: El Impostor solo con fútbol. En la sala se elige si salen equipos, jugadores o los dos, y el nivel: fácil, medio o experto (cada nivel tiene su propia lista, no se mezclan). Al ver la carta, cualquiera puede saltar un nombre que no conozca: se reparte otro, con otro impostor, sin decir quién lo pidió. Palabras en `data/futbol.txt` (se lee tal cual). Usa las reglas y la vista de El Impostor.
- **Cadena Mortal**: cada palabra empieza por la última letra (o sílaba) de la anterior, y tu palabra fastidia al siguiente: desde la séptima letra, cada letra le quita medio segundo (3 como mucho), y si repites una letra tres veces se la prohíbes. La palabra dicha se ve en grande un momento y desaparece; solo queda la letra por la que toca empezar. Si se te acaba el tiempo pierdes una vida.
- **Manos Vacías**: todos a la vez, con cinco letras cada uno. Sale una situación («algo que huele fatal») y te libras de una letra escribiendo una respuesta que empiece por ella; si la mayoría dice «No vale», la recuperas. No se roban letras. A las tres respuestas cambia la situación. Cuando alguien se queda sin letras, los demás suman los rayos de las suyas; al llegar a 40, gana quien menos tenga. Situaciones en `data/situaciones.txt` (una por línea, se lee tal cual).
- **Regla Rara**: sale una regla de letras («contiene BR», «empieza por E y acaba en O») y la palabra más rara que la cumpla gana.

## Cómo se juega
1. Abre la web, pon tu apodo y pulsa **Crear sala**.
2. Comparte el enlace (o el código de 4 letras) con tus amigos. Entran solo con un apodo.
3. Elige juego, rondas y ritmo y pulsa **Empezar**.
4. Cuanto más rara la respuesta, más puntos (1–100). Si dos personas escriben la misma, ambas valen 0. El más rápido con una respuesta de rareza > 50 gana +5.

## Cómo está hecho
- Web estática, sin paso de compilación (módulos ES). Se publica tal cual con GitHub Pages.
- Tiempo real con [PeerJS](https://peerjs.com) (WebRTC). El navegador del **anfitrión hace de servidor autoritativo**: lleva el reloj, valida las palabras, puntúa y decide qué ve cada jugador. Por eso el anfitrión no debe cerrar la pestaña.
- `js/host.js` – la sala (jugadores, reconexión, cambio de juego). Pensada para moverse tal cual a un servidor (PartyKit / Node) más adelante.
- `js/games/` – cada juego es un "cartucho" con la misma interfaz (`create`, `onAction`, `onTick`, `getStateForPlayer`, `getFinalResults`), más su vista en `*-view.js`. Añadir un juego = añadir dos archivos y registrarlos en `js/games/index.js` y `js/views.js`.
- `css/style.css` – un solo archivo por secciones; los colores y curvas de movimiento están arriba, en `:root`. Tipografía Archivo (OFL), servida desde `fonts/`.
- `img/arte/` – arte 3D propio (logo, portadas, bomba por capas, máscara, trofeo, iconos), generado con `scripts/arte3d/arte.py`.
- `js/motion.js`, `js/particles.js` y `js/art.js` – animaciones, partículas (chispas, explosión, confeti) y uso del arte. Todo respeta «reducir movimiento».
- `js/pwa.js` y `sw.js` – instalación como app; red primero y caché solo si no hay conexión.
- `js/lexicon.js` – normalización (sin tildes, respetando la ñ), validación y rareza.
- `scripts/temas.txt` – los temas de Rareza Extrema y sus respuestas, editables a mano. `scripts/build_temas.py` calcula la rareza de cada respuesta dentro de su tema y genera `data/temas.json`. Las palabras con doble sentido se corrigen al final del archivo (`@tema Palabra=rareza`).
- `data/es.txt` – diccionario: primero las palabras ordenadas de más a menos frecuente, luego `#`, luego las válidas sin frecuencia (rarísimas). Se genera con `scripts/build_dict.py`.

## Probar en local
```sh
python3 -m http.server 8080   # y abre http://localhost:8080
```
Abre varias pestañas para simular jugadores.

## Créditos de datos
- Lista de palabras: [an-array-of-spanish-words](https://github.com/words/an-array-of-spanish-words) (MIT).
- Frecuencias: [FrequencyWords](https://github.com/hermitdave/FrequencyWords) de Hermit Dave, basado en OpenSubtitles (CC BY-SA 4.0). `data/es.txt` es una obra derivada bajo la misma licencia.
