# MD2 — Objetivos de la directiva y despido

*Sprint 17 · 27/11/2026*

## Qué hay

- **Objetivos de cada temporada** (`src/simulation/ChallengeBoard.ts`). Al empezar el año, la directiva fija tres objetivos
  según el coche de tu equipo **ese año** (el puesto de su coche en la parrilla):
  - siempre uno **obligatorio de constructores**: acabar en el puesto de tu coche o mejor;
  - y dos que salen de la semilla, uno **obligatorio** y otro **deseable**, entre: un tope de **gasto** de la temporada
    (los gastos fijos más un margen del dinero del equipo; el saldo del año anterior no cuenta), **puntuar en N carreras**
    (más con mejor coche), **acabar por delante de un rival** (el equipo de un puesto por encima en la parrilla) e
    **instalar N mejoras** del programa de desarrollo.
- **Cómo va cada uno**, durante el año: en camino, en riesgo, cumplido o fallado. El gasto pasado del tope y unas
  carreras que ya no dan para puntuar las veces pedidas se dan por falladas antes de acabar.
- **Confianza.** Es la de la junta de siempre (T4.10), que se mueve tras cada Gran Premio; en el Desafío se ve en cinco
  barras y su objetivo de constructores es el de la directiva. A cero, la temporada cuenta como fallada, pero nadie te
  cambia de equipo.
- **Despido.** La temporada se falla si se incumple un obligatorio o la confianza acaba a cero. **Dos falladas seguidas**:
  despedido y la partida acaba; una buena borra la fallada anterior. Tras un año fallado, el siguiente empieza con 30 de
  confianza como mínimo.
- **Pantallas.**
  - Inicio: el dosier enseña los objetivos de 2023 con ese equipo y esa semilla, la confianza y «Dos temporadas de
    margen»; el botón es «Firmar · Empezar 2023».
  - Centro de gestión: el panel «Objetivos de la directiva» en Inicio y en Sede y dinero (en lugar de la junta), con el
    aviso cuando ya llevas una temporada fallada. El aviso de confianza baja habla de temporada fallada, no de destitución.
  - Fin de partida (`src/components/ChallengeEndScreen.tsx`, maqueta `despido`): la sala de juntas vacía
    (`public/desafio/despido.webp`, se baja la primera vez), la carta de la directiva, la puntuación que sube, los números
    de la partida y una línea por temporada. Sin invierno: la partida acaba ahí. «Nueva partida» y «Menú».
  - Menú: la partida despedida se marca como tal («Ver el final») y aparece «Tu mejor partida».
- **Puntuación**: 5.000 por temporada, 10 por punto, 1.000 por victoria, 250 por podio y 1.500 por objetivo cumplido. La
  mejor partida se guarda en `f1_challenge_best` y solo se reemplaza por una mejor.

Fuera de MD2: la crónica completa (MD8), los desbloqueos (MD9), «Negociar» los objetivos y el equilibrio oculto (MD15).

## Dónde se guarda

El balance de cada temporada y el despido van en la propia partida (`career.challenge.seasons` y `career.challenge.over`,
también en `f1_challenge`); los objetivos no se guardan: salen siempre de la semilla, el año, el equipo y su coche. Al
cerrar una temporada, `settleRace` devuelve además cómo estaba la temporada justo antes de cerrarse (`final`), que es lo
que se juzga.

## Probado en el juego

Desafío nuevo con Vowlliams, 22 rondas saltadas (2023 fallada), invierno, 2024 con el aviso de la temporada fallada y 30
de confianza, 24 rondas saltadas más y pantalla del despido; la mejor partida aparece en el menú.

## Capturas

`docs/md2/`: inicio, hub y despido en escritorio (1440 × 900) y en móvil (390 × 844), y el menú con la mejor partida.
