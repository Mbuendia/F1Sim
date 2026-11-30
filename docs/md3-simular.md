# MD3 — Correr o simular cada ronda

*Sprint 17 · 27/11/2026*

## Qué hay

- **Simulación rápida** (`src/simulation/QuickSim.ts`), sin el motor de carrera: una carrera tarda menos de 0,1 ms en
  calcularse y, en el juego, del botón al informe de la ronda pasan unos 30 ms. Cada coche tiene un ritmo que sale de:
  - el coche de su equipo ese año (la forma de la temporada, normalizada en la parrilla) y sus mejoras instaladas;
  - el piloto: su ritmo actual (atributos de R45), y con lluvia la mitad ritmo y la mitad lluvia;
  - el azar de la semilla de esa carrera (`carrera-AAAA-ronda-gp|sprint`, la de MD1), con más azar si llueve según el
    tiempo fijado para esa ronda, y a veces una carrera desordenada (12 % en seco, 35 % con lluvia).
  - Abandonos según la fiabilidad del coche y la consistencia del piloto (más con lluvia, menos en el sprint).
- **Reglamento del año**: los puntos de siempre y el punto de la vuelta rápida en 2023 y 2024 (lo pone la liquidación,
  como en una carrera corrida); en las rondas sprint se simulan el sprint (si falta) y el Gran Premio. El reglamento
  como datos es MD11.
- **Cuenta igual**: se liquida con `settleRace`, como una carrera corrida: campeonato, dinero, patrocinio, junta,
  objetivos de MD2, desgaste de componentes, mejora de los pilotos, historial de carreras e informe de la ronda.
- **Solo en el Desafío**: «Simular en segundos» junto a «Entrar a pista» en el fin de semana y en el calendario de la
  temporada (en lugar de «Simular este Gran Premio»). En la carrera profesional sigue la simulación con el motor de V8.

Fuera de MD3: simular varias rondas de golpe y que la simulación rápida tenga en cuenta las decisiones de carrera.

## Calibración (200 carreras, sin mejoras)

- 2023 en seco: el coche más rápido gana el 79 % (en la realidad, casi todas) y la media de puesto sigue el orden de
  los coches; abandonos, 7 %.
- 2025 en seco: gana el más rápido el 41 % y los cuatro de arriba se reparten el resto; con lluvia, más mezcla y 12 %
  de abandonos. En casi todas las carreras puntúa algún equipo de la mitad de abajo.

## Probado en el juego

Desafío nuevo, siete rondas simuladas seguidas (con la ronda sprint de Bakú: sprint y Gran Premio), cada una con su
informe; el campeonato queda con sus carreras y el historial con cada una.

## Capturas

`docs/md3/`: el fin de semana con «Simular en segundos» en escritorio y en móvil, y el informe de una ronda simulada.
