# MD7 — Red social de parodia: Rebufo

*Sprint 17 · 27/11/2026*

## Qué hay (solo en el Desafío)

- **Banco de 83 frases con huecos** (`src/data/rebufo.ts`): {EQUIPO}, {PILOTO}, {COMPANERO}, {GANADOR}, {RIVAL}, {PUESTO},
  {CIRCUITO}, {DECISION}, {CARTA}, {ESTRELLA}, {DESTINO} y {ANIO}. Autores: tu equipo, tus pilotos, los rivales, aficionados
  (Paquita Rebufo, El del Sofá, Tifosi de Chinchón, Manolo DRS, Abuela Telemetría), prensa (Lucía Pistón, El Pit Diario,
  Radio Rebufo), la federación (@ElComunicado) y memes (@MuroDeBoxes, Curva Uno TV, Neumático Triste). Doce momentos:
  victoria, podio, puntos, cero, abandono, victoria de un rival, decisión, evento, fichaje sonado, rumor cumplido, despido
  e invierno. Algunas frases son encuestas. Si falta un dato, el hueco se rellena con algo neutro («el piloto»).
- **Publicaciones** (`src/simulation/Rebufo.ts`, `withRebufo` en `Challenge.ts`): tras cada Gran Premio (corrido o
  simulado), 2 o 3 según tu resultado y una más si gana un rival; 2 tras una decisión de MD4 o un evento de MD5; al
  cerrar la temporada, 2 del invierno, 2 del fichaje sonado, 1 de un rumor cumplido y 3 si te despiden. La semilla de cada
  momento elige las frases, las cifras (que crecen con lo que pasó: una victoria hace más ruido que un cero), una o dos
  respuestas de aficionados distintos y los porcentajes de las encuestas (suman 100 %). Publicar dos veces el mismo
  momento no repite nada.
- **El muro**: las 80 últimas, las no leídas (hasta abrir el móvil) y los **seguidores**, que suben y bajan con los
  resultados (de momento solo se enseñan; la afición con efectos llega con la prensa, MD19). Se guarda en la partida
  (`career.challenge.feed`).
- **Avisos en la sede** (`RebufoStrip`): las dos últimas publicaciones, los seguidores y «Abrir el móvil» con las no leídas.
- **El móvil del director** (`RebufoPhone`, maqueta `movil-director`): sobre la sede desenfocada e inclinado, con las
  esquinas cortadas del sistema visual; pestañas Para ti, Menciones (lo que nombra a tu equipo o tus pilotos) y Prensa
  (periodistas y federación); publicaciones con perfil, me gusta (se pueden dar y se guardan), compartidos, respuestas y
  encuestas. En un móvil de verdad ocupa la pantalla entera.
- **Nunca en carrera**: las publicaciones se crean al liquidar la ronda y solo se ven en la sede.

Fuera de MD7: las votaciones (MD12), las ruedas de prensa (MD19), el periódico y la imagen 3D dentro de una publicación.

## Probado en el juego

Desafío nuevo, cinco rondas simuladas con sus dilemas y el evento: 26 publicaciones, avisos en la sede con las no leídas,
el móvil abierto (las no leídas pasan a cero), un me gusta guardado y la pestaña Menciones filtrando.

## Capturas

`docs/md7/`: avisos en la sede, el móvil en escritorio y en móvil, y la pestaña Menciones en móvil.
