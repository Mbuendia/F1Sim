# MD6 — Silly season y años sin fin

*Sprint 17 · 27/11/2026*

## Qué hay (solo en el Desafío)

- **Rumores** (`queueRumors` en `src/simulation/Challenge.ts`): a mitad de temporada salen de 2 a 4, con humor de la
  casa, sobre pilotos que acaban contrato, en el panel «Rumores del paddock» del centro de gestión. La mayoría salen de una
  previsión del mercado hecha en ese momento (`winterMarket`, con el orden del coche del año siguiente y los equipos que
  llegarán arruinados al invierno) y el resto es humo. En el invierno cada uno queda como «Se cumplió» o «Humo» según el
  mercado de verdad. En temporadas simuladas se cumplen unos 4 de cada 10.
- **Fichaje sonado** (`pickBombazo` en `src/simulation/Management.ts`): la mitad de los inviernos, una de las cuatro
  estrellas más valoradas de un rival, con contrato en vigor, ficha por otro rival con un asiento libre pagando su
  cláusula. Nunca de ni hacia tu equipo. Queda en `management.lastBombazo` y abre el paso «Silly season».
- **El que pide salir se va**: tus pilotos con el ánimo por debajo de 20 (MD4) quedan en `management.wantsOut`; en el
  invierno dejan el equipo (no renuevan ni vuelven a él mientras haya otro piloto libre) y quien llega empieza con 70.
- **Mercado por el coche del año**: en el Desafío los equipos eligen pilotos por el orden de su coche del año que empieza
  (`resolveMarket` con `teamOrder`); en la carrera profesional, el de siempre (mismo resultado que antes).
- **Años sin fin**: en el Desafío, a partir de 41 años los pilotos se retiran sí o sí, y los que llegan con un dorsal ya
  ocupado reciben uno libre (`uniqueNumbers`). En 15 temporadas seguidas hay siempre 20 pilotos, dos por equipo, sin
  nombres ni dorsales repetidos; los pilotos de partida se van retirando y entran novatos de la cantera.
- **Paso «Silly season» del invierno** (`ChallengeSillySeason`): tras el mercado, el titular del fichaje sonado (o «Invierno
  sin bombazos»), los rumores del año con su resultado y las retiradas y novatos.

Fuera de MD6: la red social y el periódico (MD7 y siguientes) y las ofertas a pilotos rivales (ya existen en la gestión).

## Probado en el juego

Desafío nuevo, temporada de 2023 simulada entera: a mitad, cuatro rumores en la sede; en el invierno, el paso «Silly
season» con dos rumores cumplidos (Botazos a Aston Papá y Strollercoaster a Alfa Romero), dos de humo, la retirada de
Alonsoplán a los 41 y un novato de la cantera.

## Capturas

`docs/md6/`: rumores y silly season en escritorio y en móvil.
