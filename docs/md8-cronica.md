# MD8 — La crónica de la partida

*Sprint 17 · 27/11/2026*

## Qué hay (solo en el Desafío)

- **Banco de textos** (`src/data/chronicle.ts`): 18 tipos de hito con 3 titulares y su frase cada uno, con la guasa de la
  casa y huecos para los nombres de la partida ({EQUIPO}, {PILOTO}, {COMPANERO}, {CIRCUITO}, {PUESTO}, {ANIO},
  {TEMPORADAS}, {DECISION}, {OPCION}, {RIESGO}, {VENTAJA}, {ESTRELLA} y {DESTINO}). Si falta un dato, el hueco se rellena
  con algo neutro. Solo nombres de parodia.
- **Hitos que se apuntan solos** (`src/simulation/Chronicle.ts`, `withChronicle` en `Challenge.ts`), en el momento en que
  pasan y con su año y su ronda:
  - **En pista** (al liquidar cada Gran Premio, corrido o simulado, también el que cierra la temporada): tus primeros
    puntos, tu primer podio y tu primera victoria (una sola vez en toda la partida), y el primer doble podio y el primer
    abandono doble de cada año.
  - **Al cerrar el año:** campeón de constructores, tu piloto campeón del mundo, tu mejor puesto hasta entonces, objetivos
    cumplidos o fallados, el despido, el fichaje sonado (MD6), tus pilotos que pidieron salir y se fueron (MD6) y un rumor
    cumplido (MD6).
  - **En la sede:** cada decisión de MD4 con la salida elegida (y el riesgo, si salió mal), y cada ventaja o maldición
    que llega con un evento de MD5 (en la pretemporada o a mitad de año).
  - Cada hito tiene su id y no se apunta dos veces; la semilla de la partida elige su texto.
- **Contada como historia:** la crónica se ordena por año y ronda (lo del cierre del año, al final de ese año) y cada año
  tiene su **titular**: el hito que más pesa (el despido, un título, la primera victoria…).
- **Dónde se lee:**
  - **En la sede:** «Tu crónica · N» junto a «Ventajas y maldiciones», en el panel de la directiva. Abre la crónica a
    pantalla completa, en la sala de prensa.
  - **Al acabar:** en el fin de partida, la columna «Tu crónica» sustituye a la lista de temporadas, como en la maqueta.
  - **«Guardar la crónica»** (en el fin de partida y en la pantalla de la crónica): descarga un archivo de texto con toda
    la historia, la semilla y el equipo. Lo guarda el navegador; no se sube a ningún sitio.
  - **Historial:** al acabar una partida, su resumen (semilla, equipo, años, puntos y temporadas) y su crónica pasan a
    `f1_challenge_history` (las 10 últimas, sin repetir). En el menú, el panel del Desafío tiene «Partidas anteriores · N»,
    con la lista a un lado y la crónica de la elegida.
- La crónica se guarda con la partida (`career.challenge.chronicle`). La carrera profesional no cambia.

Fuera de MD8: los desbloqueos (MD9), las votaciones y los agujeros (MD12 y MD13, que añadirán sus hitos) y el periódico 3D.

## Probado en el juego

Dos pruebas en Chrome sin ventana, jugando rondas rápidas con sus dilemas, eventos e inviernos:

- **Vowlliams desde 2023:** despedido en 2024 con 31 hitos (primeros puntos, abandono doble, primer podio, decisiones,
  ventajas y maldiciones, año fallado, fichaje sonado, rumor cumplido y despido). La partida pasó al historial.
- **Haasta Luego desde 2023:** once temporadas, hasta el despido en 2033, con 146 hitos (también el doble podio, la
  primera victoria, el mejor puesto y riesgos de decisiones). «Tu crónica · 142» en la sede a mitad de 2033, la crónica a
  pantalla completa, el fin de partida con «Tu crónica» y «Guardar la crónica», y «Partidas anteriores · 1» en el menú.

Con tantas decisiones (unas diez por año), los titulares genéricos de las decisiones se repetían: ahora el titular es
siempre el propio dilema. Las capturas son de antes de ese cambio.

## Capturas

`docs/md8/`: la sede con «Tu crónica», la crónica a pantalla completa, el fin de partida y las partidas anteriores, en
escritorio y en móvil.
